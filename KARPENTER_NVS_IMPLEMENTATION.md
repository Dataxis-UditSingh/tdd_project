# Karpenter-Based Node Vertical Scaling (NVS) Implementation

**Project:** TDD React TypeScript Application  
**Repository:** `https://github.com/Dataxis-UditSingh/tdd_project`  
**Branch:** `main`  
**Implementation:** Karpenter + KWOK Provider  
**Kubernetes Environment:** Kind  
**Kubernetes Context:** `kind-tdd-cicd`  
**Architecture:** ARM64  
**Karpenter Version:** 0.35.0  
**Implementation Commit:** `34b64a8`

---

# Table of Contents

1. Introduction
2. NVS Architecture and Working Principle
3. Existing Environment and Prerequisites
4. Initial Karpenter and KWOK Setup
5. Custom Instance Type Catalog
6. Custom Karpenter Source Code Modifications
7. Building the Custom Controller Image
8. Controller Configuration
9. KWOKNodeClass Configuration
10. NodePool Configuration
11. NVS Workload Configuration
12. NVS Functional Testing
13. Node Capacity and Allocatable Validation
14. NodeClaim Lifecycle Validation
15. Consolidation Testing
16. GitOps Integration Using FluxCD
17. Helm Chart Integration
18. Flux Dependency Management
19. Source Patch Management
20. Validation and Deployment Workflow
21. Git Commit and GitHub Push
22. Final Implementation Status
23. Limitations and Future Improvements
24. Troubleshooting
25. Conclusion

---

# 1. Introduction

## 1.1 What is Node Vertical Scaling?

Node Vertical Scaling (NVS) refers to increasing or decreasing the compute resources available to workloads by changing the capacity of the underlying Kubernetes nodes.

The primary resources involved are:

- CPU
- Memory
- Ephemeral Storage
- Pod Capacity

For example:

| Node Profile | CPU | Memory |
|---|---:|---:|
| Small | 4 CPU | 16 Gi |
| Large | 8 CPU | 32 Gi |

A workload with higher resource requirements needs a node with sufficient available capacity.

In a conventional cloud environment, changing node capacity may require provisioning a replacement node with a different machine size.

In this implementation, Karpenter is used with the KWOK provider to simulate this behavior in a local Kubernetes environment.

## 1.2 Project Objective

The objective was to implement and validate a Karpenter-based NVS simulation that can:

1. Maintain multiple node capacity profiles.
2. Select an appropriate simulated node profile based on workload resource requirements.
3. Provision simulated Kubernetes nodes.
4. Report correct node Capacity and Allocatable values.
5. Apply capacity-type and availability-zone labels.
6. Manage NodeClaims.
7. Consolidate unused simulated nodes.
8. Maintain configuration through Helm and FluxCD GitOps.

## 1.3 Why Karpenter and KWOK?

**Karpenter**

Karpenter is a Kubernetes node provisioning and lifecycle management system. It evaluates pending workloads and provisions suitable nodes according to configured NodePools and available instance types.

**KWOK**

KWOK (Kubernetes WithOut Kubelet) provides simulated Kubernetes nodes and pods without requiring actual worker-node virtual machines.

Using KWOK allows node provisioning and lifecycle behavior to be tested without changing the physical resources allocated to the Kind cluster.

---

# 2. NVS Architecture and Working Principle

## 2.1 Architecture Overview

The implementation uses the following components:

```text
                    Kubernetes Cluster
                     (Kind: tdd-cicd)
                            |
                            |
                     Pending Workload
                            |
                            v
                    Kubernetes Scheduler
                            |
                            v
                    Karpenter Controller
                            |
                            v
                    KWOK Cloud Provider
                            |
                            v
                  Instance Type Catalog
                            |
              +-------------+-------------+
              |                           |
              v                           v
        Small Instance               Large Instance
        4 CPU / 16Gi                  8 CPU / 32Gi
              |                           |
              +-------------+-------------+
                            |
                            v
                    NodeClaim Creation
                            |
                            v
                    Simulated KWOK Node
                            |
                            v
                    Workload Scheduling
                            |
                            v
                    Node Lifecycle Management
                            |
                            v
                    Empty Node Consolidation
```

## 2.2 Component Responsibilities

| Component | Responsibility |
|---|---|
| Karpenter Controller | Evaluates pending workloads and provisions nodes |
| KWOK Provider | Creates and manages simulated nodes |
| Instance Catalog | Defines available node capacity profiles |
| KWOKNodeClass | Defines KWOK node registration configuration |
| NodePool | Defines provisioning requirements and disruption behavior |
| NodeClaim | Represents a requested node |
| Kubernetes Scheduler | Schedules workloads onto available nodes |
| FluxCD | Maintains GitOps configuration |
| Helm | Installs the Karpenter KWOK chart |

## 2.3 NVS Workflow

The workflow is:

1. A workload is submitted to Kubernetes.
2. Kubernetes identifies that the workload cannot be scheduled on existing nodes.
3. Karpenter evaluates the workload's resource requirements.
4. Karpenter evaluates compatible instance profiles.
5. The KWOK provider returns available simulated instance types.
6. Karpenter creates a NodeClaim.
7. A simulated node is registered.
8. The node reports its configured capacity and allocatable resources.
9. Kubernetes schedules the workload.
10. When a node becomes empty, Karpenter can consolidate it according to the NodePool disruption configuration.

**Important:** This implementation provisions simulated nodes with different capacity profiles. It does not modify the CPU or memory allocation of a running physical Kind or OCI worker node.

---

# 3. Existing Environment and Prerequisites

## 3.1 Project Environment

The implementation was performed in the following environment:

| Component | Configuration |
|---|---|
| Operating System | macOS |
| Processor Architecture | ARM64 |
| Kubernetes Distribution | Kind |
| Cluster Name | tdd-cicd |
| Kubernetes Context | kind-tdd-cicd |
| Kubernetes Version | 1.36.1 |
| Container Runtime | Docker |
| Package Manager | Helm |
| GitOps Tool | FluxCD |
| Controller Build Tool | ko |
| Node Simulation | KWOK |

## 3.2 Verify Kubernetes Context

```bash
kubectl config current-context
```

Expected:

```text
kind-tdd-cicd
```

Verify nodes:

```bash
kubectl get nodes
```

Verify the Kind cluster:

```bash
kind get clusters
```

Expected cluster:

```text
tdd-cicd
```

## 3.3 Verify Karpenter Namespace

```bash
kubectl get namespace karpenter
```

## 3.4 Verify Karpenter Deployment

```bash
kubectl get deployment -n karpenter
```

```bash
kubectl get pods -n karpenter -o wide
```

---

# 4. Initial Karpenter and KWOK Setup

Karpenter was installed using the KWOK provider chart from the Karpenter source checkout.

The source repository was maintained at:

```text
/tmp/karpenter-nvs-source
```

The chart location was:

```text
/tmp/karpenter-nvs-source/kwok/charts
```

The chart metadata identified:

```yaml
apiVersion: v2
name: karpenter
version: 0.35.0
appVersion: 0.35.0
```

The existing Helm release was:

```text
Release Name: karpenter
Namespace: karpenter
Chart Version: 0.35.0
```

Verify the release:

```bash
helm list -n karpenter
```

Inspect release information:

```bash
helm get values karpenter -n karpenter -a
```

```bash
helm history karpenter -n karpenter
```

Inspect the controller:

```bash
kubectl get deployment karpenter -n karpenter
```

```bash
kubectl describe deployment karpenter -n karpenter
```

---

# 5. Custom Instance Type Catalog

## 5.1 Purpose

The default KWOK provider configuration did not contain the custom capacity profiles required for the NVS simulation.

A custom instance type catalog was created to define the available simulated node configurations.

File:

```text
devops/karpenter/instance-types.json
```

## 5.2 Instance Profiles

Two instance profiles were configured.

### Small Profile

```json
{
  "name": "s-4x-arm64-linux",
  "offerings": [
    {
      "capacityType": "on-demand",
      "zone": "test-zone-a",
      "price": 1.0
    },
    {
      "capacityType": "on-demand",
      "zone": "test-zone-b",
      "price": 1.0
    }
  ],
  "architecture": "arm64",
  "operatingSystems": ["linux"],
  "resources": {
    "cpu": "4",
    "memory": "16Gi",
    "ephemeral-storage": "20Gi",
    "pods": "64"
  }
}
```

### Large Profile

```json
{
  "name": "s-8x-arm64-linux",
  "offerings": [
    {
      "capacityType": "on-demand",
      "zone": "test-zone-a",
      "price": 2.0
    },
    {
      "capacityType": "on-demand",
      "zone": "test-zone-b",
      "price": 2.0
    }
  ],
  "architecture": "arm64",
  "operatingSystems": ["linux"],
  "resources": {
    "cpu": "8",
    "memory": "32Gi",
    "ephemeral-storage": "100Gi",
    "pods": "64"
  }
}
```

## 5.3 Combined Instance Catalog

The complete JSON file contains both profiles in a single array.

The catalog defines:

- Instance name
- Capacity type
- Availability zone
- Price
- Architecture
- Operating system
- CPU capacity
- Memory capacity
- Ephemeral storage
- Maximum pod count

The catalog is consumed by the custom Karpenter controller through a mounted ConfigMap.

---

# 6. Custom Karpenter Source Code Modifications

## 6.1 Why Source Code Modifications Were Required

During NVS testing, two issues were identified in the KWOK provider implementation:

1. Node Capacity and Allocatable values were not correctly reflecting the selected instance profile.
2. Offering capacity-type and availability-zone information was not being correctly converted into scheduling requirements.

Both issues were addressed through source-level changes.

Source checkout:

```text
/tmp/karpenter-nvs-source
```

Base source commit:

```text
8987374bebec3ebe5812b4f7e7c5081f244eeb4d
```

Two files were modified.

## 6.2 Capacity Reporting Fix

File:

```text
kwok/cloudprovider/cloudprovider.go
```

### Previous Behavior

The previous implementation used the NodeClaim resource requests directly for Capacity.

This did not correctly represent the selected instance profile.

### Updated Behavior

```go
Capacity:    lo.Assign(nodeClaim.Spec.Resources.Requests, instanceType.Capacity),
Allocatable: lo.Assign(nodeClaim.Spec.Resources.Requests, instanceType.Allocatable()),
```

### Explanation

The updated implementation uses the selected instance type's capacity and allocatable resources.

This ensures that the simulated node reports the correct capacity profile.

For example:

| Instance Profile | Capacity |
|---|---|
| s-4x-arm64-linux | 4 CPU / 16Gi |
| s-8x-arm64-linux | 8 CPU / 32Gi |

This change was necessary to ensure that the Kubernetes Node object reflects the selected instance profile instead of merely reflecting the NodeClaim resource requests.

## 6.3 Offering Labels Fix

File:

```text
kwok/cloudprovider/helpers.go
```

### Problem

The instance catalog contained:

```json
{
  "capacityType": "on-demand",
  "zone": "test-zone-a",
  "price": 1.0
}
```

However, these offering fields were not correctly translated into the Kubernetes node selector requirements used by Karpenter.

### Updated KWOKOffering Structure

```go
type KWOKOffering struct {
    cloudprovider.Offering
    CapacityType string `json:"capacityType"`
    Zone         string `json:"zone"`
    Requirements []corev1.NodeSelectorRequirement
}
```

### Updated setDefaultOptions Logic

```go
for i := range opts.Offerings {
    offering := &opts.Offerings[i]

    offering.Requirements = append(
        offering.Requirements,
        corev1.NodeSelectorRequirement{
            Key:      v1.CapacityTypeLabelKey,
            Operator: corev1.NodeSelectorOpIn,
            Values:   []string{offering.CapacityType},
        },
        corev1.NodeSelectorRequirement{
            Key:      corev1.LabelTopologyZone,
            Operator: corev1.NodeSelectorOpIn,
            Values:   []string{offering.Zone},
        },
    )

    offering.Available = true
}
```

### Explanation

The updated logic:

1. Reads capacity-type information from the catalog.
2. Reads availability-zone information.
3. Creates corresponding Kubernetes node selector requirements.
4. Marks the offering as available.

This allows Karpenter to use the catalog's offering metadata during provisioning.

## 6.4 Source Validation

After modifying the source:

```bash
cd /tmp/karpenter-nvs-source
```

Format Go files:

```bash
gofmt -w \
  kwok/cloudprovider/cloudprovider.go \
  kwok/cloudprovider/helpers.go
```

Check patch formatting:

```bash
git diff --check
```

Run KWOK provider tests:

```bash
go test ./kwok/...
```

Both source modifications passed the relevant validation.

---

# 7. Building the Custom Controller Image

## 7.1 Why a Custom Image Was Required

The existing controller image did not contain the NVS-specific source fixes.

Therefore, a custom Karpenter KWOK controller image was built using `ko`.

The image was built for ARM64 and loaded into the existing Kind cluster.

## 7.2 Build Configuration

Source directory:

```text
/tmp/karpenter-nvs-source
```

Build command:

```bash
cd /tmp/karpenter-nvs-source

GOOS=linux GOARCH=arm64 \
KO_DOCKER_REPO=kind.local \
KIND_CLUSTER_NAME=tdd-cicd \
ko build \
  --tags=nvs-capacity-label-fix \
  sigs.k8s.io/karpenter/kwok
```

The build completed successfully.

The custom image was tagged:

```text
kind.local/kwok-418fdffba63cc91b994a09d2373a7ccc:nvs-capacity-label-fix
```

## 7.3 Update Karpenter Deployment

The existing deployment was updated to use the custom controller image.

```bash
kubectl set image deployment/karpenter \
  controller=kind.local/kwok-418fdffba63cc91b994a09d2373a7ccc:nvs-capacity-label-fix \
  -n karpenter
```

Wait for rollout:

```bash
kubectl rollout status deployment/karpenter -n karpenter
```

Verify the image:

```bash
kubectl get deployment karpenter \
  -n karpenter \
  -o jsonpath='{.spec.template.spec.containers[0].image}{"\n"}'
```

Verify controller logs:

```bash
kubectl logs deployment/karpenter -n karpenter
```

The controller logs showed the custom build's dirty source revision:

```text
8987374-dirty
```

This confirmed that the running controller was built from the modified source checkout.

---

# 8. Controller Configuration

## 8.1 Instance Catalog Environment Variable

The controller was configured to read the custom instance catalog through:

```yaml
- name: INSTANCE_TYPES_FILE_PATH
  value: /etc/karpenter/instance-types.json
```

## 8.2 ConfigMap

The ConfigMap name:

```text
karpenter-instance-types
```

Namespace:

```text
karpenter
```

Create the ConfigMap from the instance catalog:

```bash
kubectl create configmap karpenter-instance-types \
  --from-file=instance-types.json=devops/karpenter/instance-types.json \
  -n karpenter \
  --dry-run=client -o yaml | kubectl apply -f -
```

Verify:

```bash
kubectl get configmap karpenter-instance-types -n karpenter
```

Inspect:

```bash
kubectl describe configmap karpenter-instance-types -n karpenter
```

## 8.3 Deployment Volume Configuration

The ConfigMap was mounted into the controller.

Volume mount:

```yaml
extraVolumeMounts:
  - name: instance-types
    mountPath: /etc/karpenter
    readOnly: true
```

Volume:

```yaml
extraVolumes:
  - name: instance-types
    configMap:
      name: karpenter-instance-types
      items:
        - key: instance-types.json
          path: instance-types.json
```

This allows the controller to access:

```text
/etc/karpenter/instance-types.json
```

The custom controller configuration also uses the following resource settings:

```yaml
resources:
  requests:
    cpu: 250m
    memory: 256Mi
  limits:
    cpu: 500m
    memory: 512Mi
```

---

# 9. KWOKNodeClass Configuration

## 9.1 Purpose

KWOKNodeClass defines the configuration used by the KWOK provider when registering simulated nodes.

The configured NodeClass is:

```text
karpenter-demo
```

## 9.2 Manifest

File:

```text
devops/karpenter/kwoknodeclass.yaml
```

Configuration:

```yaml
apiVersion: karpenter.kwok.sh/v1alpha1
kind: KWOKNodeClass
metadata:
  name: karpenter-demo
spec:
  nodeRegistrationDelay: 10s
```

## 9.3 Explanation

| Field | Purpose |
|---|---|
| apiVersion | KWOKNodeClass API version |
| kind | KWOKNodeClass resource |
| metadata.name | NodeClass name |
| nodeRegistrationDelay | Simulated node registration delay |

The configured registration delay is:

```text
10 seconds
```

Verify:

```bash
kubectl get kwoknodeclass
```

Inspect:

```bash
kubectl describe kwoknodeclass karpenter-demo -n karpenter
```

---

# 10. NodePool Configuration

## 10.1 Purpose

The NodePool defines the requirements and disruption behavior used by Karpenter when provisioning simulated nodes.

NodePool name:

```text
karpenter-nvs
```

## 10.2 Manifest

File:

```text
devops/karpenter/nvs-nodepool.yaml
```

Configuration:

```yaml
apiVersion: karpenter.sh/v1
kind: NodePool
metadata:
  name: karpenter-nvs
spec:
  template:
    metadata:
      labels:
        karpenter-nvs: "true"
    spec:
      expireAfter: 720h
      nodeClassRef:
        group: karpenter.kwok.sh
        kind: KWOKNodeClass
        name: karpenter-demo
      requirements:
        - key: kubernetes.io/arch
          operator: In
          values: ["arm64"]
        - key: kubernetes.io/os
          operator: In
          values: ["linux"]
      taints:
        - key: karpenter-nvs
          value: "true"
          effect: NoSchedule
  disruption:
    budgets:
      - nodes: 10%
    consolidationPolicy: WhenEmptyOrUnderutilized
    consolidateAfter: 30s
```

## 10.3 Configuration Explanation

### Node Labels

```yaml
labels:
  karpenter-nvs: "true"
```

This label identifies nodes provisioned by the NVS NodePool.

### NodeClass Reference

```yaml
nodeClassRef:
  group: karpenter.kwok.sh
  kind: KWOKNodeClass
  name: karpenter-demo
```

This connects the NodePool with the configured KWOKNodeClass.

### Architecture Requirement

```yaml
- key: kubernetes.io/arch
  operator: In
  values: ["arm64"]
```

Only ARM64 simulated nodes are permitted.

### Operating System Requirement

```yaml
- key: kubernetes.io/os
  operator: In
  values: ["linux"]
```

Only Linux nodes are permitted.

### Taint Configuration

```yaml
taints:
  - key: karpenter-nvs
    value: "true"
    effect: NoSchedule
```

This prevents workloads from scheduling onto NVS nodes unless they have the matching toleration.

### Expiration

```yaml
expireAfter: 720h
```

The configured node expiration period is 720 hours.

### Consolidation

```yaml
consolidationPolicy: WhenEmptyOrUnderutilized
consolidateAfter: 30s
```

Karpenter is allowed to consolidate empty or underutilized nodes after the configured delay.

The disruption budget is:

```yaml
budgets:
  - nodes: 10%
```

---

# 11. NVS Workload Configuration

## 11.1 Purpose

A test workload was created to validate whether Karpenter could provision a simulated node with sufficient resources.

File:

```text
devops/karpenter/nvs-test-pod.yaml
```

The test workload uses:

- BusyBox container
- Sleep command
- CPU request of 5
- Memory request of 2Gi
- NVS NodePool selector
- Matching taint toleration

## 11.2 Example Manifest

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: nvs-test-pod
spec:
  containers:
    - name: workload
      image: busybox
      command: ["sh", "-c", "sleep 3600"]
      resources:
        requests:
          cpu: "5"
          memory: "2Gi"
  nodeSelector:
    karpenter-nvs: "true"
  tolerations:
    - key: karpenter-nvs
      operator: Equal
      value: "true"
      effect: NoSchedule
```

## 11.3 Apply the Test Workload

```bash
kubectl apply -f devops/karpenter/nvs-test-pod.yaml
```

Check status:

```bash
kubectl get pods -o wide
```

Inspect events:

```bash
kubectl describe pod nvs-test-pod
```

---

# 12. NVS Functional Testing

## 12.1 Objective

The main objective of testing was to verify that:

1. Karpenter recognizes the custom instance catalog.
2. A workload with higher resource requirements causes provisioning of a suitable node.
3. The correct node profile is selected.
4. The resulting node reports the correct capacity.
5. NodeClaims are created and managed correctly.

## 12.2 Test Workloads

The following test workloads were used during implementation:

| Pod | CPU Request | Memory Request |
|---|---:|---:|
| nvs-test-pod | 5 CPU | 2Gi |
| nvs-test-pod-2 | 3 CPU | 1Gi |
| nvs-test-pod-3 | 5 CPU | 2Gi |
| nvs-test-pod-4 | 5 CPU | 2Gi |

The workloads were scheduled onto simulated NVS nodes.

## 12.3 Verify Pods

```bash
kubectl get pods -o wide
```

Expected status for successfully scheduled workloads:

```text
Running
```

## 12.4 Verify Nodes

```bash
kubectl get nodes -o wide
```

Filter NVS nodes:

```bash
kubectl get nodes -l karpenter-nvs=true
```

## 12.5 Verify NodeClaims

```bash
kubectl get nodeclaims
```

Inspect a specific NodeClaim:

```bash
kubectl describe nodeclaim <nodeclaim-name>
```

The test confirmed that Karpenter could create simulated nodes from the configured instance profiles.

---

# 13. Node Capacity and Allocatable Validation

## 13.1 Initial Problem

The original KWOK provider implementation did not correctly report the capacity of the selected instance profile.

The source-level capacity correction was introduced to address this issue.

## 13.2 Validation Results

### 4 CPU Instance

```text
Instance: s-4x-arm64-linux

Capacity:
  CPU: 4
  Memory: 16Gi

Allocatable:
  CPU: 3900m
  Memory: 16374Mi
```

### 8 CPU Instance

```text
Instance: s-8x-arm64-linux

Capacity:
  CPU: 8
  Memory: 32Gi

Allocatable:
  CPU: 7900m
  Memory: 32758Mi
```

The difference between Capacity and Allocatable represents resources reserved by Kubernetes and node components.

## 13.3 Verify Capacity

```bash
kubectl describe node <node-name>
```

Alternatively:

```bash
kubectl get node <node-name> \
  -o jsonpath='{.status.capacity}'
```

Check allocatable resources:

```bash
kubectl get node <node-name> \
  -o jsonpath='{.status.allocatable}'
```

The validation confirmed that the node capacity reflected the configured instance profile.

---

# 14. NodeClaim Lifecycle Validation

## 14.1 Objective

The purpose was to validate the lifecycle of simulated nodes created by Karpenter.

The lifecycle included:

1. Workload submission.
2. Provisioning decision.
3. NodeClaim creation.
4. Node registration.
5. Workload scheduling.
6. NodeClaim deletion after consolidation.

## 14.2 Verify NodeClaims

```bash
kubectl get nodeclaims
```

Inspect NodeClaim details:

```bash
kubectl describe nodeclaim <nodeclaim-name>
```

## 14.3 Validate Capacity-Type Label

The custom offering logic was updated to support capacity-type requirements.

Expected node label:

```text
karpenter.sh/capacity-type=on-demand
```

Verify:

```bash
kubectl get nodes \
  -L karpenter.sh/capacity-type
```

## 14.4 Validate Availability-Zone Label

Expected zone:

```text
test-zone-a
```

Verify:

```bash
kubectl get nodes \
  -L topology.kubernetes.io/zone
```

A newly provisioned node was successfully validated with:

```text
capacity-type: on-demand
zone: test-zone-a
```

Older nodes created before the offering fix did not have these labels. New nodes created after the fix were correctly labeled.

---

# 15. Consolidation Testing

## 15.1 Objective

The objective was to verify that Karpenter could remove an unused simulated node after the configured consolidation delay.

The NodePool configuration was:

```yaml
disruption:
  consolidationPolicy: WhenEmptyOrUnderutilized
  consolidateAfter: 30s
```

## 15.2 Test Procedure

The test used:

```text
nvs-test-pod-4
```

The pod was scheduled onto a newly provisioned simulated node:

```text
karpenter-nvs-tz5q8
```

After validating the workload, only the test pod was deleted.

```bash
kubectl delete pod nvs-test-pod-4
```

Check the NodeClaim:

```bash
kubectl get nodeclaims
```

Check the node:

```bash
kubectl get nodes
```

## 15.3 Consolidation Events

The following events were observed:

```text
DisruptionTerminating:
Disrupting Node: Empty

RemovingNode
```

Karpenter logs also showed:

```text
disrupting node(s)
command: Empty
decision: delete
disrupted-node-count: 1
replacement-node-count: 0
tainted node
deleted node
deleted nodeclaim
```

The NodeClaim associated with the test node was subsequently reported as:

```text
NotFound
```

This confirmed successful empty-node consolidation.

## 15.4 Important Observation

The other existing NVS workloads remained running on their previous simulated nodes.

Only the unused test node was removed.

This verified that the consolidation operation did not require deleting the remaining active workloads.

---

# 16. GitOps Integration Using FluxCD

## 16.1 Objective

After validating the NVS functionality manually, the implementation was prepared for GitOps management.

The objective was to maintain:

- Karpenter chart configuration
- Custom controller image configuration
- Instance type catalog
- KWOKNodeClass
- NodePool
- Custom source patch
- Flux dependency ordering

All these resources were committed to the project repository.

## 16.2 Git Repository

```text
https://github.com/Dataxis-UditSingh/tdd_project.git
```

Branch:

```text
main
```

Existing Flux GitRepository:

```yaml
apiVersion: source.toolkit.fluxcd.io/v1
kind: GitRepository
metadata:
  name: tdd-project
  namespace: flux-system
spec:
  interval: 1m
  url: https://github.com/Dataxis-UditSingh/tdd_project.git
  ref:
    branch: main
  secretRef:
    name: flux-system
```

Verify:

```bash
kubectl get gitrepository tdd-project -n flux-system
```

## 16.3 Infrastructure Kustomization

The Karpenter directory was added to:

```text
devops/flux/infrastructure/kustomization.yaml
```

Resource entry:

```yaml
resources:
  - envoy-gateway
  - images
  - secrets-store-csi
  - falco-operator
  - cert-manager
  - external-secrets
  - velero
  - otel-collector
  - data-prepper
  - opensearch
  - opensearch-dashboards
  - opensearch-v3
  - karpenter
```

This makes Karpenter part of the infrastructure GitOps configuration.

**Note:** The parent infrastructure Kustomization remained suspended during the preparation and validation phase.

---

# 17. Helm Chart Integration

## 17.1 Vendoring the KWOK Chart

The KWOK Helm chart was copied from the source repository into the project repository.

Source:

```text
/tmp/karpenter-nvs-source/kwok/charts
```

Destination:

```text
devops/flux/infrastructure/karpenter/chart
```

Copy command:

```bash
mkdir -p devops/flux/infrastructure/karpenter

cp -R /tmp/karpenter-nvs-source/kwok/charts \
  devops/flux/infrastructure/karpenter/chart
```

## 17.2 Broken CRD Symlink Resolution

The copied chart initially contained a broken relative symlink:

```text
chart/crds/karpenter.kwok.sh_kwoknodeclasses.yaml
```

Its target was:

```text
../../apis/crds/karpenter.kwok.sh_kwoknodeclasses.yaml
```

Because the required `apis` directory was not included in the vendored chart directory, Helm could not load the chart.

The CRD file was copied directly into the chart:

```bash
rm devops/flux/infrastructure/karpenter/chart/crds/karpenter.kwok.sh_kwoknodeclasses.yaml

cp /tmp/karpenter-nvs-source/kwok/apis/crds/karpenter.kwok.sh_kwoknodeclasses.yaml \
  devops/flux/infrastructure/karpenter/chart/crds/
```

After this change, the chart no longer depended on the broken symlink.

## 17.3 Helm Chart Validation

```bash
helm lint devops/flux/infrastructure/karpenter/chart
```

Result:

```text
1 chart(s) linted, 0 chart(s) failed
```

Render the chart:

```bash
helm template karpenter \
  devops/flux/infrastructure/karpenter/chart \
  --namespace karpenter \
  > /tmp/karpenter-rendered.yaml
```

Check the KWOKNodeClass CRD:

```bash
grep -n "kind: KWOKNodeClass" /tmp/karpenter-rendered.yaml
```

Both Helm lint and template rendering completed successfully.

## 17.4 HelmRelease Configuration

Final location:

```text
devops/flux/infrastructure/karpenter/install/helmrelease.yaml
```

Configuration:

```yaml
apiVersion: helm.toolkit.fluxcd.io/v2
kind: HelmRelease
metadata:
  name: karpenter
  namespace: flux-system
spec:
  interval: 10m
  releaseName: karpenter
  targetNamespace: karpenter
  install:
    createNamespace: true
  chart:
    spec:
      chart: ./devops/flux/infrastructure/karpenter/chart
      reconcileStrategy: Revision
      sourceRef:
        kind: GitRepository
        name: tdd-project
        namespace: flux-system
      interval: 1m
  values:
    controller:
      image:
        repository: kind.local/kwok-418fdffba63cc91b994a09d2373a7ccc
        tag: nvs-capacity-label-fix
      env:
        - name: INSTANCE_TYPES_FILE_PATH
          value: /etc/karpenter/instance-types.json
      extraVolumeMounts:
        - name: instance-types
          mountPath: /etc/karpenter
          readOnly: true
      resources:
        requests:
          cpu: 250m
          memory: 256Mi
        limits:
          cpu: 500m
          memory: 512Mi
    extraVolumes:
      - name: instance-types
        configMap:
          name: karpenter-instance-types
          items:
            - key: instance-types.json
              path: instance-types.json
```

## 17.5 Important HelmRelease Settings

| Setting | Purpose |
|---|---|
| releaseName | Helm release name |
| targetNamespace | Karpenter installation namespace |
| createNamespace | Allows Helm to create the target namespace |
| chart | Local chart path in the Git source |
| sourceRef | Flux GitRepository reference |
| reconcileStrategy | Reconcile chart changes based on Git revision |
| controller.image | Custom controller image |
| controller.env | Instance catalog file location |
| extraVolumeMounts | Mount catalog inside controller |
| extraVolumes | ConfigMap volume definition |

The custom controller image is configured as:

```text
kind.local/kwok-418fdffba63cc91b994a09d2373a7ccc:nvs-capacity-label-fix
```

---

# 18. Flux Dependency Management

## 18.1 Why Separate Flux Kustomizations Were Required

The Helm chart installs Karpenter CRDs.

The NodePool and KWOKNodeClass resources depend on those CRDs.

Applying all resources without controlling readiness could cause dependency and reconciliation problems.

Therefore, the implementation was separated into two Flux Kustomizations.

## 18.2 Final GitOps Structure

```text
devops/
|
+-- karpenter/
|   |
|   +-- README.md
|   +-- instance-types.json
|   +-- kwoknodeclass.yaml
|   +-- nvs-nodepool.yaml
|   +-- nvs-test-pod.yaml
|   +-- kustomization.yaml
|   |
|   +-- patches/
|       |
|       +-- 0001-nvs-capacity-and-offering-labels.patch
|
+-- flux/
    |
    +-- infrastructure/
        |
        +-- kustomization.yaml
        |
        +-- karpenter/
            |
            +-- kustomization.yaml
            +-- install-kustomization.yaml
            +-- nvs-kustomization.yaml
            +-- instance-types.json
            +-- chart/
            |   |
            |   +-- Chart.yaml
            |   +-- values.yaml
            |   +-- crds/
            |   +-- templates/
            |
            +-- install/
            |   |
            |   +-- helmrelease.yaml
            |   +-- instance-types.json
            |   +-- kustomization.yaml
            |
            +-- nvs/
                |
                +-- kwoknodeclass.yaml
                +-- nvs-nodepool.yaml
                +-- kustomization.yaml
```

## 18.3 Karpenter Parent Kustomization

File:

```text
devops/flux/infrastructure/karpenter/kustomization.yaml
```

```yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

resources:
  - install-kustomization.yaml
  - nvs-kustomization.yaml
```

## 18.4 Install Kustomization

File:

```text
devops/flux/infrastructure/karpenter/install-kustomization.yaml
```

```yaml
apiVersion: kustomize.toolkit.fluxcd.io/v1
kind: Kustomization
metadata:
  name: karpenter-install
  namespace: flux-system
spec:
  interval: 1m
  path: ./devops/flux/infrastructure/karpenter/install
  prune: true
  wait: true
  sourceRef:
    kind: GitRepository
    name: tdd-project
```

This Kustomization manages the HelmRelease and instance catalog ConfigMap.

## 18.5 NVS Kustomization

File:

```text
devops/flux/infrastructure/karpenter/nvs-kustomization.yaml
```

```yaml
apiVersion: kustomize.toolkit.fluxcd.io/v1
kind: Kustomization
metadata:
  name: karpenter-nvs
  namespace: flux-system
spec:
  interval: 1m
  path: ./devops/flux/infrastructure/karpenter/nvs
  prune: true
  wait: true
  dependsOn:
    - name: karpenter-install
  sourceRef:
    kind: GitRepository
    name: tdd-project
```

The dependency is:

```yaml
dependsOn:
  - name: karpenter-install
```

This makes the NVS Kustomization wait for the install Kustomization to become Ready.

## 18.6 Install Directory Kustomization

File:

```text
devops/flux/infrastructure/karpenter/install/kustomization.yaml
```

```yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

resources:
  - helmrelease.yaml

configMapGenerator:
  - name: karpenter-instance-types
    namespace: karpenter
    files:
      - instance-types.json

generatorOptions:
  disableNameSuffixHash: true
```

The ConfigMap name remains stable:

```text
karpenter-instance-types
```

## 18.7 NVS Directory Kustomization

File:

```text
devops/flux/infrastructure/karpenter/nvs/kustomization.yaml
```

```yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

resources:
  - kwoknodeclass.yaml
  - nvs-nodepool.yaml
```

---

# 19. Source Patch Management

## 19.1 Why Source Patch Management Is Important

The custom controller contains two source-level modifications.

Without preserving those modifications, rebuilding the controller from the original Karpenter source would remove the NVS fixes.

The patch was saved in:

```text
devops/karpenter/patches/0001-nvs-capacity-and-offering-labels.patch
```

The patch was generated using:

```bash
git -C /tmp/karpenter-nvs-source diff --binary \
  > devops/karpenter/patches/0001-nvs-capacity-and-offering-labels.patch
```

## 19.2 Verify the Source Commit

```bash
git -C /tmp/karpenter-nvs-source rev-parse HEAD
```

Expected:

```text
8987374bebec3ebe5812b4f7e7c5081f244eeb4d
```

## 19.3 Verify Patch on a Clean Checkout

A clean Git worktree was created:

```bash
git -C /tmp/karpenter-nvs-source worktree add \
  --detach /tmp/karpenter-nvs-patch-test \
  8987374bebec3ebe5812b4f7e7c5081f244eeb4d
```

Apply the patch:

```bash
git -C /tmp/karpenter-nvs-patch-test apply \
  "$PWD/devops/karpenter/patches/0001-nvs-capacity-and-offering-labels.patch"
```

Verify:

```bash
git -C /tmp/karpenter-nvs-patch-test diff --stat
```

Expected:

```text
kwok/cloudprovider/cloudprovider.go |  2 +-
kwok/cloudprovider/helpers.go       | 19 ++++++++++++++++++-
2 files changed, 19 insertions(+), 2 deletions(-)
```

The patch successfully applied to a clean checkout of the original source commit.

This verified that the patch was reproducible.

---

# 20. Validation and Deployment Workflow

## 20.1 Kustomize Validation

Validate the parent infrastructure:

```bash
kubectl kustomize devops/flux/infrastructure \
  > /tmp/infrastructure-final.yaml
```

Validate Karpenter bootstrap resources:

```bash
kubectl kustomize devops/flux/infrastructure/karpenter \
  > /tmp/karpenter-bootstrap.yaml
```

Validate install resources:

```bash
kubectl kustomize devops/flux/infrastructure/karpenter/install \
  > /tmp/karpenter-install.yaml
```

Validate NVS resources:

```bash
kubectl kustomize devops/flux/infrastructure/karpenter/nvs \
  > /tmp/karpenter-nvs.yaml
```

## 20.2 Verify Rendered Resources

Bootstrap:

```bash
grep -n -E "kind: (Kustomization|HelmRelease|ConfigMap)" \
  /tmp/karpenter-bootstrap.yaml
```

Install:

```bash
grep -n -E "kind: (HelmRelease|ConfigMap)" \
  /tmp/karpenter-install.yaml
```

NVS:

```bash
grep -n -E "kind: (KWOKNodeClass|NodePool)" \
  /tmp/karpenter-nvs.yaml
```

## 20.3 Helm Validation

```bash
helm lint devops/flux/infrastructure/karpenter/chart
```

Render:

```bash
helm template karpenter \
  devops/flux/infrastructure/karpenter/chart \
  --namespace karpenter \
  > /tmp/karpenter-chart-check.yaml
```

## 20.4 Kubernetes Server-Side Dry Run

Bootstrap:

```bash
kubectl apply --dry-run=server \
  -f /tmp/karpenter-bootstrap.yaml
```

Install:

```bash
kubectl apply --dry-run=server \
  -f /tmp/karpenter-install.yaml
```

NVS:

```bash
kubectl apply --dry-run=server \
  -f /tmp/karpenter-nvs.yaml
```

## 20.5 Validation Results

The following server-side dry-run results were observed:

Bootstrap:

```text
kustomization.kustomize.toolkit.fluxcd.io/karpenter-install created (server dry run)

kustomization.kustomize.toolkit.fluxcd.io/karpenter-nvs created (server dry run)
```

Install:

```text
configmap/karpenter-instance-types unchanged (server dry run)

helmrelease.helm.toolkit.fluxcd.io/karpenter created (server dry run)
```

NVS:

```text
kwoknodeclass.karpenter.kwok.sh/karpenter-demo unchanged (server dry run)

nodepool.karpenter.sh/karpenter-nvs configured (server dry run)
```

These results confirmed that the manifests were accepted by the Kubernetes API.

**Important:** A server-side dry run validates the API objects. It does not perform a Helm installation or a Flux reconciliation.

---

# 21. Git Commit and GitHub Push

## 21.1 Files Added

The following implementation files were committed:

```text
devops/karpenter/
devops/flux/infrastructure/karpenter/
devops/flux/infrastructure/kustomization.yaml
```

The commit included:

- Vendored KWOK Helm chart
- Karpenter CRDs
- Helm templates
- HelmRelease
- Instance catalog
- KWOKNodeClass
- NodePool
- Flux dependency Kustomizations
- Source patch
- Implementation README
- NVS test workload

## 21.2 Git Validation

```bash
git diff --cached --check
```

## 21.3 Commit

Commit message:

```text
feat: add Karpenter KWOK node vertical scaling GitOps
```

## 21.4 Final Commit

```text
34b64a8
```

## 21.5 Push to GitHub

```bash
git push origin main
```

Push result:

```text
0640ebe..34b64a8  main -> main
```

## 21.6 Final Git Status

```bash
git status
```

Result:

```text
On branch main
Your branch is up to date with 'origin/main'.

nothing to commit, working tree clean
```

The implementation was successfully committed and pushed to the GitHub repository.

---

# 22. Final Implementation Status

## 22.1 Completed Work

| Implementation | Result |
|---|---|
| Karpenter KWOK provider setup | Completed |
| Custom instance catalog | Completed |
| 4 CPU / 16Gi profile | Validated |
| 8 CPU / 32Gi profile | Validated |
| Capacity reporting fix | Validated |
| Allocatable reporting fix | Validated |
| Capacity-type offering requirements | Validated |
| Availability-zone offering requirements | Validated |
| Custom controller image | Built and tested |
| Controller ConfigMap integration | Tested |
| KWOKNodeClass | Validated |
| NodePool | Validated |
| NodeClaim provisioning | Tested |
| Node lifecycle | Tested |
| Empty-node consolidation | Tested |
| Helm chart vendoring | Completed |
| Flux manifests | Committed |
| Flux dependency configuration | Prepared |
| Source patch preservation | Completed |
| GitHub push | Completed |

## 22.2 Current Git State

```text
Branch: main

Commit: 34b64a8

Repository:
https://github.com/Dataxis-UditSingh/tdd_project.git

Working Tree:
Clean
```

## 22.3 Current Flux State

The infrastructure Kustomization was intentionally kept suspended during GitOps preparation.

Verification:

```bash
kubectl get kustomization tdd-infrastructure \
  -n flux-system \
  -o jsonpath='{.spec.suspend}{"\n"}'
```

Observed result:

```text
true
```

Therefore:

- GitOps manifests have been committed.
- GitHub has received the changes.
- Local rendering and API dry-run validation passed.
- The new Flux Kustomizations have not yet been reconciled through the suspended infrastructure parent.
- The new HelmRelease has not yet been installed or verified through the new Flux workflow.

---

# 23. Limitations and Future Improvements

## 23.1 KWOK Is a Simulation

The current implementation uses KWOK to simulate Kubernetes nodes.

It does not provision actual cloud virtual machines.

It does not modify physical node CPU or memory.

It does not resize actual OCI worker nodes.

## 23.2 Local Controller Image

The current controller image uses:

```text
kind.local/kwok-418fdffba63cc91b994a09d2373a7ccc:nvs-capacity-label-fix
```

This image is available in the local Kind environment.

For deployment to another Kubernetes cluster, the image must be pushed to a registry accessible to that cluster.

The HelmRelease image repository must then be updated accordingly.

## 23.3 GitOps Activation Pending

The parent infrastructure Kustomization remains suspended.

Before activation, the following should be checked:

1. Flux has fetched the latest Git revision.
2. The Karpenter target namespace exists or is created before the ConfigMap is applied.
3. The custom controller image is available to the cluster.
4. The HelmRelease becomes Ready.
5. The Karpenter CRDs are installed.
6. The dependent NVS Kustomization becomes Ready.
7. The NodePool and KWOKNodeClass are reconciled successfully.

**Namespace consideration:** The current install Kustomization generates a ConfigMap in the `karpenter` namespace while the HelmRelease is configured to create that namespace. On a fresh cluster, explicitly create the namespace before applying the ConfigMap, or separate namespace creation into an earlier reconciliation step. The current local cluster already has this namespace.

## 23.4 GitOps Persistence Testing Pending

After controlled Flux activation, validate:

- HelmRelease readiness.
- Controller image consistency.
- ConfigMap mount.
- NodePool readiness.
- KWOKNodeClass readiness.
- Provisioning after controller restart.
- Consolidation after reconciliation.
- Recovery after HelmRelease upgrade.

## 23.5 Actual OCI Integration

For real cloud implementation, a cloud provider integration is required.

The current KWOK provider should not be confused with the Oracle OCI Karpenter provider.

Actual OCI worker-node resizing or replacement requires a separate cloud provisioning design, including:

- OCI compute integration.
- Node pool management.
- Cloud instance profiles.
- Image and architecture compatibility.
- IAM and permissions.
- Networking and storage configuration.
- Safe node draining and workload migration.
- Cloud cost management.

---

# 24. Troubleshooting

## 24.1 Helm Chart Symlink Error

Error:

```text
error evaluating symlink
karpenter.kwok.sh_kwoknodeclasses.yaml
```

Cause:

The chart contained a relative symlink pointing outside the vendored chart directory.

Resolution:

Copy the actual CRD file into:

```text
devops/flux/infrastructure/karpenter/chart/crds/
```

Validate:

```bash
helm lint devops/flux/infrastructure/karpenter/chart
```

## 24.2 Kustomize Security Error

Error:

```text
security; file is not in or below
```

Cause:

Kustomize does not allow a generator to load files from outside its root directory.

Resolution:

Keep the required files within the corresponding Kustomization directory.

## 24.3 Patch Does Not Apply

Error:

```text
patch failed
```

Cause:

The patch was being applied to a source checkout that already contained the modifications.

Resolution:

Create a clean worktree from the original commit and apply the patch there.

## 24.4 Controller Image Not Found

Check:

```bash
kubectl describe pod -n karpenter
```

Check the image:

```bash
kubectl get deployment karpenter \
  -n karpenter \
  -o jsonpath='{.spec.template.spec.containers[0].image}{"\n"}'
```

Ensure the custom image exists in the Kind cluster and the image reference matches the HelmRelease.

## 24.5 NodePool Not Ready

Check:

```bash
kubectl get nodepool karpenter-nvs
```

```bash
kubectl describe nodepool karpenter-nvs
```

Check NodeClass:

```bash
kubectl get kwoknodeclass karpenter-demo
```

Check NodeClaims:

```bash
kubectl get nodeclaims
```

Check controller logs:

```bash
kubectl logs deployment/karpenter -n karpenter
```

## 24.6 Workload Stuck in Pending

Check:

```bash
kubectl describe pod <pod-name>
```

Verify:

- NodePool requirements.
- Pod resource requests.
- Node selector.
- Tolerations.
- Available instance profiles.
- NodeClaim conditions.
- Karpenter controller logs.

---

# 25. Conclusion

The Karpenter-based NVS simulation was implemented using the KWOK provider in a local Kind Kubernetes cluster.

The implementation introduced a custom instance type catalog with two capacity profiles:

- 4 CPU / 16Gi memory
- 8 CPU / 32Gi memory

Two source-level modifications were made to the KWOK provider to ensure correct node Capacity and Allocatable reporting and correct offering capacity-type and zone requirements.

A custom controller image was built and tested in the Kind cluster.

The implementation was functionally validated through simulated node provisioning, capacity reporting, NodeClaim lifecycle management, offering-label verification, and empty-node consolidation.

The configuration was subsequently organized into a Helm and FluxCD GitOps structure, including separate installation and NVS reconciliation layers with an explicit dependency.

The complete implementation was committed and pushed to GitHub.

**Final implementation commit:**

```text
34b64a8
```

**Final implementation classification:**

- Core NVS simulation: Functionally validated.
- Custom Karpenter KWOK provider: Implemented.
- GitOps configuration: Committed and pushed.
- Flux-based deployment verification: Pending controlled activation.
- Physical OCI node resizing: Outside the scope of the current KWOK simulation.

The project now has a reproducible foundation for further NVS development and future integration with a real cloud infrastructure provider.