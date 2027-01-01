# Kubernetes Sandbox Platform — Complete Implementation Documentation

**Project:** TDD Challenge Desktop Application  
**Repository:** `https://github.com/Dataxis-UditSingh/tdd_project`  
**Branch:** `main`  
**Implementation commit:** `3a4b74f`  
**Commit message:** `feat(sandbox): implement isolated Kubernetes sandbox platform`  
**Implementation date:** 31 December 2026 – 1 January 2027  
**Status:** Implemented, tested and pushed to GitHub

---

# 1. Project Overview

## 1.1 Objective

The objective was to implement an isolated Kubernetes-based Sandbox Execution Platform inside the existing TDD Challenge application.

The platform allows users to write and execute Python and Node.js code through the application's frontend. Code execution takes place inside temporary Kubernetes Jobs instead of running directly inside the application backend or desktop process.

The platform provides:

- Python 3.12 execution.
- Node.js 22 execution.
- Isolated Kubernetes Job execution.
- gVisor runtime isolation.
- Resource requests and limits.
- Execution timeout enforcement.
- Execution cancellation.
- Execution status tracking.
- Execution logs collection.
- Persistent execution history.
- Automatic Kubernetes resource cleanup.
- Background execution reconciliation.
- Restricted controller authentication.
- Sandbox frontend integration.

## 1.2 High-level architecture

The implementation uses three primary application components:

1. React frontend — provides the Sandbox UI.
2. Express backend — validates and forwards execution requests.
3. Sandbox Controller — communicates with Kubernetes and manages execution Jobs.

Kubernetes executes the submitted code inside isolated Pods.

### Architecture diagram

```mermaid
flowchart TD
    A[User] --> B[Electron Desktop Application]
    B --> C[React Frontend]
    C --> D[Sandbox Panel]
    D --> E[Express Backend API]

    E --> F[Sandbox Client]
    F --> G[Sandbox Controller API]

    G --> H[Authentication Middleware]
    H --> I[Execution API]
    I --> J[Kubernetes API]

    J --> K[Sandbox Runtime Namespace]
    K --> L[Kubernetes Job]
    L --> M[gVisor Runtime]
    M --> N[Python 3.12 / Node.js 22]

    I --> O[Execution Store]
    G --> P[Background Reconciler]
    P --> J
    P --> O

    O --> G
    G --> F
    F --> E
    E --> C
    C --> D
```

## 1.3 Execution workflow

The execution lifecycle follows this sequence:

1. User opens the Sandbox panel.
2. User selects Python or Node.js.
3. User enters code and selects a timeout.
4. Frontend sends a request to the backend.
5. Backend validates the request.
6. Backend forwards the request to the Sandbox Controller.
7. Controller validates the execution request.
8. Controller generates a unique execution ID.
9. Controller creates an execution record.
10. Controller creates a Kubernetes Job.
11. Kubernetes schedules the Job.
12. The execution container runs under gVisor.
13. Controller collects status and logs.
14. Background reconciler updates execution state.
15. Completed Kubernetes resources are removed.
16. Execution history remains available through persistent storage.
17. Frontend displays execution status and output.

---

# 2. Architecture and Technology Stack

## 2.1 Existing application stack

| Component | Technology |
|---|---|
| Desktop application | Electron |
| Frontend | React |
| Language | TypeScript |
| Build tool | Vite |
| Styling | CSS |
| Backend | Node.js |
| Backend framework | Express |
| Backend module system | ES Modules |
| Testing | Vitest |
| HTTP testing | Supertest |
| Container runtime | Docker |
| Kubernetes | Kind |
| Kubernetes client | `@kubernetes/client-node` |
| Sandbox runtime | gVisor |
| Python runtime | Python 3.12 Alpine |
| Node runtime | Node.js 22 Alpine |
| Execution storage | JSON-backed persistent store |

## 2.2 Existing architecture preservation

The implementation was added to the existing TDD Challenge application.

The following existing components were preserved:

- Electron desktop application.
- Existing React frontend.
- Existing Express backend.
- Existing AI Agent Router.
- Existing LiteLLM integration.
- Existing OpenTelemetry instrumentation.
- Existing application routing.

The Sandbox Controller was added as a separate workspace rather than merging Kubernetes execution logic into the main backend.

This separation ensures that the application backend does not need direct Kubernetes credentials.

---

# 3. Kubernetes Sandbox Cluster Setup

## 3.1 Dedicated cluster

A dedicated Kind cluster named `kind-sandbox` was used for sandbox execution.

The cluster was separated from existing development clusters.

Existing clusters were not intentionally modified or removed as part of the Sandbox implementation.

The dedicated cluster uses:

- Cluster name: `kind-sandbox`
- Kubernetes context: `kind-sandbox`
- Kubernetes namespace: `sandbox-runtime`
- RuntimeClass: `gvisor`

## 3.2 Dedicated kubeconfig files

Two kubeconfig files were established.

| File | Purpose |
|---|---|
| `~/.kube/kind-sandbox.kubeconfig` | Administrative cluster operations |
| `~/.kube/kind-sandbox-controller.kubeconfig` | Restricted controller access |

Environment variables:

```bash
export SANDBOX_DIR="$HOME/.cache/kind-sandbox"

export SANDBOX_KUBECONFIG="$HOME/.kube/kind-sandbox.kubeconfig"

export SANDBOX_CONTROLLER_KUBECONFIG="$HOME/.kube/kind-sandbox-controller.kubeconfig"
```

Administrative Kubernetes commands use:

```bash
kubectl --kubeconfig "$SANDBOX_KUBECONFIG"
```

Controller Kubernetes operations use the dedicated controller kubeconfig.

The controller does not load the default administrative kubeconfig.

## 3.3 Controller ServiceAccount

A dedicated ServiceAccount was created:

```text
sandbox-controller
```

Namespace:

```text
sandbox-runtime
```

The controller was granted namespace-scoped permissions through a Role and RoleBinding.

A separate ClusterRole and ClusterRoleBinding provide limited readiness permissions.

## 3.4 Kubernetes authentication issue and resolution

During controller integration, the dedicated controller kubeconfig initially failed Kubernetes authentication.

The API returned:

```text
401 Unauthorized
```

The controller kubeconfig did not contain valid authentication credentials.

The configuration was rebuilt using a ServiceAccount token generated through:

```bash
kubectl --kubeconfig "$SANDBOX_KUBECONFIG" \
  create token sandbox-controller \
  --namespace sandbox-runtime \
  --duration=24h
```

The token was installed in the dedicated controller kubeconfig.

File permissions were restricted:

```bash
chmod 600 "$SANDBOX_CONTROLLER_KUBECONFIG"
```

The controller readiness endpoint subsequently returned HTTP 200 and confirmed successful Kubernetes connectivity.

The controller was also checked using:

```bash
kubectl --kubeconfig "$SANDBOX_CONTROLLER_KUBECONFIG" \
  auth can-i create jobs -n sandbox-runtime
```

The result was:

```text
yes
```

**Operational limitation:** The current token was requested with a 24-hour duration. Automatic token renewal has not yet been implemented. The controller's authentication will therefore need renewal before or after token expiry.

---

# 4. Kubernetes Namespace Security

## 4.1 Dedicated namespace

All execution Jobs are created inside:

```text
sandbox-runtime
```

This provides a dedicated boundary for sandbox workloads.

## 4.2 Pod Security Admission

The namespace has the following labels:

```yaml
pod-security.kubernetes.io/enforce: restricted
pod-security.kubernetes.io/audit: restricted
pod-security.kubernetes.io/warn: restricted
```

Verification:

```bash
kubectl --kubeconfig "$SANDBOX_KUBECONFIG" \
  get namespace sandbox-runtime --show-labels
```

Observed result:

```text
pod-security.kubernetes.io/audit=restricted
pod-security.kubernetes.io/enforce=restricted
pod-security.kubernetes.io/warn=restricted
```

## 4.3 ResourceQuota

ResourceQuota:

```text
sandbox-resource-quota
```

Verified configuration:

| Resource | Hard limit |
|---|---:|
| Jobs | 1 |
| Pods | 2 |
| CPU requests | 1 |
| CPU limits | 2 |
| Memory requests | 1Gi |
| Memory limits | 2Gi |
| Ephemeral storage requests | 1Gi |
| Ephemeral storage limits | 2Gi |

These limits restrict aggregate resource consumption inside the namespace.

Verification:

```bash
kubectl --kubeconfig "$SANDBOX_KUBECONFIG" \
  describe resourcequota sandbox-resource-quota \
  -n sandbox-runtime
```

## 4.4 LimitRange

LimitRange:

```text
sandbox-container-limits
```

Verified configuration:

| Resource | Minimum | Maximum | Default request | Default limit |
|---|---:|---:|---:|---:|
| Memory | 64Mi | 1Gi | 128Mi | 512Mi |
| CPU | 50m | 1 | 100m | 500m |
| Ephemeral storage | — | 1Gi | 128Mi | 512Mi |

Verification:

```bash
kubectl --kubeconfig "$SANDBOX_KUBECONFIG" \
  describe limitrange sandbox-container-limits \
  -n sandbox-runtime
```

## 4.5 NetworkPolicy

NetworkPolicy:

```text
sandbox-default-deny
```

Configuration behavior:

- Applies to all Pods in `sandbox-runtime`.
- Denies ingress by default.
- Denies egress by default.
- Declares both Ingress and Egress policy types.

Verified policy:

```text
PodSelector: <none>

Allowing ingress traffic:
  <none>

Allowing egress traffic:
  <none>

Policy Types:
  Ingress, Egress
```

This prevents sandbox workloads from receiving or initiating network traffic unless another policy explicitly allows it.

## 4.6 gVisor RuntimeClass

RuntimeClass:

```yaml
apiVersion: node.k8s.io/v1
kind: RuntimeClass
metadata:
  name: gvisor
handler: runsc
```

Verification:

```bash
kubectl --kubeconfig "$SANDBOX_KUBECONFIG" \
  get runtimeclass
```

Observed result:

```text
NAME     HANDLER
gvisor   runsc
```

The execution Job explicitly requests this RuntimeClass.

## 4.7 Controller RBAC

Namespace Role:

```text
sandbox-controller-role
```

RoleBinding:

```text
sandbox-controller-binding
```

Permissions:

| Resource | Allowed operations |
|---|---|
| Jobs | create, get, list, watch, delete |
| Events | get, list, watch |
| Pods | get, list, watch |
| Pods/log | get |

A separate ClusterRole:

```text
sandbox-controller-readiness
```

provides readiness-related permissions for individual Node and RuntimeClass reads.

The controller was intentionally not granted unrestricted cluster-administrator permissions.

## 4.8 RBAC verification

Commands:

```bash
kubectl --kubeconfig "$SANDBOX_CONTROLLER_KUBECONFIG" \
  auth can-i create jobs -n sandbox-runtime

kubectl --kubeconfig "$SANDBOX_CONTROLLER_KUBECONFIG" \
  auth can-i get pods -n sandbox-runtime

kubectl --kubeconfig "$SANDBOX_CONTROLLER_KUBECONFIG" \
  auth can-i get pods/log -n sandbox-runtime

kubectl --kubeconfig "$SANDBOX_CONTROLLER_KUBECONFIG" \
  auth can-i delete jobs -n sandbox-runtime
```

All four checks returned:

```text
yes
```

---

# 5. Sandbox Controller Implementation

## 5.1 Controller architecture

A new independent workspace was created:

```text
sandbox-controller/
```

The controller is responsible for Kubernetes execution lifecycle management.

Responsibilities include:

- Kubernetes connectivity.
- Controller authentication.
- Job creation.
- Job status retrieval.
- Log collection.
- Execution cancellation.
- Execution history.
- Background reconciliation.
- Resource cleanup.
- Execution retention.

## 5.2 Package configuration

File:

```text
sandbox-controller/package.json
```

Package name:

```text
tdd-sandbox-controller
```

Main dependencies:

```json
{
  "dependencies": {
    "@kubernetes/client-node": "^2.0.3",
    "express": "^4.22.2"
  }
}
```

Development dependencies include:

- TypeScript
- TSX
- Vitest
- Supertest
- Express and Node.js type definitions

Scripts:

```json
{
  "scripts": {
    "dev": "tsx watch src/server.ts",
    "build": "tsc",
    "start": "node dist/server.js",
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```

## 5.3 TypeScript configuration

File:

```text
sandbox-controller/tsconfig.json
```

Important configuration:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true
  },
  "include": ["src/**/*.ts"],
  "exclude": [
    "src/**/*.test.ts",
    "src/**/*.spec.ts",
    "dist",
    "node_modules"
  ]
}
```

This enables strict TypeScript compilation and excludes test files from the production build.

## 5.4 Kubernetes client connection

File:

```text
sandbox-controller/src/kubernetes/cluster.ts
```

This module manages Kubernetes client initialization.

The controller loads the dedicated kubeconfig rather than relying on the user's default Kubernetes context.

It provides the Kubernetes API clients used by execution routes and the reconciler.

The readiness endpoint uses Kubernetes connectivity checks to verify the controller's cluster access.

## 5.5 Controller authentication middleware

File:

```text
sandbox-controller/src/middleware/controller-auth.middleware.ts
```

Authentication uses:

```text
X-Sandbox-Token
```

The token is configured through:

```text
SANDBOX_CONTROLLER_TOKEN
```

The middleware uses constant-time token comparison through Node.js `timingSafeEqual`.

Authentication behavior:

| Condition | Response |
|---|---|
| Token not configured | HTTP 503 |
| Missing request token | HTTP 401 |
| Invalid request token | HTTP 401 |
| Valid token | Request continues |

The token is stored in local `.env` files and is not intended to be committed to Git.

## 5.6 Controller application

File:

```text
sandbox-controller/src/app.ts
```

The controller exposes:

```text
GET /health
GET /ready
/api/*
```

Behavior:

- `/health` is publicly accessible for basic process health.
- `/ready` requires controller authentication and checks Kubernetes readiness.
- `/api` requires controller authentication.

The controller binds to:

```text
127.0.0.1:4010
```

It is not exposed as a public network service.

## 5.7 Controller server

File:

```text
sandbox-controller/src/server.ts
```

Responsibilities:

- Start the Express application.
- Bind to the loopback interface.
- Start the background execution reconciler.
- Handle graceful shutdown.
- Stop background reconciliation during shutdown.

Start the controller:

```bash
npm run dev --workspace sandbox-controller
```

---

# 6. Execution API Implementation

## 6.1 Execution route

File:

```text
sandbox-controller/src/modules/execution/execution.routes.ts
```

The execution route accepts Python and Node.js execution requests.

Supported languages:

```text
python
node
```

Runtime images:

| Language | Image |
|---|---|
| Python | `python:3.12-alpine` |
| Node.js | `node:22-alpine` |

Request validation:

| Input | Validation |
|---|---|
| Language | Python or Node.js |
| Code | String |
| Code length | Maximum 16 KB |
| Timeout | Integer |
| Minimum timeout | 5 seconds |
| Maximum timeout | 60 seconds |

Example request:

```json
{
  "language": "python",
  "code": "print('Hello from Sandbox')",
  "timeoutSeconds": 30
}
```

## 6.2 Execution ID

Every execution receives a unique UUID.

Example:

```text
65153785-eecb-429e-8de3-a5379da31f23
```

Job naming format:

```text
sandbox-<execution-id>
```

Example:

```text
sandbox-65153785-eecb-429e-8de3-a5379da31f23
```

## 6.3 Job configuration

Execution Jobs include:

```yaml
spec:
  backoffLimit: 0
  activeDeadlineSeconds: 30
  ttlSecondsAfterFinished: 300
```

The Job uses:

```yaml
runtimeClassName: gvisor
```

The Pod disables automatic ServiceAccount token mounting:

```yaml
automountServiceAccountToken: false
```

The executor uses:

```yaml
securityContext:
  allowPrivilegeEscalation: false
  capabilities:
    drop:
      - ALL
  readOnlyRootFilesystem: true
```

Pod-level security context:

```yaml
securityContext:
  runAsGroup: 10001
  runAsNonRoot: true
  runAsUser: 10001
  seccompProfile:
    type: RuntimeDefault
```

Resource configuration:

```yaml
resources:
  requests:
    cpu: 100m
    memory: 128Mi
    ephemeral-storage: 128Mi
  limits:
    cpu: 500m
    memory: 512Mi
    ephemeral-storage: 512Mi
```

The Job also uses:

```yaml
restartPolicy: Never
```

## 6.4 Execution labels

Jobs use the following labels:

```yaml
app.kubernetes.io/name: sandbox-execution
app.kubernetes.io/managed-by: sandbox-controller
sandbox.execution/id: <execution-id>
```

These labels allow the controller to locate associated Jobs and Pods.

## 6.5 Job creation failure handling

The controller handles Kubernetes Job creation failures.

It:

1. Logs detailed errors internally.
2. Rechecks whether the Job exists.
3. Avoids assuming that every API error means the Job was not created.
4. Updates the execution record.
5. Returns a generic failure message to the API consumer.

Generic failure response message:

```text
Sandbox execution could not be created.
```

Raw internal Kubernetes errors are not returned to the frontend.

---

# 7. Execution Status API

File:

```text
sandbox-controller/src/modules/execution/execution-status.routes.ts
```

The status endpoint retrieves current execution state.

It checks Kubernetes Job conditions and associated Pods.

Status information includes:

- Execution ID.
- Job name.
- Namespace.
- Language.
- Timeout.
- Execution state.
- Created timestamp.
- Started timestamp.
- Completed timestamp.
- Job result information.
- Exit code.
- Logs capture timestamp.

The implementation also handles missing Jobs.

If the Kubernetes Job has already been removed, the controller falls back to the persisted execution record.

## 7.1 Exit-code implementation

File:

```text
sandbox-controller/src/modules/execution/execution-result.utils.ts
```

A utility was introduced to extract the executor container's exit code.

It specifically selects the container named:

```text
executor
```

This avoids reading an unrelated sidecar container's exit code.

Examples:

| Container result | Stored exit code |
|---|---:|
| Successful execution | 0 |
| Runtime exception | 1 |
| Container not terminated | null |
| Container status unavailable | null |

The utility is used by both the live status route and the background reconciler.

This ensures that exit codes are captured before Kubernetes resources are removed.

Tests:

```text
execution-result.utils.test.ts
```

Five tests verify successful execution, failure, sidecar handling and missing termination information.

---

# 8. Execution Logs API

File:

```text
sandbox-controller/src/modules/execution/execution-logs.routes.ts
```

The logs endpoint retrieves execution output.

The controller:

1. Loads the execution record.
2. Searches for the corresponding Pod.
3. Retrieves Pod logs.
4. Stores the collected logs.
5. Stores the capture timestamp.
6. Returns the logs to the backend.

Maximum log collection size:

```text
64 KiB
```

If the Kubernetes Pod has already disappeared, previously persisted logs are returned.

Example successful output:

```json
{
  "status": "SUCCEEDED",
  "logs": "Sandbox exit code test successful\n",
  "source": "persistent-store"
}
```

The source field indicates that the returned logs came from persistent storage rather than a currently running Kubernetes Pod.

This is important because execution Jobs and Pods are temporary.

---

# 9. Execution Cancellation

File:

```text
sandbox-controller/src/modules/execution/execution-cancel.routes.ts
```

Cancellation is implemented through a DELETE request.

The cancellation flow:

1. Validates the execution ID.
2. Loads the execution record.
3. Checks whether execution is already terminal.
4. Checks whether cancellation is already in progress.
5. Persists cancellation intent.
6. Deletes the Kubernetes Job.
7. Uses foreground deletion with zero grace period.
8. Allows the reconciler to verify resource removal.
9. Updates the record to `CANCELLED`.

The cancellation implementation also handles:

- Repeated cancellation requests.
- Already-cancelled executions.
- Terminal executions.
- Missing Jobs.
- Kubernetes deletion errors.
- Cancellation/completion race conditions.

Cancellation was verified end-to-end through the frontend.

Observed cancellation result:

```json
{
  "status": "CANCELLED",
  "reason": "USER_CANCELLED",
  "message": "Execution cancelled and Kubernetes resources removed."
}
```

Previously collected partial logs were preserved.

---

# 10. Execution State Management

## 10.1 Execution states

The execution store supports:

```text
CREATING
PENDING
RUNNING
SUCCEEDED
FAILED
TIMED_OUT
CANCELLED
CANCELLATION_REQUESTED
CLEANING
EXPIRED
```

These states distinguish active execution, terminal execution, cancellation and cleanup.

## 10.2 State lifecycle

```mermaid
stateDiagram-v2
    [*] --> CREATING
    CREATING --> PENDING
    PENDING --> RUNNING
    RUNNING --> SUCCEEDED
    RUNNING --> FAILED
    RUNNING --> TIMED_OUT
    RUNNING --> CANCELLATION_REQUESTED
    CANCELLATION_REQUESTED --> CANCELLED
    SUCCEEDED --> CLEANING
    FAILED --> CLEANING
    TIMED_OUT --> CLEANING
    CANCELLED --> CLEANING
    CLEANING --> EXPIRED
```

The diagram represents the intended lifecycle. In the current implementation, terminal execution records can remain in their terminal status while cleanup is tracked separately through `resourcesCleanedAt`.

---

# 11. Persistent Execution Store

File:

```text
sandbox-controller/src/modules/execution/store/execution.store.ts
```

The implementation uses JSON-backed persistent storage.

Default directory:

```text
~/.local/share/tdd-sandbox-controller/
```

Default file:

```text
executions.json
```

The directory can be overridden through:

```text
SANDBOX_DATA_DIR
```

## 11.1 Execution record

The record contains:

```typescript
export interface ExecutionRecord {
  id: string;
  jobName: string;
  namespace: string;

  language: 'python' | 'node';
  timeoutSeconds: number;

  status: ExecutionStatus;

  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;

  logs: string;
  logsCapturedAt: string | null;

  resourcesCleanedAt: string | null;

  exitCode: number | null;

  reason: string | null;
  message: string | null;

  updatedAt: string;
}
```

## 11.2 Atomic writes

The store uses:

- Directory creation.
- File reading.
- Temporary-file writing.
- Atomic rename.
- Serialized write operations.

The write queue helps prevent concurrent updates from overwriting each other.

## 11.3 Execution history retention

The store provides:

```typescript
pruneExecutionRecords({
  retentionDays,
  maxRecords
});
```

The pruning implementation:

- Identifies terminal records.
- Preserves active executions.
- Preserves records whose Kubernetes resources have not been confirmed cleaned.
- Removes eligible records based on retention and maximum record count.

This avoids deleting execution history while cleanup is still unresolved.

---

# 12. Background Execution Reconciler

File:

```text
sandbox-controller/src/modules/execution/reconciler/execution.reconciler.ts
```

The reconciler is responsible for maintaining execution state independently of frontend polling.

Configuration:

```typescript
const NAMESPACE = 'sandbox-runtime';
const MAX_LOG_BYTES = 64 * 1024;
const RECONCILE_INTERVAL_MS = 5000;
```

## 12.1 Reconciliation responsibilities

The reconciler:

1. Reads persisted execution records.
2. Checks associated Kubernetes Jobs.
3. Reads Job conditions.
4. Determines execution status.
5. Locates execution Pods.
6. Collects logs.
7. Captures exit codes.
8. Updates timestamps.
9. Deletes terminal Jobs after logs are persisted.
10. Verifies resource removal.
11. Updates cleanup timestamps.
12. Handles missing Jobs.
13. Cleans up eligible orphan Jobs.
14. Prunes eligible historical records.

## 12.2 Missing Job handling

A lifecycle issue was identified during implementation.

When a Job disappeared, active records could remain stuck in states such as:

```text
RUNNING
PENDING
CREATING
```

The reconciler was updated to handle this case.

A helper was introduced:

```typescript
getMissingJobRecordChanges(
  record,
  resourcesRemoved,
  timestamp
)
```

Behavior:

| Existing record | Resource state | Reconciler action |
|---|---|---|
| CANCELLATION_REQUESTED | Resources removed | CANCELLED |
| SUCCEEDED | Resources removed | Preserve status, mark cleanup |
| FAILED | Resources removed | Preserve status, mark cleanup |
| TIMED_OUT | Resources removed | Preserve status, mark cleanup |
| Active state | Job disappeared and Pods removed | FAILED / JOB_NOT_FOUND |
| Any state | Resources still present | No cleanup completion |

The helper also avoids repeated cleanup updates for records already marked as cleaned.

## 12.3 Orphan Job cleanup

The reconciler also checks Jobs managed by the Sandbox Controller.

Orphan cleanup validates:

- Managed-by label.
- Execution ID label.
- Job name.
- UUID validity.
- Creation timestamp.
- Whether the execution record exists.
- Minimum age of ten minutes.

Only eligible orphan Jobs are deleted.

---

# 13. Backend Integration

## 13.1 Sandbox routes

New files:

```text
backend/src/routes/sandbox.routes.ts
backend/src/routes/sandbox.routes.test.ts
```

The backend exposes the Sandbox API to the frontend.

The backend is responsible for:

- Validating and forwarding requests.
- Communicating with the controller.
- Returning execution responses.
- Handling controller errors.
- Enforcing controller request timeouts.

## 13.2 Sandbox client

New files:

```text
backend/src/sandbox/sandbox-client.ts
backend/src/sandbox/sandbox-client.test.ts
```

The Sandbox client communicates with the controller.

The backend does not communicate directly with the Kubernetes API.

## 13.3 Backend API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/sandboxes` | Create execution |
| GET | `/api/sandboxes` | Retrieve execution history |
| GET | `/api/sandboxes/:id` | Retrieve execution status |
| GET | `/api/sandboxes/:id/logs` | Retrieve execution logs |
| DELETE | `/api/sandboxes/:id` | Cancel execution |

## 13.4 Backend controller communication

The controller runs on:

```text
http://127.0.0.1:4010
```

The backend uses the shared private controller token.

The backend API runs on:

```text
http://127.0.0.1:4001
```

The existing LiteLLM configuration using port 4000 was preserved.

## 13.5 Backend server binding

File:

```text
backend/src/server.ts
```

The backend binds to:

```text
127.0.0.1
```

Port configuration:

```text
PORT=4001
```

## 13.6 CORS configuration

File:

```text
backend/src/app.ts
```

The application uses an explicit origin allowlist.

Default allowed origins include:

```text
http://localhost:5173
http://127.0.0.1:5173
```

Allowed methods:

```text
GET
POST
DELETE
OPTIONS
```

Allowed headers include:

```text
Content-Type
traceparent
tracestate
baggage
```

JSON request limit:

```text
64kb
```

The application also disables the Express `x-powered-by` header.

---

# 14. Frontend Integration

## 14.1 New Sandbox frontend directory

New directory:

```text
frontend/src/sandbox/
```

Files:

```text
frontend/src/sandbox/
├── SandboxPanel.css
├── SandboxPanel.tsx
├── sandbox-api.ts
├── sandbox-api.test.ts
└── sandbox.types.ts
```

## 14.2 SandboxPanel component

File:

```text
frontend/src/sandbox/SandboxPanel.tsx
```

The component provides the Sandbox execution interface.

Features:

- Collapsible Sandbox workspace.
- Python and Node.js language selection.
- Code editor area.
- Timeout selection.
- Run execution.
- Execution status.
- Execution output.
- Stop execution.
- History dropdown.
- History refresh.
- Execution selection.

The main Sandbox panel is collapsed by default.

The history section is also collapsed by default.

## 14.3 Language support

| Language | Runtime |
|---|---|
| Python | Python 3.12 |
| Node.js | Node.js 22 |

## 14.4 Timeout selection

The frontend provides:

```text
10 seconds
30 seconds
60 seconds
```

The backend and controller enforce the accepted timeout range of 5–60 seconds.

## 14.5 Sandbox API client

File:

```text
frontend/src/sandbox/sandbox-api.ts
```

The frontend API client implements:

```typescript
createSandbox()
getSandboxHistory()
getSandboxStatus()
getSandboxLogs()
cancelSandbox()
```

## 14.6 Sandbox types

File:

```text
frontend/src/sandbox/sandbox.types.ts
```

The frontend types represent execution requests, status responses, logs and history.

Status responses support the following metadata:

- Language.
- Timeout.
- Exit code.
- Execution timestamps.
- Result information.

## 14.7 Application integration

File:

```text
frontend/src/App.tsx
```

The Sandbox component was integrated into the existing application.

The application handles:

- Sandbox creation.
- Execution polling.
- Status updates.
- History refresh.
- Cancellation.
- Execution output.

Polling interval:

```text
2 seconds
```

The application refreshes execution history after creating an execution.

## 14.8 Frontend API configuration

File:

```text
frontend/vite.config.ts
```

The backend proxy target was configured to:

```text
http://localhost:4001
```

The existing `/v1` proxy configuration was retained.

---

# 15. Execution Lifecycle Verification

The platform was tested using real Kubernetes Jobs.

## 15.1 Python successful execution

Test code:

```python
print("Hello from Kubernetes Sandbox!")
print("Execution step: 1")
print("Execution step: 2")
print("Execution step: 3")
```

Observed output:

```text
Hello from Kubernetes Sandbox!
Execution step: 1
Execution step: 2
Execution step: 3
```

Result:

```text
SUCCEEDED
```

## 15.2 Node.js successful execution

Test code:

```javascript
console.log("Hello from Node.js Kubernetes Sandbox!");
console.log("Node execution step: 1");
console.log("Node execution step: 2");
console.log("Node execution step: 3");
```

Observed output:

```text
Hello from Node.js Kubernetes Sandbox!
Node execution step: 1
Node execution step: 2
Node execution step: 3
```

Result:

```text
SUCCEEDED
```

## 15.3 Timeout verification

A Python execution was created with a 60-second timeout.

The workload exceeded the allowed execution deadline.

Observed status:

```text
TIMED_OUT
```

Kubernetes reason:

```text
DeadlineExceeded
```

The execution logs were collected and preserved.

## 15.4 Cancellation verification

A long-running Python execution was started and cancelled through the Sandbox UI.

Observed result:

```text
CANCELLED
```

Reason:

```text
USER_CANCELLED
```

The partial execution output was retained.

The Kubernetes Job and Pod were removed.

## 15.5 Successful exit-code verification

Test code:

```python
print("Sandbox exit code test successful")
```

Execution ID:

```text
65153785-eecb-429e-8de3-a5379da31f23
```

Observed response:

```json
{
  "status": "SUCCEEDED",
  "exitCode": 0
}
```

Logs:

```text
Sandbox exit code test successful
```

## 15.6 Runtime failure verification

Test code:

```python
raise RuntimeError("Intentional sandbox failure test")
```

Execution ID:

```text
75b5a8de-fbbb-4c5e-a6e7-d1c566c38f59
```

Observed status:

```text
FAILED
```

Exit code:

```text
1
```

Kubernetes reason:

```text
BackoffLimitExceeded
```

Captured logs:

```text
Traceback (most recent call last):
  File "<string>", line 1, in <module>
RuntimeError: Intentional sandbox failure test
```

This confirmed that the controller captures non-zero exit codes and preserves the Python traceback.

## 15.7 Execution history verification

The history endpoint returned:

```text
GET /api/sandboxes
```

Observed:

```json
{
  "pagination": {
    "total": 26,
    "limit": 20,
    "offset": 0,
    "hasMore": true
  }
}
```

The history included successful, failed, timed-out and cancelled executions.

Recent records included:

| Execution | Status | Exit code | Logs |
|---|---|---:|---|
| Python successful execution | SUCCEEDED | 0 | Available |
| Python runtime exception | FAILED | 1 | Available |
| Python cancellation | CANCELLED | null | Available |
| Python timeout | TIMED_OUT | null | Available |

Older records created before exit-code capture was implemented can have `exitCode: null`. These historical records are not retroactively updated.

## 15.8 Cleanup verification

The history API returned `resourcesCleanedAt` for completed executions.

Example:

```json
{
  "resourcesCleanedAt": "2027-01-01T10:04:10.034Z"
}
```

The controller preserved historical execution information after removing Kubernetes resources.

---

# 16. Actual Kubernetes Job Security Verification

A real execution Job was inspected using:

```bash
kubectl --kubeconfig "$SANDBOX_KUBECONFIG" \
  get job sandbox-54f429a3-ad05-4ef1-8c0c-bc67a630b1d6 \
  -n sandbox-runtime -o yaml
```

The following configuration was verified.

| Security control | Verified value |
|---|---|
| RuntimeClass | gvisor |
| ServiceAccount token mounting | Disabled |
| Non-root execution | Enabled |
| User ID | 10001 |
| Group ID | 10001 |
| Privilege escalation | Disabled |
| Linux capabilities | ALL dropped |
| Root filesystem | Read-only |
| Seccomp | RuntimeDefault |
| CPU request | 100m |
| CPU limit | 500m |
| Memory request | 128Mi |
| Memory limit | 512Mi |
| Ephemeral storage request | 128Mi |
| Ephemeral storage limit | 512Mi |
| Job retries | 0 |
| Active deadline | 30 seconds |
| Finished Job TTL | 300 seconds |

The actual Kubernetes Job completed successfully:

```yaml
status:
  succeeded: 1
```

The associated Pod had subsequently been removed.

---

# 17. Automated Testing

All three application workspaces were tested independently.

## 17.1 Sandbox Controller tests

Command:

```bash
npm run test --workspace sandbox-controller
```

Result:

```text
Test Files  4 passed (4)
Tests       33 passed (33)
```

Breakdown:

| Test suite | Tests |
|---|---:|
| Execution result utility | 5 |
| Execution store | 6 |
| Controller authentication | 4 |
| Execution reconciler | 18 |
| **Total** | **33** |

Production build:

```bash
npm run build --workspace sandbox-controller
```

Result:

```text
TypeScript build successful
```

## 17.2 Backend tests

Command:

```bash
npm run test --workspace backend
```

Result:

```text
Test Files  11 passed (11)
Tests       66 passed (66)
```

The backend tests cover:

- Application API.
- Sandbox API routes.
- Sandbox client.
- Agent Router.
- Coding Agent.
- DevOps Agent.
- Documentation Agent.
- Testing Agent.
- DevOps output validation.
- Agent execution service.
- Undici instrumentation.

Production build:

```bash
npm run build --workspace backend
```

Result:

```text
TypeScript build successful
```

## 17.3 Frontend tests

Command:

```bash
npm run test --workspace frontend
```

Result:

```text
Test Files  4 passed (4)
Tests       17 passed (17)
```

Breakdown:

| Test suite | Tests |
|---|---:|
| App | 4 |
| API client | 2 |
| Sandbox API | 6 |
| ChallengeCard | 5 |
| **Total** | **17** |

Production build:

```bash
npm run build --workspace frontend
```

Result:

```text
TypeScript compilation successful
Vite production build successful
344 modules transformed
```

## 17.4 Overall automated test summary

| Workspace | Test files | Tests |
|---|---:|---:|
| Sandbox Controller | 4 | 33 |
| Backend | 11 | 66 |
| Frontend | 4 | 17 |
| **Total** | **19** | **116** |

All 116 automated tests passed.

All three individual production builds passed.

The root-level `test` and `build` scripts were intentionally kept separate from the Sandbox Controller workspace. Controller tests and builds are executed through their dedicated workspace commands.

---

# 18. Important Configuration and Environment Variables

## 18.1 Backend environment

The backend uses:

```env
PORT=4001
```

It also uses the shared private controller authentication token:

```env
SANDBOX_CONTROLLER_TOKEN=<private-token>
```

## 18.2 Controller environment

The controller uses:

```env
SANDBOX_CONTROLLER_TOKEN=<same-private-token>
```

It loads:

```text
~/.kube/kind-sandbox-controller.kubeconfig
```

Execution data directory can be customized with:

```env
SANDBOX_DATA_DIR=<custom-directory>
```

The `.env` files and Kubernetes credentials must not be committed to Git.

## 18.3 Frontend environment

File:

```text
frontend/.env
```

Configuration:

```env
VITE_API_URL=http://localhost:4001
```

## 18.4 Port summary

| Component | Address |
|---|---|
| Frontend | localhost:5173 |
| Backend | 127.0.0.1:4001 |
| Sandbox Controller | 127.0.0.1:4010 |

---

# 19. Running the Sandbox Platform

## 19.1 Start the Sandbox Controller

Open a terminal:

```bash
npm run dev --workspace sandbox-controller
```

The controller should bind to:

```text
127.0.0.1:4010
```

## 19.2 Start the backend

In another terminal:

```bash
npm run dev --workspace backend
```

The backend should bind to:

```text
127.0.0.1:4001
```

## 19.3 Start the frontend

In another terminal:

```bash
npm run dev --workspace frontend
```

The frontend should be available at:

```text
http://localhost:5173
```

## 19.4 Verify backend health

```bash
curl -s http://localhost:4001/api/health
```

Expected:

```json
{
  "status": "ok"
}
```

## 19.5 Verify controller health

```bash
curl -s http://127.0.0.1:4010/health
```

The basic controller health endpoint should return HTTP 200.

The authenticated readiness endpoint can be checked using the configured private token without printing that token in terminal output.

---

# 20. Git Changes and Repository Integration

## 20.1 Files created

### Sandbox Controller

```text
sandbox-controller/
├── package.json
├── tsconfig.json
├── vitest.config.ts
└── src/
    ├── app.ts
    ├── server.ts
    ├── kubernetes/
    │   └── cluster.ts
    ├── middleware/
    │   ├── controller-auth.middleware.ts
    │   └── controller-auth.middleware.test.ts
    └── modules/
        └── execution/
            ├── execution.routes.ts
            ├── execution-status.routes.ts
            ├── execution-logs.routes.ts
            ├── execution-cancel.routes.ts
            ├── execution-result.utils.ts
            ├── execution-result.utils.test.ts
            ├── reconciler/
            │   ├── execution.reconciler.ts
            │   └── execution.reconciler.test.ts
            └── store/
                ├── execution.store.ts
                └── execution.store.test.ts
```

### Backend

New files:

```text
backend/src/routes/sandbox.routes.ts
backend/src/routes/sandbox.routes.test.ts
backend/src/sandbox/sandbox-client.ts
backend/src/sandbox/sandbox-client.test.ts
```

Modified files:

```text
backend/src/app.ts
backend/src/server.ts
```

### Frontend

New files:

```text
frontend/src/sandbox/SandboxPanel.tsx
frontend/src/sandbox/SandboxPanel.css
frontend/src/sandbox/sandbox-api.ts
frontend/src/sandbox/sandbox-api.test.ts
frontend/src/sandbox/sandbox.types.ts
```

Modified files:

```text
frontend/src/App.tsx
frontend/src/App.test.tsx
frontend/vite.config.ts
```

### Root project

Modified files:

```text
package.json
package-lock.json
```

The Sandbox Controller was registered as a separate npm workspace.

The root-level test and build commands were deliberately not expanded to include the controller.

## 20.2 Git commit

Changes were staged and checked:

```bash
git diff --cached --check
```

The commit was created:

```bash
git commit -m "feat(sandbox): implement isolated Kubernetes sandbox platform"
```

Commit:

```text
3a4b74f
```

Commit statistics:

```text
34 files changed
5741 insertions
73 deletions
```

Changes were pushed:

```bash
git push origin main
```

Remote:

```text
https://github.com/Dataxis-UditSingh/tdd_project.git
```

Final Git verification:

```bash
git status
git log -1 --oneline
```

Observed:

```text
On branch main
Your branch is up to date with 'origin/main'.

nothing to commit, working tree clean
```

Latest commit:

```text
3a4b74f feat(sandbox): implement isolated Kubernetes sandbox platform
```

---

# 21. Known Limitations and Future Improvements

The following items should not be confused with completed implementation features.

## 21.1 ServiceAccount token renewal

Current controller authentication uses a time-limited 24-hour ServiceAccount token.

Automatic renewal is not implemented.

A renewal mechanism should be introduced before relying on long-running unattended operation.

The controller should continue using only its restricted kubeconfig. Any renewal mechanism should avoid exposing administrative credentials to the controller process.

## 21.2 Namespace isolation

The current v1 implementation uses a shared namespace:

```text
sandbox-runtime
```

Jobs are isolated through gVisor, restricted Pod security settings, RBAC, ResourceQuota, LimitRange and NetworkPolicy.

Creating a separate namespace for every execution has not been implemented.

## 21.3 Persistent storage

Execution history uses a local JSON file.

This is suitable for the current single-user local desktop implementation.

It is not a distributed database or multi-replica persistence solution.

## 21.4 Execution interface

The current implementation supports batch execution.

A persistent interactive terminal or long-running shell session is not implemented.

## 21.5 Events endpoint

The current implemented API endpoints are:

```text
POST   /api/sandboxes
GET    /api/sandboxes
GET    /api/sandboxes/:id
GET    /api/sandboxes/:id/logs
DELETE /api/sandboxes/:id
```

A separate execution events endpoint is not included in the current implementation.

## 21.6 Runtime images

The current implementation uses:

```text
python:3.12-alpine
node:22-alpine
```

Image digest pinning and a controlled private image registry can be considered in a future hardening phase.

## 21.7 Network restrictions

The current default-deny NetworkPolicy blocks ingress and egress.

No additional DNS or external network allowance was verified as part of this implementation.

## 21.8 Production deployment

The implementation was tested in a local Kind environment.

Production-grade multi-user deployment, distributed persistence, cluster-wide monitoring and automated credential rotation are outside the completed v1 scope.

---

# 22. Final Implementation Summary

The Kubernetes Sandbox Platform has been integrated into the existing TDD Challenge desktop application.

The completed implementation includes:

- Dedicated Sandbox Controller workspace.
- Dedicated Kind cluster.
- Restricted Kubernetes ServiceAccount access.
- Controller authentication.
- Python and Node.js execution.
- Kubernetes Job lifecycle management.
- gVisor runtime integration.
- Restricted container security context.
- ResourceQuota and LimitRange.
- Default-deny NetworkPolicy.
- Execution status tracking.
- Exit-code collection.
- Persistent logs.
- Execution history.
- Execution cancellation.
- Background reconciliation.
- Automatic resource cleanup.
- Frontend Sandbox interface.
- Backend API integration.
- Automated unit and integration tests.

## Final verification

| Verification | Result |
|---|---|
| Python execution | Passed |
| Node.js execution | Passed |
| Runtime failure handling | Passed |
| Exit-code capture | Passed |
| Timeout handling | Passed |
| Cancellation | Passed |
| Logs persistence | Passed |
| Execution history | Passed |
| Kubernetes resource cleanup | Passed |
| Controller RBAC | Passed |
| gVisor Job configuration | Passed |
| Automated tests | 116/116 passed |
| Controller build | Passed |
| Backend build | Passed |
| Frontend build | Passed |
| GitHub push | Passed |
| Git working tree | Clean |

**Final status: Kubernetes Sandbox Platform v1 implementation completed, verified and committed to GitHub.**

Commit:

```text
3a4b74f
```

Repository:

```text
https://github.com/Dataxis-UditSingh/tdd_project
```

---

# 23. Useful Commands Reference

### Kubernetes

```bash
export SANDBOX_KUBECONFIG="$HOME/.kube/kind-sandbox.kubeconfig"

kubectl --kubeconfig "$SANDBOX_KUBECONFIG" \
  get nodes

kubectl --kubeconfig "$SANDBOX_KUBECONFIG" \
  get pods -n sandbox-runtime

kubectl --kubeconfig "$SANDBOX_KUBECONFIG" \
  get jobs -n sandbox-runtime

kubectl --kubeconfig "$SANDBOX_KUBECONFIG" \
  get resourcequota,limitrange -n sandbox-runtime

kubectl --kubeconfig "$SANDBOX_KUBECONFIG" \
  get networkpolicy -n sandbox-runtime

kubectl --kubeconfig "$SANDBOX_KUBECONFIG" \
  get runtimeclass
```

### Controller

```bash
npm run dev --workspace sandbox-controller

npm run build --workspace sandbox-controller

npm run test --workspace sandbox-controller
```

### Backend

```bash
npm run dev --workspace backend

npm run build --workspace backend

npm run test --workspace backend
```

### Frontend

```bash
npm run dev --workspace frontend

npm run build --workspace frontend

npm run test --workspace frontend
```

### Git

```bash
git status

git log -1 --oneline
```