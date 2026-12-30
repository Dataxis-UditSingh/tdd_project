# LiteLLM Proxy Implementation Documentation
## Initial Investigation to Successful End-to-End Inference

**Implementation date:** 30 December 2026  
**Kubernetes context:** `kind-llmd-agentgateway`  
**Namespace:** `llmd-demo`  
**LiteLLM version:** `v1.116.0`  
**vLLM image:** `vllm/vllm-openai-cpu:v0.29.0-arm64`  
**Model:** `HuggingFaceTB/SmolLM2-135M-Instruct`

---

## 1. Objective

The objective was to deploy LiteLLM Proxy in the existing dedicated LLM Kubernetes cluster and expose a single OpenAI-compatible API endpoint for model inference.

The implementation needed to:

- Deploy LiteLLM in the dedicated LLM cluster.
- Connect LiteLLM to the existing, working vLLM model service.
- Protect the LiteLLM API using a master key stored in a Kubernetes Secret.
- Register the vLLM model using a friendly LiteLLM model alias.
- Verify health, model discovery, and real chat-completion inference.
- Avoid introducing an unnecessary database dependency.
- Keep the existing vLLM, llm-d, Agent Gateway, and other workloads unchanged.

### Important cluster isolation requirement

All LiteLLM operations in this document use:

```bash
CTX=kind-llmd-agentgateway
```

The main project cluster, `kind-tdd-cicd`, is separate and must not be modified as part of this implementation.

Always pass the explicit context to `kubectl`:

```bash
kubectl --context "$CTX" ...
```

Do not change the global Kubernetes context as a shortcut.

---

## 2. Existing LLM Environment

Before deploying LiteLLM, the dedicated cluster already contained LLM-related components.

### 2.1 Existing relevant workloads

| Component | Existing state / role |
|---|---|
| vLLM SmolLM2 | Actual model-serving workload; used as the LiteLLM backend |
| vLLM Qwen3-32B | Existing llm-d-related workload; not used for the first LiteLLM integration test |
| llm-d EPP | Existing endpoint-picker components for inference-pool routing |
| Agent Gateway | Existing gateway/controller and data-plane components |
| Ollama | Service and backend configuration existed, but actual Ollama connectivity had not been verified successfully |

The existence of an Ollama Service or Agent Gateway route should not be treated as proof that the Ollama model backend is currently reachable.

### 2.2 Dedicated cluster and namespace

```bash
CTX=kind-llmd-agentgateway

kubectl --context "$CTX" get nodes
kubectl --context "$CTX" get pods -n llmd-demo
kubectl --context "$CTX" get svc -n llmd-demo
```

The cluster node was:

```text
llmd-agentgateway-control-plane
```

The LiteLLM deployment was placed in:

```text
llmd-demo
```

### 2.3 vLLM backend

The actual vLLM workload used for LiteLLM was:

```text
Model: HuggingFaceTB/SmolLM2-135M-Instruct
Image: vllm/vllm-openai-cpu:v0.29.0-arm64
Service: vllm-qwen-small
Namespace: llmd-demo
Service port: 8000
```

The in-cluster API base URL was:

```text
http://vllm-qwen-small.llmd-demo.svc.cluster.local:8000/v1
```

The model had been configured with a maximum model length of 512 tokens and constrained CPU-oriented settings. Its Kubernetes pod was confirmed Running and Ready with zero restarts after the resource limit had been increased to 10Gi memory.

### 2.4 Verify the existing vLLM backend

The following port-forward was used to test vLLM directly:

```bash
CTX=kind-llmd-agentgateway

kubectl --context "$CTX" port-forward \
  -n llmd-demo svc/vllm-qwen-small 8000:8000
```

In another terminal:

```bash
curl -sS --max-time 30 http://localhost:8000/v1/models
```

The API returned the model:

```text
HuggingFaceTB/SmolLM2-135M-Instruct
```

A direct inference test was also successful:

```bash
curl -sS --max-time 120 http://localhost:8000/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "HuggingFaceTB/SmolLM2-135M-Instruct",
    "messages": [
      {"role": "user", "content": "Hello, introduce yourself."}
    ],
    "max_tokens": 40
  }'
```

This established that vLLM was a working backend before LiteLLM was introduced.

---

## 3. Initial Cluster Health Investigation

During the initial work, the dedicated cluster had shown control-plane instability.

The following checks were performed:

```bash
CTX=kind-llmd-agentgateway

echo "===== API SERVER ====="
kubectl --context "$CTX" get --raw='/readyz?verbose'

echo "===== CONTROL PLANE PODS ====="
kubectl --context "$CTX" get pods -n kube-system

echo "===== NODE RESOURCES ====="
kubectl --context "$CTX" describe node \
  llmd-agentgateway-control-plane | tail -35

echo "===== CURRENT CONTROLLER LOGS ====="
kubectl --context "$CTX" logs \
  -n kube-system \
  kube-controller-manager-llmd-agentgateway-control-plane \
  --tail=15
```

The API server readiness checks passed. The controller-manager was Running and its recent logs showed cache synchronization and garbage-collector activity. Earlier controller-manager and Agent Gateway controller logs had shown leader-election renewal failures caused by API-server request timeouts.

The node resource allocation at that point was approximately:

```text
CPU requests:    3380m (42%)
CPU limits:      4100m (51%)
Memory requests: 4898Mi (30%)
Memory limits:   11654Mi (72%)
```

No LiteLLM deployment changes were made to the main project cluster.

---

## 4. Initial LiteLLM Helm Chart Investigation

The first approach was to deploy LiteLLM using its Helm chart.

### 4.1 Inspect the chart

```bash
CTX=kind-llmd-agentgateway

helm show chart oci://ghcr.io/berriai/litellm/chart/litellm

helm show values oci://ghcr.io/berriai/litellm/chart/litellm \
  > /tmp/litellm-values.yaml
```

The chart information showed:

```text
Chart: litellm
Chart version: 1.116.0
App version: v1.116.0
```

The chart values were inspected:

```bash
grep -n -E 'monolith:|masterKey:|config:|database:|gateway:|service:' \
  /tmp/litellm-values.yaml
```

Relevant sections were reviewed with:

```bash
sed -n '50,150p' /tmp/litellm-values.yaml
sed -n '235,290p' /tmp/litellm-values.yaml
sed -n '360,480p' /tmp/litellm-values.yaml
```

### 4.2 First Helm values attempt

The initial intended configuration enabled monolith mode and registered the SmolLM2 backend.

The model configuration concept was:

```yaml
model_list:
  - model_name: smollm
    litellm_params:
      model: hosted_vllm/HuggingFaceTB/SmolLM2-135M-Instruct
      api_base: http://vllm-qwen-small.llmd-demo.svc.cluster.local:8000/v1
      api_key: none
```

The first Helm rendering attempt failed with:

```text
Error: execution error at (litellm/templates/monolith/deployment.yaml:2:4):
one of database.writer.host, database.writer.passwordSecret.hostKey,
or database.writer.passwordSecret.urlKey is required
```

This showed that the chart's monolith deployment template required a database connection value. Disabling the migration job alone did not remove this chart-level database requirement.

### 4.3 Database chart values

The chart values contained:

```yaml
database:
  writer:
    host: ""
    port: 5432
    dbname: ""
    schema: ""
    useIAMAuth: false
    passwordSecret:
      name: litellm-writer-secret
      usernameKey: username
      passwordKey: password
      hostKey: ""
      urlKey: ""
```

The initial Helm approach was therefore not suitable for the desired database-free deployment.

---

## 5. PostgreSQL Experiment and Removal

PostgreSQL was not part of the pre-existing LLM cluster architecture or the existing project. It was temporarily introduced only because the selected Helm chart template required database configuration.

After deciding to use LiteLLM's static YAML configuration instead, the temporary PostgreSQL resources were removed.

### 5.1 Temporary PostgreSQL credentials Secret

A temporary database password was generated locally and stored in Kubernetes:

```bash
CTX=kind-llmd-agentgateway

DB_PASSWORD="$(openssl rand -hex 24)"

kubectl --context "$CTX" create secret generic litellm-writer-secret \
  -n llmd-demo \
  --from-literal=username=litellm \
  --from-literal=password="$DB_PASSWORD"

unset DB_PASSWORD
```

### 5.2 Temporary PostgreSQL manifest

The temporary manifest was written to:

```text
/tmp/litellm-postgres.yaml
```

It defined:

- Service: `litellm-postgres`
- Namespace: `llmd-demo`
- StatefulSet: `litellm-postgres`
- Image: `postgres:16-alpine`
- Database: `litellm`
- User: `litellm`
- Port: `5432`
- PVC: `2Gi`, `ReadWriteOnce`
- CPU request: `100m`
- Memory request: `256Mi`
- CPU limit: `500m`
- Memory limit: `512Mi`

It was applied with:

```bash
kubectl --context "$CTX" apply -f /tmp/litellm-postgres.yaml
```

The PVC was successfully provisioned and became Bound. The PostgreSQL pod initialized its database and eventually started listening on port 5432.

The first `pg_isready` attempt occurred during initialization and returned no response. Later logs confirmed PostgreSQL startup and readiness.

### 5.3 Why PostgreSQL was removed

The requirement was a basic LiteLLM Proxy that:

- Loads a static model list from YAML.
- Routes requests to the existing vLLM service.
- Uses a master key for API authentication.
- Provides model discovery and chat completions.

A static configuration can provide this basic routing without PostgreSQL. Database-backed features such as persistent virtual-key management, budgets, teams, and usage/spend records are not part of this database-free implementation.

The temporary PostgreSQL deployment was therefore unnecessary for the immediate requirement.

### 5.4 Remove all temporary PostgreSQL resources

The following commands were executed:

```bash
CTX=kind-llmd-agentgateway

kubectl --context "$CTX" delete statefulset litellm-postgres -n llmd-demo
kubectl --context "$CTX" delete svc litellm-postgres -n llmd-demo
kubectl --context "$CTX" delete pvc postgres-data-litellm-postgres-0 -n llmd-demo
kubectl --context "$CTX" delete secret litellm-writer-secret -n llmd-demo
```

The commands returned successful deletion messages for all four resources.

Verification:

```bash
kubectl --context "$CTX" get pods,svc,pvc -n llmd-demo | grep -i litellm
```

At that stage, no LiteLLM resources were returned by the grep because the temporary PostgreSQL resources had been removed and the final LiteLLM deployment had not yet been created.

**Final state:** No PostgreSQL workload, Service, PVC, or writer Secret is required by the final LiteLLM deployment described below.

---

## 6. Create the LiteLLM Master-Key Secret

A master key was generated with OpenSSL and stored in a Kubernetes Secret.

```bash
CTX=kind-llmd-agentgateway

LITELLM_KEY="sk-$(openssl rand -hex 24)"

kubectl --context "$CTX" create secret generic litellm-master-key-secret \
  -n llmd-demo \
  --from-literal=master-key="$LITELLM_KEY"

unset LITELLM_KEY
```

Successful output:

```text
secret/litellm-master-key-secret created
```

Verify the Secret without displaying its value:

```bash
kubectl --context "$CTX" get secret litellm-master-key-secret \
  -n llmd-demo
```

The Secret contains one data key:

```text
master-key
```

The actual generated key is intentionally not included in this documentation.

---

## 7. Final Database-Free LiteLLM Architecture

The final implementation uses the official LiteLLM container image directly rather than the Helm chart.

### 7.1 Architecture

```text
                    Client Application
                           |
                           | OpenAI-compatible API
                           | Authorization: Bearer <master-key>
                           v
                +-------------------------+
                |     LiteLLM Proxy      |
                |                         |
                | Kubernetes Deployment  |
                | Service: litellm       |
                | Port: 4000             |
                | Model alias: smollm    |
                +-------------------------+
                           |
                           | OpenAI-compatible request
                           | Cluster DNS / port 8000
                           v
                +-------------------------+
                |       vLLM              |
                |                         |
                | Service:                |
                | vllm-qwen-small         |
                | Port: 8000              |
                |                         |
                | SmolLM2-135M-Instruct   |
                +-------------------------+
```

LiteLLM is the client-facing API layer. vLLM remains the model inference backend.

Agent Gateway and llm-d remain existing components in the cluster, but the first successful LiteLLM integration routes directly to vLLM. Agent Gateway and llm-d are not in this verified request path.

### 7.2 Final Kubernetes resources

| Resource | Name | Namespace |
|---|---|---|
| ConfigMap | `litellm-config` | `llmd-demo` |
| Deployment | `litellm` | `llmd-demo` |
| Service | `litellm` | `llmd-demo` |
| Secret | `litellm-master-key-secret` | `llmd-demo` |

### 7.3 Final LiteLLM settings

| Setting | Value |
|---|---|
| Container image | `ghcr.io/berriai/litellm:v1.116.0` |
| Replicas | 1 |
| Container port | 4000 |
| Service type | ClusterIP |
| Service port | 4000 |
| CPU request | 500m |
| Memory request | 1Gi |
| CPU limit | 1 |
| Memory limit | 2Gi |
| Model alias | `smollm` |
| Provider/model string | `hosted_vllm/HuggingFaceTB/SmolLM2-135M-Instruct` |
| Backend Service | `vllm-qwen-small` |
| Backend port | 8000 |
| Database | Not configured / not required for this static routing setup |

---

## 8. Create the Final LiteLLM Kubernetes Manifest

The final manifest was created at:

```text
/tmp/litellm-deployment.yaml
```

Complete manifest:

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: litellm-config
  namespace: llmd-demo
data:
  config.yaml: |
    model_list:
      - model_name: smollm
        litellm_params:
          model: hosted_vllm/HuggingFaceTB/SmolLM2-135M-Instruct
          api_base: http://vllm-qwen-small.llmd-demo.svc.cluster.local:8000/v1
          api_key: none

    general_settings:
      master_key: os.environ/LITELLM_MASTER_KEY

---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: litellm
  namespace: llmd-demo
spec:
  replicas: 1
  selector:
    matchLabels:
      app: litellm
  template:
    metadata:
      labels:
        app: litellm
    spec:
      containers:
        - name: litellm
          image: ghcr.io/berriai/litellm:v1.116.0
          imagePullPolicy: IfNotPresent
          args:
            - --config
            - /app/config.yaml
            - --port
            - "4000"
          ports:
            - name: http
              containerPort: 4000
          env:
            - name: LITELLM_MASTER_KEY
              valueFrom:
                secretKeyRef:
                  name: litellm-master-key-secret
                  key: master-key
          resources:
            requests:
              cpu: 500m
              memory: 1Gi
            limits:
              cpu: "1"
              memory: 2Gi
          volumeMounts:
            - name: config
              mountPath: /app/config.yaml
              subPath: config.yaml
              readOnly: true
      volumes:
        - name: config
          configMap:
            name: litellm-config

---
apiVersion: v1
kind: Service
metadata:
  name: litellm
  namespace: llmd-demo
spec:
  type: ClusterIP
  selector:
    app: litellm
  ports:
    - name: http
      port: 4000
      targetPort: 4000
```

### 8.1 Important configuration details

**Model alias**

```yaml
model_name: smollm
```

Clients use `smollm` in their API request. LiteLLM maps this alias to the configured vLLM model.

**Provider/model**

```yaml
model: hosted_vllm/HuggingFaceTB/SmolLM2-135M-Instruct
```

**Backend API URL**

```yaml
api_base: http://vllm-qwen-small.llmd-demo.svc.cluster.local:8000/v1
```

This is the in-cluster Kubernetes Service DNS name. It is not a localhost address.

**Master key environment variable**

```yaml
general_settings:
  master_key: os.environ/LITELLM_MASTER_KEY
```

The value is injected from the Kubernetes Secret into the container. The actual credential is not hardcoded in the ConfigMap or manifest.

---

## 9. Deploy LiteLLM

### 9.1 Confirm the master-key Secret

```bash
CTX=kind-llmd-agentgateway

kubectl --context "$CTX" get secret litellm-master-key-secret \
  -n llmd-demo
```

### 9.2 Apply the manifest

```bash
kubectl --context "$CTX" apply \
  -f /tmp/litellm-deployment.yaml
```

Successful output:

```text
configmap/litellm-config created
deployment.apps/litellm created
service/litellm created
```

### 9.3 Wait for rollout

```bash
kubectl --context "$CTX" rollout status deployment/litellm \
  -n llmd-demo \
  --timeout=300s
```

Successful output:

```text
deployment "litellm" successfully rolled out
```

### 9.4 Verify the pod and Service

```bash
kubectl --context "$CTX" get pods,svc -n llmd-demo | \
  grep -E 'litellm|vllm'
```

Observed successful state:

```text
pod/litellm-58d76b9d48-tkdxz              1/1     Running     0
pod/vllm-qwen-small-5f4495f659-wn2kg      1/1     Running     0

service/litellm              ClusterIP      10.96.196.54    <none>   4000/TCP
service/vllm-qwen-small      ClusterIP      10.96.231.97    <none>   8000/TCP
```

The other pre-existing vLLM and EPP workloads remained in the namespace.

---

## 10. Troubleshooting During LiteLLM Startup

### 10.1 Initial port-forward failure

The first port-forward attempt returned an error similar to:

```text
failed to connect to localhost:4000 inside namespace:
connect: connection refused
```

The first local health request returned:

```text
curl: (52) Empty reply from server
```

At that point, the container process existed, but the server was not yet accepting connections.

### 10.2 Inspect logs

```bash
CTX=kind-llmd-agentgateway

kubectl --context "$CTX" logs deployment/litellm \
  -n llmd-demo --tail=150
```

The initial log command did not display useful application output.

### 10.3 Inspect process and sockets

```bash
kubectl --context "$CTX" exec deployment/litellm \
  -n llmd-demo -- sh -c \
  'ps aux; echo "===== PORT CHECK ====="; ss -lntp 2>/dev/null || netstat -lntp 2>/dev/null'
```

The process was present:

```text
/app/.venv/bin/python3 /app/.venv/bin/litellm \
  --config /app/config.yaml --port 4000
```

The initial socket check showed no listening socket.

### 10.4 Verify the mounted configuration

```bash
kubectl --context "$CTX" exec deployment/litellm \
  -n llmd-demo -- cat /app/config.yaml
```

The mounted configuration was correct:

```yaml
model_list:
  - model_name: smollm
    litellm_params:
      model: hosted_vllm/HuggingFaceTB/SmolLM2-135M-Instruct
      api_base: http://vllm-qwen-small.llmd-demo.svc.cluster.local:8000/v1
      api_key: none

general_settings:
  master_key: os.environ/LITELLM_MASTER_KEY
```

### 10.5 Check local health inside the container

```bash
kubectl --context "$CTX" exec deployment/litellm \
  -n llmd-demo -- sh -c '
    echo "===== PROCESS STATE ====="
    cat /proc/1/status | grep -E "State|Threads|VmRSS"

    echo "===== PROCESS COMMAND ====="
    tr "\000" " " < /proc/1/cmdline
    echo

    echo "===== LOCAL API TEST ====="
    python -c "import urllib.request; print(urllib.request.urlopen(\"http://127.0.0.1:4000/health/liveliness\", timeout=5).status)" 2>&1
  '
```

The local health test eventually returned:

```text
200
```

The process had approximately 837612 kB resident memory at the time of inspection.

This confirmed that the LiteLLM server had started and was listening locally.

### 10.6 Kubernetes readiness caveat

The Deployment did not initially define an explicit readiness or startup probe. Kubernetes therefore reported the pod as Ready even before the application had begun accepting connections.

For future hardening, consider adding a startup/readiness probe against:

```text
/health/liveliness
```

The successful final API tests below are the evidence that the application was actually serving requests.

---

## 11. Port-Forward LiteLLM

Once the local health endpoint returned HTTP 200, port-forwarding was retried.

Run in Terminal 1:

```bash
CTX=kind-llmd-agentgateway

kubectl --context "$CTX" port-forward \
  -n llmd-demo svc/litellm 4000:4000
```

Successful output:

```text
Forwarding from 127.0.0.1:4000 -> 4000
Forwarding from [::1]:4000 -> 4000
```

Keep this terminal open while running API tests in another terminal.

The endpoint is:

```text
http://localhost:4000
```

---

## 12. Retrieve the Master Key for Testing

In Terminal 2, retrieve the key from the Kubernetes Secret:

```bash
LITELLM_KEY=$(kubectl --context kind-llmd-agentgateway \
  get secret litellm-master-key-secret \
  -n llmd-demo \
  -o jsonpath='{.data.master-key}' | base64 -D)
```

The `base64 -D` option is used for decoding on macOS.

Do not print the key or commit it to source control.

---

## 13. End-to-End API Testing

### 13.1 Health endpoint

Command:

```bash
curl -i http://localhost:4000/health/liveliness
```

Actual successful response:

```http
HTTP/1.1 200 OK
content-type: application/json

"I'm alive!"
```

Result: **PASS**

This confirms that the LiteLLM API server is reachable through the Kubernetes Service and port-forward.

### 13.2 Model discovery

Command:

```bash
curl -sS http://localhost:4000/v1/models \
  -H "Authorization: Bearer $LITELLM_KEY"
```

Actual successful response:

```json
{
  "data": [
    {
      "id": "smollm",
      "object": "model",
      "created": 1677610602,
      "owned_by": "openai",
      "max_input_tokens": 512,
      "max_output_tokens": 512
    }
  ],
  "object": "list"
}
```

Result: **PASS**

The configured LiteLLM model alias `smollm` was returned by the API.

### 13.3 Chat-completion inference

Command:

```bash
curl -sS --max-time 120 \
  http://localhost:4000/v1/chat/completions \
  -H "Authorization: Bearer $LITELLM_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "smollm",
    "messages": [
      {
        "role": "user",
        "content": "Explain Kubernetes in simple terms."
      }
    ],
    "max_tokens": 100
  }'
```

Actual successful response, shortened for documentation:

```json
{
  "id": "chatcmpl-a7ba951e92923774",
  "model": "smollm",
  "object": "chat.completion",
  "system_fingerprint": "vllm-0.29.0-dd5029ba",
  "choices": [
    {
      "finish_reason": "length",
      "index": 0,
      "message": {
        "role": "assistant",
        "content": "Kubernetes is a large, decentralized, and highly advanced container orchestration system that helps manage and run multiple, tightly-coupled microservices..."
      }
    }
  ],
  "usage": {
    "completion_tokens": 100,
    "prompt_tokens": 38,
    "total_tokens": 138
  }
}
```

Result: **PASS**

Important evidence:

- Requested model alias: `smollm`
- Backend fingerprint: `vllm-0.29.0-dd5029ba`
- Prompt tokens: `38`
- Completion tokens: `100`
- Total tokens: `138`
- Finish reason: `length`

The `finish_reason` was `length` because the request explicitly limited the generated response to 100 tokens. This was not a routing failure.

The backend fingerprint and successful completion confirm that the request passed through LiteLLM and reached the vLLM backend.

### 13.4 Clear the local key

After testing:

```bash
unset LITELLM_KEY
```

The key remains stored in Kubernetes Secret; this only removes the local shell variable.

---

## 14. Final Verification Summary

| Validation | Expected result | Observed result |
|---|---|---|
| Master-key Secret | Exists in `llmd-demo` | PASS |
| ConfigMap | `litellm-config` created | PASS |
| Deployment | `litellm` available | PASS |
| LiteLLM pod | Running and Ready | PASS |
| LiteLLM Service | ClusterIP on port 4000 | PASS |
| Backend vLLM pod | Running and Ready | PASS |
| Health endpoint | HTTP 200 | PASS |
| Model discovery | `smollm` returned | PASS |
| Chat completion | Valid completion response | PASS |
| PostgreSQL dependency | Not used in final setup | PASS |
| Main project cluster | Not modified | PASS |

### Final architecture status

**Implemented and verified:**

```text
Client
  |
  v
LiteLLM Proxy (port 4000)
  |
  v
vLLM Service (port 8000)
  |
  v
HuggingFaceTB/SmolLM2-135M-Instruct
```

LiteLLM is successfully providing an OpenAI-compatible API endpoint in the dedicated Kubernetes cluster.

---

## 15. Useful Operational Commands

Set the dedicated context:

```bash
CTX=kind-llmd-agentgateway
```

### Check LiteLLM resources

```bash
kubectl --context "$CTX" get configmap,deployment,pod,svc \
  -n llmd-demo | grep litellm
```

### Check rollout

```bash
kubectl --context "$CTX" rollout status deployment/litellm \
  -n llmd-demo
```

### Check logs

```bash
kubectl --context "$CTX" logs deployment/litellm \
  -n llmd-demo --tail=100
```

### Describe the pod

```bash
kubectl --context "$CTX" describe pods \
  -n llmd-demo -l app=litellm
```

### Check the model backend

```bash
kubectl --context "$CTX" get pods,svc -n llmd-demo | grep vllm
```

### Port-forward LiteLLM

```bash
kubectl --context "$CTX" port-forward \
  -n llmd-demo svc/litellm 4000:4000
```

### Reapply the deployment manifest

If the local manifest is still available:

```bash
kubectl --context "$CTX" apply \
  -f /tmp/litellm-deployment.yaml
```

### Re-read the master key when required

```bash
kubectl --context "$CTX" get secret litellm-master-key-secret \
  -n llmd-demo \
  -o jsonpath='{.data.master-key}' | base64 -D
```

Avoid putting the decoded value in terminal logs, documentation, Git, or shared screenshots.

---

## 16. Current Scope and Future Integration

The completed and tested request path is:

```text
LiteLLM -> vLLM Service -> SmolLM2
```

The following integrations are **not part of the verified LiteLLM implementation yet**:

1. LiteLLM routing through Agent Gateway.
2. LiteLLM routing through llm-d InferencePool/EPP.
3. LiteLLM routing to Ollama.
4. Multiple model aliases and routing policies.
5. Persistent virtual-key management, budgets, teams, and spend tracking through a database.
6. Production ingress/TLS exposure and external client access.

These should be implemented as separate changes after preserving the current working direct-vLLM route.

### Suggested future architecture

A future multi-backend architecture may look like:

```text
                         Client Applications
                                  |
                                  v
                         LiteLLM Proxy
                                  |
                 +----------------+----------------+
                 |                |                |
                 v                v                v
             Direct vLLM     Agent Gateway       Other
             backend         / llm-d route       backends
                 |                |
                 v                v
              SmolLM2       Configured model pools
```

This is a future design direction, not the currently verified routing configuration. Avoid introducing circular routing where LiteLLM sends requests to Agent Gateway and Agent Gateway routes those requests back to LiteLLM.

---

## 17. Conclusion

LiteLLM Proxy was successfully deployed in the dedicated `kind-llmd-agentgateway` Kubernetes cluster using a database-free static YAML configuration.

The implementation includes:

- Kubernetes ConfigMap-based model configuration.
- A dedicated LiteLLM Deployment and ClusterIP Service.
- Master-key authentication using a Kubernetes Secret.
- Direct connectivity to the existing vLLM Service.
- Model registration under the `smollm` alias.
- Successful health, model-discovery, and chat-completion tests.

The temporary PostgreSQL resources and their credentials Secret were deleted. No PostgreSQL dependency remains in the final deployment.

**Final result:** LiteLLM Proxy is operational and successfully routes OpenAI-compatible chat-completion requests to the existing SmolLM2 vLLM backend.
