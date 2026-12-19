import pypandoc

markdown = r'''# HPA and VPA Implementation Documentation
## TDD React TypeScript Application — Kubernetes Autoscaling

**Repository:** `tdd-react-typescript-app`  
**GitOps branch:** `main`  
**Kubernetes context:** `kind-tdd-cicd`  
**Backend namespace:** `tdd-backend`  
**Backend Deployment:** `tdd-backend`  
**Date of implementation record:** December 2026

---

## 1. Overview

This document records the implementation of Horizontal Pod Autoscaling (HPA) and Vertical Pod Autoscaling (VPA) for the TDD application's backend, from the initial cluster checks through GitOps deployment and final verification.

The implementation uses:

- **KEDA** to create and manage the backend HPA using CPU utilization.
- **Metrics Server** to provide resource metrics used by CPU-based autoscaling.
- **Vertical Pod Autoscaler** to recommend CPU and memory requests.
- **Flux CD** to deploy and manage the autoscaling configuration through GitOps.

### 1.1 Final design

| Component | Responsibility | Final configuration |
|---|---|---|
| Metrics Server | Exposes pod/node resource metrics | Installed and healthy |
| KEDA | Creates/manages HPA from a ScaledObject | CPU utilization trigger |
| HPA | Adjusts backend replica count | Minimum 2, maximum 5, CPU target 60% |
| VPA | Recommends container resource requests | `updateMode: Off` |
| Flux CD | Reconciles configuration from Git | VPA child Kustomization healthy |

### 1.2 Why HPA and VPA are used together

- HPA adjusts the **number of backend pod replicas** according to CPU utilization.
- VPA analyzes resource usage and provides **CPU and memory recommendations**.
- VPA is deliberately configured in recommendation-only mode (`Off`). This avoids VPA automatically changing CPU requests while HPA is using CPU utilization as its scaling signal.

The two controllers therefore have separate responsibilities in this implementation.

---

## 2. Existing environment and prerequisites

The implementation was performed on a local Kind cluster.

### 2.1 Environment

| Item | Value |
|---|---|
| Kubernetes context | `kind-tdd-cicd` |
| Kubernetes version observed | `v1.36.1` |
| Cluster node | `tdd-cicd-control-plane` |
| Backend namespace | `tdd-backend` |
| Deployment | `tdd-backend` |
| Container | `backend` |
| KEDA chart version | `2.21.0` |
| VPA chart version | `0.18.0` |
| VPA chart app version observed | `1.8.1` |

### 2.2 Confirm the active cluster

```bash
kubectl config current-context
kubectl get nodes -o wide
kubectl get namespaces
```

Expected context:

```text
kind-tdd-cicd
```

### 2.3 Inspect the backend Deployment

```bash
kubectl get deployment tdd-backend -n tdd-backend
kubectl describe deployment tdd-backend -n tdd-backend
```

The backend container's resource configuration before the VPA recommendation was:

```yaml
resources:
  requests:
    cpu: 100m
    memory: 128Mi
  limits:
    cpu: 500m
    memory: 256Mi
```

These are the configured requests and limits, not live usage values.

### 2.4 Verify Metrics Server

HPA's CPU utilization calculation requires resource metrics. Verify that the Metrics API is available:

```bash
kubectl get apiservice v1beta1.metrics.k8s.io
kubectl top nodes
kubectl top pods -n tdd-backend
```

The implementation environment had a healthy `metrics.k8s.io` APIService and `kubectl top` returned node and pod metrics.

If `kubectl top` fails, investigate Metrics Server before troubleshooting CPU-based HPA behavior.

---

## 3. Horizontal Pod Autoscaling (HPA) implementation

### 3.1 HPA architecture

The backend HPA is managed by KEDA. The KEDA `ScaledObject` describes the scaling target, replica range, and CPU trigger. KEDA creates the corresponding Kubernetes HPA.

```text
Backend Deployment
       |
       | CPU resource metrics
       v
  Metrics Server
       |
       v
      KEDA
       |
       | ScaledObject
       v
 Kubernetes HPA
       |
       | adjusts replica count
       v
 Backend Pods (2 to 5)
```

### 3.2 Why KEDA rather than a second standalone HPA

The project already uses KEDA. A KEDA `ScaledObject` creates an HPA for its target Deployment.

**Important:** Do not create a second independent HPA for `tdd-backend` while the KEDA-generated HPA already targets that Deployment. Two HPAs controlling the same scale target can conflict.

The generated HPA observed in the cluster was:

```text
keda-hpa-tdd-backend
```

### 3.3 KEDA installation through Flux

KEDA was configured as a Flux-managed infrastructure component.

Relevant GitOps resource paths:

```text
devops/
└── flux/
    ├── bootstrap/
    │   └── keda-kustomization.yaml
    └── infrastructure/
        └── keda/
            ├── helmrepository.yaml
            └── helmrelease.yaml
```

The KEDA HelmRelease was configured for chart version `2.21.0` and release name `keda` in namespace `keda`.

Check the deployed resources:

```bash
kubectl get pods -n keda
kubectl get helmrepositories -n flux-system
kubectl get helmreleases -n flux-system
kubectl get crd | grep keda
```

### 3.4 Configure the backend ScaledObject

The backend ScaledObject is stored with the backend application manifests:

```text
devops/flux/applications/backend/scaledobject.yaml
```

Configuration:

```yaml
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata:
  name: tdd-backend
  namespace: tdd-backend
spec:
  scaleTargetRef:
    name: tdd-backend

  minReplicaCount: 2
  maxReplicaCount: 5

  pollingInterval: 30
  cooldownPeriod: 300

  triggers:
    - type: cpu
      metricType: Utilization
      metadata:
        value: "60"
```

#### Configuration explanation

| Field | Value | Meaning |
|---|---:|---|
| `scaleTargetRef.name` | `tdd-backend` | Deployment to scale |
| `minReplicaCount` | `2` | Keep at least two replicas |
| `maxReplicaCount` | `5` | Allow up to five replicas |
| `pollingInterval` | `30` seconds | KEDA polling interval |
| `cooldownPeriod` | `300` seconds | KEDA cooldown setting |
| Trigger type | `cpu` | CPU-based trigger |
| `metricType` | `Utilization` | CPU utilization relative to requests |
| Trigger value | `60` | Target CPU utilization of 60% |

**Operational note:** With `minReplicaCount: 2`, the workload does not scale to zero. KEDA's polling and cooldown settings are especially relevant to scale-to-zero/idle behavior; do not interpret them as a guarantee that ordinary HPA scale-up or scale-down will wait exactly those durations.

### 3.5 Remove the fixed replica count from the Deployment manifest

The backend Deployment manifest previously declared a fixed replica count:

```yaml
spec:
  replicas: 1
```

That fixed value was removed from the Git-managed Deployment manifest so that GitOps does not continually reapply a fixed replica count over the autoscaler's desired count.

The autoscaler should control the replica count for this workload.

Inspect the Deployment manifest and verify that it does not declare a fixed `spec.replicas` value:

```bash
grep -n -A8 '^spec:' devops/flux/applications/backend/deployment.yaml
```

Do not remove the entire Deployment `spec`; only avoid declaring a fixed replica count when autoscaling owns it.

### 3.6 Verify the KEDA ScaledObject and generated HPA

```bash
kubectl get scaledobject -n tdd-backend
kubectl describe scaledobject tdd-backend -n tdd-backend

kubectl get hpa -n tdd-backend
kubectl describe hpa keda-hpa-tdd-backend -n tdd-backend
```

The generated HPA should target:

```text
Deployment/tdd-backend
```

Expected configuration:

- Minimum replicas: `2`
- Maximum replicas: `5`
- CPU target: `60%`

---

## 4. Vertical Pod Autoscaling (VPA) implementation

### 4.1 VPA purpose and operating mode

VPA observes container resource usage and calculates recommended CPU and memory requests.

This implementation uses:

```yaml
updatePolicy:
  updateMode: Off
```

In `Off` mode, VPA publishes recommendations but does not automatically apply them to pods.

This mode was selected because HPA is using CPU utilization as its scaling signal. Automatically changing CPU requests can change the utilization denominator and affect HPA behavior. Keeping VPA recommendation-only avoids that automatic resource mutation while both systems are evaluated.

### 4.2 VPA components

The VPA installation includes three main components:

| Component | Responsibility |
|---|---|
| Recommender | Calculates resource recommendations |
| Updater | Handles pod updates when an applicable update mode is configured |
| Admission Controller | Applies VPA recommendations to newly created pods when applicable |

All three components were deployed and verified as Running in the `kube-system` namespace.

### 4.3 Add the VPA Helm repository

The Helm repository used was:

```bash
helm repo add autoscaler https://kubernetes.github.io/autoscaler
helm repo update
```

Inspect the chart version and values:

```bash
helm show chart autoscaler/vertical-pod-autoscaler --version 0.18.0
helm show values autoscaler/vertical-pod-autoscaler --version 0.18.0
```

The selected chart version was `0.18.0` (app version observed: `1.8.1`).

### 4.4 VPA GitOps folder structure

The VPA installation was added as a separate Flux-managed child Kustomization so that it could be reconciled independently of the infrastructure Kustomization.

```text
devops/
└── flux/
    ├── kustomization.yaml
    ├── bootstrap/
    │   ├── infrastructure-kustomization.yaml
    │   └── vpa-kustomization.yaml
    └── autoscaling/
        └── vpa/
            ├── kustomization.yaml
            ├── helmrepository.yaml
            ├── helmrelease.yaml
            └── tdd-backend-vpa.yaml
```

The root `devops/flux/kustomization.yaml` includes:

```yaml
resources:
  # Other existing resources...
  - bootstrap/vpa-kustomization.yaml
```

Keep the other existing resources in the file; add the VPA entry rather than replacing the list.

### 4.5 VPA child Flux Kustomization

File: `devops/flux/bootstrap/vpa-kustomization.yaml`

```yaml
apiVersion: kustomize.toolkit.fluxcd.io/v1
kind: Kustomization
metadata:
  name: vpa
  namespace: flux-system
spec:
  interval: 1m
  path: ./devops/flux/autoscaling/vpa
  prune: true
  sourceRef:
    kind: GitRepository
    name: tdd-project
  wait: true
```

This tells Flux to reconcile the VPA resources from the dedicated directory.

### 4.6 VPA Helm repository

File: `devops/flux/autoscaling/vpa/helmrepository.yaml`

The repository resource points to the Kubernetes autoscaler Helm repository:

```yaml
apiVersion: source.toolkit.fluxcd.io/v1
kind: HelmRepository
metadata:
  name: autoscaler
  namespace: flux-system
spec:
  interval: 1h
  url: https://kubernetes.github.io/autoscaler
```

### 4.7 VPA HelmRelease

File: `devops/flux/autoscaling/vpa/helmrelease.yaml`

The deployed configuration was:

```yaml
apiVersion: helm.toolkit.fluxcd.io/v2
kind: HelmRelease
metadata:
  name: vertical-pod-autoscaler
  namespace: flux-system
spec:
  interval: 10m
  releaseName: vertical-pod-autoscaler
  targetNamespace: kube-system

  chart:
    spec:
      chart: vertical-pod-autoscaler
      version: "0.18.0"
      sourceRef:
        kind: HelmRepository
        name: autoscaler
        namespace: flux-system
      interval: 1h

  install:
    createNamespace: false
    crds: CreateReplace

  upgrade:
    crds: CreateReplace

  values:
    crds:
      enabled: true
      keep: true

    recommender:
      enabled: true
      replicas: 1

    updater:
      enabled: true
      replicas: 1

    admissionController:
      enabled: true
      replicas: 1
      registerWebhook: false

      certManager:
        enabled: true
        createSelfSignedIssuer:
          enabled: true

      tls:
        create: false

      mutatingWebhookConfiguration:
        namespaceSelector:
          matchLabels:
            kubernetes.io/metadata.name: tdd-backend
```

#### Important HelmRelease details

- VPA components are installed into `kube-system`.
- CRDs are enabled and managed by the HelmRelease.
- Recommender, updater, and admission controller are enabled with one replica each.
- The webhook namespace selector limits webhook matching to the `tdd-backend` namespace.
- cert-manager is used for webhook certificate resources.
- The chart's webhook registration setting is explicitly configured as `false` in this deployment. The rendered webhook configuration and certificate resources were inspected and verified during implementation.

### 4.8 Webhook and certificate verification

The VPA admission webhook requires valid TLS certificate material.

The implementation used cert-manager resources for the webhook CA and certificate. The following resources were observed Ready:

- `vertical-pod-autoscaler-selfsigned` Issuer
- `vertical-pod-autoscaler-ca` Issuer
- `vertical-pod-autoscaler-webhook-ca` Certificate
- `vertical-pod-autoscaler-webhook-cert` Certificate

Verify them with:

```bash
kubectl get issuers,certificates -n kube-system
kubectl describe certificate vertical-pod-autoscaler-webhook-ca -n kube-system
kubectl describe certificate vertical-pod-autoscaler-webhook-cert -n kube-system
```

Inspect the webhook configuration:

```bash
kubectl get mutatingwebhookconfigurations
kubectl get mutatingwebhookconfiguration -o yaml
```

During implementation, the webhook's namespace selector was verified as:

```yaml
namespaceSelector:
  matchLabels:
    kubernetes.io/metadata.name: tdd-backend
```

The configured failure policy was `Ignore`. Review the rendered live webhook configuration after chart upgrades rather than assuming chart defaults remain unchanged.

### 4.9 Backend VPA policy

File: `devops/flux/autoscaling/vpa/tdd-backend-vpa.yaml`

```yaml
apiVersion: autoscaling.k8s.io/v1
kind: VerticalPodAutoscaler
metadata:
  name: tdd-backend
  namespace: tdd-backend

spec:
  targetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: tdd-backend

  updatePolicy:
    updateMode: Off
```

#### Explanation

| Field | Purpose |
|---|---|
| `targetRef.apiVersion` | API version of the target Deployment |
| `targetRef.kind` | Target resource kind |
| `targetRef.name` | Backend Deployment name |
| `updateMode: Off` | Generate recommendations without automatically applying them |

### 4.10 VPA Kustomization

File: `devops/flux/autoscaling/vpa/kustomization.yaml`

```yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

resources:
  - helmrepository.yaml
  - helmrelease.yaml
  - tdd-backend-vpa.yaml
```

This includes the repository, HelmRelease, and backend VPA policy in the VPA child reconciliation.

---

## 5. GitOps safety and reconciliation

### 5.1 Why the infrastructure Kustomization was kept suspended

The existing `tdd-infrastructure` Flux Kustomization had been suspended intentionally because its infrastructure path contained unrelated pending changes, including observability and OpenSearch/Data Prepper resources.

The VPA deployment was therefore managed through its own child Kustomization:

```text
tdd-project
   |
   +-- vpa
   |    |
   |    +-- devops/flux/autoscaling/vpa
   |
   +-- tdd-infrastructure (kept suspended)
```

The suspension was also added to the Git-managed manifest:

File: `devops/flux/bootstrap/infrastructure-kustomization.yaml`

Relevant configuration:

```yaml
spec:
  interval: 1m
  suspend: true
  path: ./devops/flux/infrastructure
```

This makes the intended suspension declarative. It prevents a parent reconciliation from unintentionally clearing the live suspension.

**Do not resume `tdd-infrastructure` merely to deploy VPA.** The VPA child Kustomization is the independent deployment path.

### 5.2 Validate manifests before committing

From the repository root:

```bash
kubectl kustomize devops/flux
kubectl kustomize devops/flux/autoscaling/vpa
git diff --check
git status
```

Inspect the rendered VPA resources and confirm that the root Kustomization includes `bootstrap/vpa-kustomization.yaml`.

### 5.3 Commit and push

The implementation was committed and pushed in stages. The relevant final GitOps commits were:

| Commit | Purpose |
|---|---|
| `01ac17c` | Configure VPA with Flux GitOps |
| `d3e42ea` | Add backend VPA recommendation policy |
| `39ffe7c` | Keep infrastructure Flux reconciliation suspended |

Push changes to the configured remote branch:

```bash
git add devops/flux
git commit -m "chore: configure autoscaling GitOps resources"
git push origin main
```

Use the actual changed files and an appropriate commit message for future changes. Do not create an empty commit if there are no changes.

### 5.4 Reconcile the Git source and root Kustomization

After pushing:

```bash
flux reconcile source git tdd-project -n flux-system
flux reconcile kustomization tdd-project -n flux-system --with-source
```

Check Flux status:

```bash
kubectl get gitrepositories -n flux-system
kubectl get kustomizations -n flux-system
```

Expected behavior:

- Root `tdd-project` applies the latest Git revision.
- Child `vpa` applies the same latest revision.
- `tdd-infrastructure` remains suspended and retains its prior applied revision.

Verify the suspension:

```bash
kubectl get kustomization tdd-infrastructure \
  -n flux-system \
  -o jsonpath='{.spec.suspend}{"\n"}'
```

Expected:

```text
true
```

---

## 6. Final verification

### 6.1 Verify VPA components

```bash
kubectl get pods -n kube-system | grep vertical-pod-autoscaler
kubectl get helmrelease -n flux-system
kubectl get crd | grep verticalpodautoscaler
```

The implementation verification showed these VPA pods Running:

- `vertical-pod-autoscaler-admission-controller`
- `vertical-pod-autoscaler-recommender`
- `vertical-pod-autoscaler-updater`

The VPA HelmRelease was Ready and the VPA CRDs were registered.

### 6.2 Verify the backend VPA object

```bash
kubectl get vpa -n tdd-backend
kubectl describe vpa tdd-backend -n tdd-backend
kubectl get vpa tdd-backend -n tdd-backend -o yaml
```

The backend VPA was created with:

```text
MODE: Off
PROVIDED: True
```

Its condition included:

```text
Type:   RecommendationProvided
Status: True
```

### 6.3 VPA recommendation observed

At the time of the recorded verification, VPA reported:

| Recommendation | CPU | Memory |
|---|---:|---:|
| Lower bound | 25m | 250Mi |
| Target | 25m | 250Mi |
| Uncapped target | 25m | 250Mi |
| Upper bound | 642m | 2895108011 bytes (approximately 2.7 GiB) |

These values are a point-in-time recommendation from the observed workload history. They are not permanent sizing guarantees.

### 6.4 Verify HPA

```bash
kubectl get hpa -n tdd-backend
kubectl describe hpa keda-hpa-tdd-backend -n tdd-backend
```

Recorded output:

```text
NAME                   REFERENCE                TARGETS       MINPODS   MAXPODS   REPLICAS
keda-hpa-tdd-backend   Deployment/tdd-backend   cpu: 1%/60%   2         5         2
```

This confirms that the KEDA-generated HPA was present and reporting CPU utilization against its 60% target.

### 6.5 Verify actual pod and node usage

```bash
kubectl top pods -n tdd-backend
kubectl top nodes
```

Recorded pod usage:

| Pod | CPU | Memory |
|---|---:|---:|
| `tdd-backend-dfb9d5f46-bncnc` | 1m | 39Mi |
| `tdd-backend-dfb9d5f46-k59wb` | 1m | 32Mi |

Recorded node usage:

| Node | CPU | CPU utilization | Memory | Memory utilization |
|---|---:|---:|---:|---:|
| `tdd-cicd-control-plane` | 1538m | 19% | 10413Mi | 65% |

These are the readings from the verification session, not expected fixed values.

---

## 7. Interpretation and operational guidance

### 7.1 HPA behavior

HPA calculates desired replica count using the configured CPU utilization target and available metrics.

In this implementation:

- The backend has a minimum of two replicas.
- The maximum is five replicas.
- The target CPU utilization is 60%.
- The observed CPU utilization at the verification point was 1%.
- The observed replica count was two.

A low CPU reading with two replicas is consistent with the configured minimum replica count.

### 7.2 VPA behavior

VPA's target recommendation at the verification point was:

- CPU: `25m`
- Memory: `250Mi`

The existing Deployment requests were:

- CPU: `100m`
- Memory: `128Mi`

The recommendation suggests that the current CPU request may be higher than the observed workload needs, while the memory recommendation is higher than the existing memory request.

Do not automatically replace the current requests based on a short observation window. Gather representative workload data and evaluate the recommendation over time.

### 7.3 Why VPA remains in Off mode

Keep `updateMode: Off` while CPU-based HPA is managing replicas unless a deliberate resource-management design has been evaluated and tested.

If VPA automatically changes CPU requests, CPU utilization percentages can change because utilization is calculated relative to the CPU request. That can affect HPA scaling behavior.

Recommendation-only mode allows the team to evaluate VPA data without allowing VPA to mutate pod resources.

### 7.4 Resource sizing caution

The observed node memory utilization was 65%. The VPA upper-bound memory recommendation was substantially higher than the current memory request and limit configuration.

Do not set the container memory request or limit to the VPA upper bound without checking node capacity, workload behavior, and application memory requirements.

---

## 8. Troubleshooting reference

### 8.1 `kubectl top` does not return metrics

Check:

```bash
kubectl get apiservice v1beta1.metrics.k8s.io
kubectl get pods -n kube-system
kubectl top nodes
```

Resolve Metrics Server/API availability before diagnosing CPU-based HPA metrics.

### 8.2 HPA is missing

Check the ScaledObject and KEDA:

```bash
kubectl get scaledobject -n tdd-backend
kubectl describe scaledobject tdd-backend -n tdd-backend
kubectl get pods -n keda
kubectl get hpa -n tdd-backend
```

Confirm that the ScaledObject references the correct Deployment and that KEDA is healthy.

### 8.3 VPA resource is missing

Check the Flux child Kustomization and HelmRelease:

```bash
kubectl get kustomization vpa -n flux-system
kubectl describe kustomization vpa -n flux-system
kubectl get helmrelease -n flux-system
kubectl get vpa -n tdd-backend
```

Also confirm that the root Kustomization includes the VPA bootstrap manifest and that the Git source has fetched the commit containing the VPA policy.

### 8.4 VPA has no recommendation yet

Check:

```bash
kubectl describe vpa tdd-backend -n tdd-backend
kubectl get pods -n tdd-backend
kubectl top pods -n tdd-backend
kubectl logs deployment/vertical-pod-autoscaler-recommender -n kube-system
```

Recommendations depend on observed workload data. Allow time for representative metrics to accumulate.

### 8.5 Flux infrastructure is suspended

Check:

```bash
kubectl get kustomization tdd-infrastructure -n flux-system \
  -o jsonpath='{.spec.suspend}{"\n"}'
```

The expected value for this implementation is:

```text
true
```

Do not resume it as a workaround for a VPA deployment issue. Troubleshoot the dedicated `vpa` child Kustomization instead.

---

## 9. Post-implementation validation and next steps

The following checks were completed successfully:

- [x] Active Kind cluster and backend Deployment inspected.
- [x] Metrics Server API available and `kubectl top` working.
- [x] KEDA ScaledObject configured for backend CPU utilization.
- [x] KEDA-generated HPA present with 2–5 replica range and 60% CPU target.
- [x] Fixed Deployment replica declaration removed so autoscaling can own replica count.
- [x] VPA Helm chart installed through Flux.
- [x] VPA recommender, updater, and admission controller pods Running.
- [x] VPA CRDs registered.
- [x] Webhook certificate resources issued and webhook configuration inspected.
- [x] Backend VPA policy created with `updateMode: Off`.
- [x] VPA recommendation successfully provided.
- [x] Flux root and VPA child Kustomizations applied the latest recorded revision.
- [x] Infrastructure Kustomization suspension preserved declaratively.
- [x] HPA, VPA, pod metrics, and node metrics verified.

### Recommended next validation

A controlled backend load test has not been recorded as completed in this implementation log. It is the next useful validation step.

During a controlled test:

1. Generate representative backend traffic in a test environment.
2. Watch HPA metrics and replica count:

   ```bash
   kubectl get hpa -n tdd-backend -w
   kubectl get pods -n tdd-backend -w
   ```

3. Monitor resource usage:

   ```bash
   kubectl top pods -n tdd-backend
   kubectl top nodes
   ```

4. Inspect VPA recommendations after the workload has run:

   ```bash
   kubectl describe vpa tdd-backend -n tdd-backend
   ```

5. Confirm that VPA remains in `Off` mode and that it has not automatically changed Deployment resource requests.

Use a controlled test duration and traffic level appropriate for the local Kind cluster. Do not assume that a successful HPA status check alone proves scale-up under load.

---

## 10. Final outcome

The TDD backend now has a GitOps-managed autoscaling configuration:

- **HPA through KEDA:** CPU-based horizontal scaling from two to five backend replicas, with a 60% CPU utilization target.
- **VPA:** CPU and memory recommendations for the backend container, with automatic updates disabled.
- **Metrics Server:** Supplies the resource metrics required for CPU-based scaling and usage inspection.
- **Flux CD:** Manages the VPA installation and backend VPA policy through a dedicated child Kustomization.
- **Infrastructure safety:** The unrelated infrastructure Kustomization remains suspended and its suspension is declared in Git.

At the final recorded verification, HPA and VPA were both present and reporting healthy status. VPA had provided recommendations, and the backend had two running replicas. A controlled load test remains the next step for validating actual HPA scale-up behavior.

---

## Appendix A — Useful commands

```bash
# Cluster
kubectl config current-context
kubectl get nodes -o wide

# Metrics
kubectl get apiservice v1beta1.metrics.k8s.io
kubectl top nodes
kubectl top pods -n tdd-backend

# KEDA and HPA
kubectl get scaledobject -n tdd-backend
kubectl describe scaledobject tdd-backend -n tdd-backend
kubectl get hpa -n tdd-backend
kubectl describe hpa keda-hpa-tdd-backend -n tdd-backend

# VPA
kubectl get vpa -n tdd-backend
kubectl describe vpa tdd-backend -n tdd-backend
kubectl get pods -n kube-system | grep vertical-pod-autoscaler

# Flux
kubectl get gitrepositories -n flux-system
kubectl get kustomizations -n flux-system
kubectl get helmreleases -n flux-system

# Preserve infrastructure suspension
kubectl get kustomization tdd-infrastructure -n flux-system \
  -o jsonpath='{.spec.suspend}{"\n"}'

# GitOps reconciliation
flux reconcile source git tdd-project -n flux-system
flux reconcile kustomization tdd-project -n flux-system --with-source

# Manifest validation
kubectl kustomize devops/flux
kubectl kustomize devops/flux/autoscaling/vpa
git diff --check
```

## Appendix B — Important distinction

This document records the actual configuration and verification results observed during implementation. Recommendation values and utilization readings are point-in-time values and will change as workload behavior changes. The controlled load test is listed as a future validation step, not as a completed test.
'''

