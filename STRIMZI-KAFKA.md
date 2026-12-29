# Strimzi Kafka – Complete Implementation Documentation

## 1. Overview

This document covers the complete implementation of **Strimzi Apache Kafka** in the `tdd-react-typescript-app` project using Kubernetes, KRaft mode, Helm, OCIRepository, and FluxCD GitOps.

The implementation includes:

- Strimzi Kafka Operator installation.
- Kafka cluster deployment using KRaft mode.
- KafkaNodePool configuration.
- Persistent storage configuration.
- Entity Operator deployment.
- Topic Operator configuration and functional verification.
- User Operator deployment.
- GitOps-based Kafka topic management.
- Kafka producer and consumer testing.
- FluxCD reconciliation and health verification.
- Troubleshooting and resolution of implementation errors.

### Implementation Environment

| Component | Configuration |
|---|---|
| Project | tdd-react-typescript-app |
| Kubernetes distribution | Kind |
| Kubernetes version | v1.36.1 |
| Kubernetes node | tdd-cicd-control-plane |
| GitOps tool | FluxCD |
| Kafka Operator | Strimzi |
| Strimzi Helm Chart | 1.4.0 |
| Kafka version | 4.4.0 |
| Metadata version | 4.4-IV2 |
| Kafka architecture | KRaft |
| Kafka namespace | kafka |
| Kafka cluster | my-cluster |
| KafkaNodePool | dual-role |
| Storage | 5Gi PersistentVolumeClaim |
| StorageClass | standard |
| Git branch | main |

---

# 2. Architecture Overview

## 2.1 Implemented Architecture

The Kafka infrastructure is deployed and managed through FluxCD GitOps.

```text
                         GitHub Repository
                                |
                                |
                            FluxCD
                                |
                     GitRepository Source
                                |
                                |
                    Strimzi Kustomization
                                |
                                |
                  Strimzi Cluster Operator
                                |
                                |
                       Kafka Cluster
                         my-cluster
                                |
                  +-------------+-------------+
                  |                           |
                  |                           |
             KafkaNodePool              Entity Operator
                dual-role                     |
                  |                  +--------+--------+
                  |                  |                 |
             Kafka Pod          Topic Operator    User Operator
                  |
          +-------+-------+
          |               |
       Broker         Controller
       Node ID 0      Node ID 0
          |
          |
     Persistent Storage
           5Gi PVC
```

## 2.2 Architecture Components

| Component | Count | Responsibility |
|---|---:|---|
| Strimzi Cluster Operator | 1 | Manages Kafka cluster lifecycle |
| Kafka Cluster | 1 | `my-cluster` |
| KafkaNodePool | 1 | `dual-role` |
| Kafka Broker | 1 | Handles Kafka messages |
| KRaft Controller | 1 | Manages Kafka metadata and coordination |
| Entity Operator Pod | 1 | Runs topic and user management |
| Topic Operator | 1 | Manages KafkaTopic resources |
| User Operator | 1 | Manages KafkaUser resources |
| Kafka Pod | 1 | `my-cluster-dual-role-0` |
| PersistentVolumeClaim | 1 | 5Gi storage |

**Important:** The broker and controller are two roles running on the same Kafka node and pod. They are not separate Kubernetes pods or independent machines.

This is a single-node development architecture, not a highly available production architecture.

---

# 3. GitOps Repository Structure

The Strimzi implementation is maintained under the existing FluxCD infrastructure directory.

```text
tdd-react-typescript-app/
│
├── devops/
│   └── flux/
│       │
│       ├── kustomization.yaml
│       │
│       ├── bootstrap/
│       │   └── strimzi-kustomization.yaml
│       │
│       └── infrastructure/
│           │
│           ├── kustomization.yaml
│           │
│           └── strimzi/
│               │
│               ├── kustomization.yaml
│               ├── namespace.yaml
│               ├── ocirepository.yaml
│               ├── helmrelease.yaml
│               ├── kafka-nodepool.yaml
│               ├── kafka-cluster.yaml
│               └── kafka-topic.yaml
│
└── STRIMZI-KAFKA.md
```

### File Responsibilities

| File | Responsibility |
|---|---|
| `namespace.yaml` | Creates Kafka namespace |
| `ocirepository.yaml` | Defines Strimzi Helm chart OCI source |
| `helmrelease.yaml` | Installs Strimzi Cluster Operator |
| `kafka-nodepool.yaml` | Defines Kafka broker/controller nodes |
| `kafka-cluster.yaml` | Defines Kafka cluster and Entity Operator |
| `kafka-topic.yaml` | Defines GitOps-managed Kafka topic |
| `kustomization.yaml` | Registers Strimzi resources |
| `strimzi-kustomization.yaml` | Creates FluxCD child Kustomization |

---

# 4. Initial Kubernetes and FluxCD Verification

Before implementing Strimzi, the existing Kubernetes environment was checked.

### 4.1 Check Kubernetes Context

```bash
kubectl config current-context
```

Expected context:

```text
kind-tdd-cicd
```

### 4.2 Check Kubernetes Nodes

```bash
kubectl get nodes
```

The real Kind node:

```text
tdd-cicd-control-plane
```

Kubernetes version:

```text
v1.36.1
```

### 4.3 Check FluxCD

```bash
flux get kustomizations -A
```

The Strimzi implementation uses a dedicated FluxCD child Kustomization named `strimzi`.

The existing `tdd-infrastructure` Kustomization was suspended and was intentionally left unchanged.

This ensured that the Strimzi implementation remained isolated from unrelated infrastructure resources.

---

# 5. Namespace Configuration

File:

`devops/flux/infrastructure/strimzi/namespace.yaml`

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: kafka
  labels:
    app.kubernetes.io/part-of: strimzi
```

### Purpose

The namespace separates Kafka-related resources from other workloads.

The following resources are deployed in the `kafka` namespace:

- Kafka cluster.
- KafkaNodePool.
- KafkaTopic resources.
- Entity Operator pod.
- Kafka broker pod.
- Kafka persistent storage claims.

Verification:

```bash
kubectl get namespace kafka
```

---

# 6. Strimzi Helm Chart OCI Repository

File:

`devops/flux/infrastructure/strimzi/ocirepository.yaml`

The Strimzi operator chart is distributed through the Quay OCI registry.

The OCIRepository configuration uses:

- Repository: `oci://quay.io/strimzi-helm/strimzi-kafka-operator`
- Chart tag: `1.4.0`
- Media type: `application/vnd.cncf.helm.chart.content.v1.tar+gzip`
- Operation: `copy`

The resource is configured using FluxCD's OCIRepository API.

### Purpose

OCIRepository allows FluxCD to fetch the Strimzi Helm chart directly from the OCI registry.

It avoids maintaining a manually downloaded Helm chart.

---

# 7. Strimzi Cluster Operator Installation

File:

`devops/flux/infrastructure/strimzi/helmrelease.yaml`

The Cluster Operator is installed using FluxCD HelmRelease.

### HelmRelease Configuration

```yaml
apiVersion: helm.toolkit.fluxcd.io/v2
kind: HelmRelease
metadata:
  name: strimzi-cluster-operator
  namespace: flux-system

spec:
  interval: 10m

  releaseName: strimzi-cluster-operator

  targetNamespace: strimzi

  chartRef:
    kind: OCIRepository
    name: strimzi-kafka-operator
    namespace: flux-system
    apiVersion: source.toolkit.fluxcd.io/v1

  install:
    createNamespace: true
    crds: CreateReplace

  upgrade:
    crds: CreateReplace

  values:
    replicas: 1

    watchNamespaces:
      - kafka

    watchAnyNamespace: false

    resources:
      requests:
        cpu: 100m
        memory: 256Mi
      limits:
        cpu: 500m
        memory: 512Mi

    deploymentLabels:
      environment: development

    securityContext:
      allowPrivilegeEscalation: false
      privileged: false
      runAsNonRoot: true
      readOnlyRootFilesystem: true
      capabilities:
        drop:
          - ALL
      seccompProfile:
        type: RuntimeDefault
```

### 7.1 Important Configuration Details

**replicas: 1**

Only one Strimzi Cluster Operator replica is deployed.

**watchNamespaces**

The operator watches the `kafka` namespace.

**watchAnyNamespace: false**

The operator does not watch every namespace.

**Resources**

CPU and memory requests and limits are configured to keep resource usage controlled.

**Security Context**

The operator container uses a restricted security configuration.

**CRDs**

`CreateReplace` allows Helm to create or replace the required custom resource definitions during installation and upgrade.

### 7.2 Deployment Verification

```bash
kubectl get pods -n strimzi
```

```bash
kubectl get deployment -n strimzi
```

```bash
kubectl get helmrelease -n flux-system
```

Expected HelmRelease:

```text
strimzi-cluster-operator   True
```

The operator was successfully installed using Strimzi chart version 1.4.0.

---

# 8. Kafka Custom Resource Definitions

Strimzi introduces Kubernetes custom resources that allow Kafka infrastructure to be managed declaratively.

Important resources used in this implementation:

| CRD | Purpose |
|---|---|
| Kafka | Defines Kafka cluster |
| KafkaNodePool | Defines Kafka broker/controller nodes |
| KafkaTopic | Defines Kafka topics |
| KafkaUser | Defines Kafka users |

Verify installed CRDs:

```bash
kubectl get crds | grep kafka.strimzi.io
```

---

# 9. Kafka KRaft Architecture

## 9.1 Why KRaft?

Kafka previously used ZooKeeper for metadata management and cluster coordination.

Modern Kafka versions support KRaft mode, which manages metadata using Kafka's own controller quorum.

The implemented Kafka cluster uses KRaft mode.

Benefits:

- No separate ZooKeeper deployment.
- Kafka-native metadata management.
- Simplified infrastructure.
- Integrated controller and broker management.
- Declarative configuration through Strimzi.

## 9.2 KRaft Configuration

The Kafka resource contains:

```yaml
metadata:
  annotations:
    strimzi.io/node-pools: enabled
    strimzi.io/kraft: enabled
```

These annotations enable node-pool and KRaft functionality.

---

# 10. KafkaNodePool Configuration

File:

`devops/flux/infrastructure/strimzi/kafka-nodepool.yaml`

```yaml
apiVersion: kafka.strimzi.io/v1
kind: KafkaNodePool

metadata:
  name: dual-role
  namespace: kafka

  labels:
    strimzi.io/cluster: my-cluster

spec:
  replicas: 1

  roles:
    - controller
    - broker

  storage:
    type: jbod

    volumes:
      - id: 0
        type: persistent-claim
        size: 5Gi
        deleteClaim: false
        kraftMetadata: shared

  resources:
    requests:
      memory: 512Mi
      cpu: 250m

    limits:
      memory: 1Gi
      cpu: "1"

  jvmOptions:
    -Xms: 256m
    -Xmx: 512m
```

### 10.1 NodePool Details

**Name:** `dual-role`

**Replicas:** 1

**Roles:**

- Controller
- Broker

A single Kafka node performs both roles.

**Node ID:** 0

**Storage:** 5Gi persistent claim.

**deleteClaim: false**

The persistent claim is configured not to be deleted automatically when the corresponding Kafka node pool is removed.

This does not replace proper backup and recovery procedures.

### 10.2 Why Combined Broker and Controller?

The existing Kind environment is a development environment with limited real node capacity.

A combined node allows Kafka to operate with a smaller resource footprint.

This architecture is appropriate for local development and functional testing.

It is not suitable for high availability.

### 10.3 NodePool Verification

```bash
kubectl get kafkanodepool -n kafka
```

Actual output:

```text
NAME        DESIRED REPLICAS   ROLES
dual-role   1                  ["controller","broker"]
```

---

# 11. Kafka Cluster Configuration

File:

`devops/flux/infrastructure/strimzi/kafka-cluster.yaml`

```yaml
apiVersion: kafka.strimzi.io/v1
kind: Kafka

metadata:
  name: my-cluster
  namespace: kafka

  annotations:
    strimzi.io/node-pools: enabled
    strimzi.io/kraft: enabled

spec:
  kafka:
    version: 4.4.0
    metadataVersion: 4.4-IV2

    listeners:
      - name: plain
        port: 9092
        type: internal
        tls: false

    config:
      offsets.topic.replication.factor: 1
      transaction.state.log.replication.factor: 1
      transaction.state.log.min.isr: 1
      default.replication.factor: 1
      min.insync.replicas: 1

  entityOperator:
    topicOperator: {}
    userOperator: {}
```

### 11.1 Kafka Version

```yaml
version: 4.4.0
metadataVersion: 4.4-IV2
```

Kafka version 4.4.0 and metadata version 4.4-IV2 were used.

### 11.2 Listener Configuration

```yaml
listeners:
  - name: plain
    port: 9092
    type: internal
    tls: false
```

This creates an internal Kubernetes listener.

Bootstrap address:

```text
my-cluster-kafka-bootstrap.kafka.svc:9092
```

The listener uses plaintext communication.

It is suitable for the current isolated development setup but should not be exposed as an unauthenticated production endpoint.

### 11.3 Replication Configuration

The Kafka cluster currently has one broker.

Therefore, replication settings use a value of 1.

```yaml
offsets.topic.replication.factor: 1
transaction.state.log.replication.factor: 1
transaction.state.log.min.isr: 1
default.replication.factor: 1
min.insync.replicas: 1
```

These settings allow Kafka internal and application topics to operate with a single broker.

They do not provide fault tolerance against broker failure.

---

# 12. Entity Operator Implementation

## 12.1 What Is Entity Operator?

Entity Operator is a component of Strimzi that manages Kafka entities through Kubernetes custom resources.

It contains two operators:

1. Topic Operator
2. User Operator

Both are managed by the Strimzi Cluster Operator.

### Topic Operator

Topic Operator manages Kafka topics using Kubernetes `KafkaTopic` resources.

It supports declarative topic management.

### User Operator

User Operator manages Kafka users using Kubernetes `KafkaUser` resources.

It can manage:

- Kafka user lifecycle.
- User credentials.
- Authentication configuration.
- Authorization configuration when configured.

## 12.2 Why Was Entity Operator Added?

Initially, the Kafka cluster was deployed with the Cluster Operator only.

The initial requirement was to verify that Kafka itself could operate and handle messages.

After that, Entity Operator was added to support Kubernetes-based topic and user management.

## 12.3 Entity Operator Configuration

The following configuration was added under `spec`, at the same indentation level as `kafka`:

```yaml
entityOperator:
  topicOperator: {}
  userOperator: {}
```

The Cluster Operator automatically created the Entity Operator deployment.

No separate HelmRelease was required.

## 12.4 Entity Operator Verification

```bash
kubectl get pods -n kafka
```

Actual output:

```text
NAME                                          READY   STATUS
my-cluster-dual-role-0                        1/1     Running
my-cluster-entity-operator-78b6d6d5fb-xsvwh   2/2     Running
```

The Entity Operator pod has two running containers:

- Topic Operator
- User Operator

The actual pod readiness is 2/2.

---

# 13. KafkaTopic GitOps Implementation

## 13.1 Purpose

The Topic Operator allows Kafka topics to be managed through Kubernetes custom resources.

Instead of manually creating topics using Kafka CLI commands, topic definitions can be maintained in Git.

FluxCD applies the YAML manifests, and the Topic Operator reconciles them with Kafka.

## 13.2 KafkaTopic Manifest

File:

`devops/flux/infrastructure/strimzi/kafka-topic.yaml`

```yaml
apiVersion: kafka.strimzi.io/v1
kind: KafkaTopic

metadata:
  name: application-events
  namespace: kafka

  labels:
    strimzi.io/cluster: my-cluster

spec:
  partitions: 1
  replicas: 1

  config:
    retention.ms: 604800000
    cleanup.policy: delete
```

### Configuration Details

| Configuration | Value |
|---|---|
| Topic | application-events |
| Partitions | 1 |
| Replicas | 1 |
| Retention | 7 days |
| Cleanup policy | delete |
| Kafka cluster | my-cluster |

## 13.3 Register KafkaTopic in Kustomization

File:

`devops/flux/infrastructure/strimzi/kustomization.yaml`

The topic manifest must be registered in the resource list.

```yaml
resources:
  - namespace.yaml
  - ocirepository.yaml
  - helmrelease.yaml
  - kafka-nodepool.yaml
  - kafka-cluster.yaml
  - kafka-topic.yaml
```

## 13.4 Git Commit

```bash
git add devops/flux/infrastructure/strimzi/

git commit -m "feat(strimzi): add GitOps managed Kafka topic"

git push origin main
```

Commit created:

```text
caee069
```

## 13.5 Flux Reconciliation

```bash
flux reconcile source git tdd-project -n flux-system

flux reconcile kustomization strimzi -n flux-system --with-source
```

## 13.6 KafkaTopic Verification

```bash
kubectl get kafkatopics -n kafka
```

Actual successful output:

```text
NAME                 CLUSTER      PARTITIONS   REPLICATION FACTOR   READY
application-events   my-cluster   1            1                    True
```

This confirms that the KafkaTopic Kubernetes resource was reconciled successfully.

## 13.7 Verify Actual Kafka Topic

```bash
kubectl exec -n kafka my-cluster-dual-role-0 -- \
  bin/kafka-topics.sh \
  --bootstrap-server localhost:9092 \
  --list
```

Actual output:

```text
__consumer_offsets
application-events
kafka-smoke-test
```

This confirms that `application-events` exists inside the Kafka broker.

**Result:** Topic Operator functional verification passed.

---

# 14. Kafka Producer and Consumer E2E Testing

## 14.1 Purpose

The producer-consumer test verifies actual Kafka communication.

The test validates:

- Kafka bootstrap connectivity.
- Topic creation.
- Message production.
- Message consumption.
- End-to-end message delivery.

## 14.2 Create Temporary Kafka Client Pod

```bash
kubectl run kafka-client -n kafka \
  --image=quay.io/strimzi/kafka:1.4.0-kafka-4.4.0 \
  --restart=Never \
  --command -- sleep 3600
```

Wait for readiness:

```bash
kubectl wait --for=condition=Ready pod/kafka-client \
  -n kafka --timeout=120s
```

## 14.3 Create Test Topic

```bash
kubectl exec -n kafka kafka-client -- \
  bin/kafka-topics.sh \
  --bootstrap-server my-cluster-kafka-bootstrap.kafka.svc:9092 \
  --create \
  --topic kafka-smoke-test \
  --partitions 1 \
  --replication-factor 1
```

Successful output:

```text
Created topic kafka-smoke-test.
```

## 14.4 Produce Messages

```bash
printf "Kafka is working\nStrimzi KRaft test successful\nGitOps deployment verified\n" | \
kubectl exec -i -n kafka kafka-client -- \
  bin/kafka-console-producer.sh \
  --bootstrap-server my-cluster-kafka-bootstrap.kafka.svc:9092 \
  --topic kafka-smoke-test
```

Three messages were successfully produced.

## 14.5 Consume Messages

```bash
kubectl exec -n kafka kafka-client -- \
  bin/kafka-console-consumer.sh \
  --bootstrap-server my-cluster-kafka-bootstrap.kafka.svc:9092 \
  --topic kafka-smoke-test \
  --from-beginning \
  --max-messages 3
```

Actual output:

```text
Kafka is working
Strimzi KRaft test successful
GitOps deployment verified
Processed a total of 3 messages
```

A Kafka KIP-848 informational notice was also displayed by the consumer. It was not a test failure.

## 14.6 Remove Temporary Client Pod

```bash
kubectl delete pod kafka-client -n kafka
```

Successful output:

```text
pod "kafka-client" deleted from kafka namespace
```

Only the temporary client pod was removed.

The Kafka cluster and its persistent storage were retained.

**Result:** Producer-consumer E2E test passed.

---

# 15. FluxCD GitOps Integration

## 15.1 Flux Bootstrap Kustomization

File:

`devops/flux/bootstrap/strimzi-kustomization.yaml`

```yaml
apiVersion: kustomize.toolkit.fluxcd.io/v1
kind: Kustomization

metadata:
  name: strimzi
  namespace: flux-system

spec:
  interval: 1m

  path: ./devops/flux/infrastructure/strimzi

  prune: true
  wait: true

  sourceRef:
    kind: GitRepository
    name: tdd-project
```

This creates an independent FluxCD Kustomization for Strimzi.

## 15.2 Register Bootstrap Resource

The bootstrap manifest is registered in:

`devops/flux/kustomization.yaml`

```yaml
resources:
  - bootstrap/strimzi-kustomization.yaml
```

## 15.3 Reconciliation Flow

The deployment process:

```text
Developer changes YAML
        |
        |
Git commit and push
        |
        |
GitHub main branch
        |
        |
Flux GitRepository
        |
        |
Flux Strimzi Kustomization
        |
        |
Kustomize applies resources
        |
        |
Strimzi Cluster Operator
        |
        |
Kafka cluster reconciliation
        |
        |
Kafka resources become Ready
```

## 15.4 Reconciliation Commands

```bash
flux reconcile source git tdd-project -n flux-system
```

```bash
flux reconcile kustomization strimzi \
  -n flux-system \
  --with-source
```

## 15.5 Verify FluxCD

```bash
flux get kustomization strimzi -n flux-system
```

Successful final output:

```text
NAME    REVISION        SUSPENDED   READY   MESSAGE
strimzi main@sha1:...   False       True    Applied revision
```

The final topic implementation revision was:

```text
caee069caf45bd61d3f13bbecc5bd18b2dc445d2
```

---

# 16. Troubleshooting and Errors Encountered

During implementation, several errors were encountered and resolved.

## 16.1 Helm Upgrade Failure – Duplicate App Label

### Problem

During the initial Strimzi HelmRelease configuration, an explicit `app` label was added to `deploymentLabels`.

The chart already generated the `app` label.

This caused a duplicate label configuration error during Helm upgrade.

### Root Cause

The `app` label was already generated by the Strimzi chart.

Adding it again through custom deployment labels caused a conflict.

### Resolution

The explicit `app` label was removed.

The final configuration uses:

```yaml
deploymentLabels:
  environment: development
```

The chart-generated `app` label was retained.

### Result

Helm upgrade completed successfully.

The final HelmRelease status became:

```text
strimzi-cluster-operator   True
```

Relevant implementation commit:

```text
3408618
```

---

## 16.2 Flux Reconciliation – Context Deadline Exceeded

### Problem

During Entity Operator implementation, the following command returned an error:

```bash
flux reconcile kustomization strimzi \
  -n flux-system \
  --with-source
```

Error:

```text
context deadline exceeded
```

### Initial Diagnosis

The GitRepository fetch had succeeded.

However, the Flux Kustomization was not able to complete reconciliation successfully.

Further inspection was required.

Commands:

```bash
flux get kustomization strimzi -n flux-system
```

```bash
kubectl describe kustomization strimzi -n flux-system
```

The actual underlying error was:

```text
Kafka/kafka/my-cluster dry-run failed:
failed to create typed patch object
(kafka/my-cluster; kafka.strimzi.io/v1, Kind=Kafka):
.spec.kafka.entityOperator: field not declared in schema
```

### Root Cause

The `entityOperator` section had incorrect YAML indentation.

It was placed inside `spec.kafka` instead of directly under `spec`.

### Incorrect Configuration

```yaml
spec:
  kafka:
    version: 4.4.0

    entityOperator:
      topicOperator: {}
      userOperator: {}
```

This was invalid because `entityOperator` is not a field inside the Kafka configuration.

### Correct Configuration

```yaml
spec:
  kafka:
    version: 4.4.0

  entityOperator:
    topicOperator: {}
    userOperator: {}
```

### Resolution

The indentation was corrected.

Then the following commands were executed:

```bash
git add devops/flux/infrastructure/strimzi/kafka-cluster.yaml

git commit -m "fix(strimzi): correct entity operator configuration"

git push origin main
```

Commit:

```text
b99d07e
```

Flux reconciliation:

```bash
flux reconcile source git tdd-project -n flux-system

flux reconcile kustomization strimzi \
  -n flux-system \
  --with-source
```

Successful output:

```text
✔ applied revision main@sha1:b99d07e...
```

Final verification:

```bash
flux get kustomization strimzi -n flux-system
```

Result:

```text
READY=True
```

The Entity Operator pod was successfully created.

### Important Observation

During the failed reconciliation:

- Kafka cluster remained `READY=True`.
- Existing Kafka broker remained `Running`.
- Existing PVC remained bound.
- Invalid configuration was rejected during Flux dry-run.

No Kafka cluster or storage deletion was necessary.

---

## 16.3 No KafkaTopic Resources Found

### Problem

After deploying Entity Operator, this command returned:

```bash
kubectl get kafkatopics -n kafka
```

Output:

```text
No resources found in kafka namespace.
```

### Root Cause

The Topic Operator was deployed, but no KafkaTopic Kubernetes resource had been created.

Entity Operator does not automatically create application topics simply because it is installed.

### Resolution

A `KafkaTopic` manifest named `application-events` was created.

It was registered in the Strimzi Kustomization and committed to Git.

Commit:

```text
caee069
```

After Flux reconciliation:

```text
application-events   my-cluster   1   1   True
```

The actual topic was also visible through Kafka CLI.

**Result:** Topic Operator verification passed.

---

## 16.4 Kafka Consumer KIP-848 Informational Message

### Observation

During the consumer test, Kafka displayed:

```text
The consumer rebalance protocol (KIP-848) is production-ready!
Set group.protocol=consumer to try it out.
```

### Explanation

This was an informational notice about Kafka's consumer rebalance protocol.

It was not an error and did not prevent message consumption.

The consumer successfully processed all three test messages.

---

# 17. Storage and Persistence

Kafka uses a dedicated 5Gi PersistentVolumeClaim.

### Storage Configuration

```yaml
storage:
  type: jbod
  volumes:
    - id: 0
      type: persistent-claim
      size: 5Gi
      deleteClaim: false
      kraftMetadata: shared
```

### Actual PVC

```text
NAME                            STATUS   CAPACITY
data-0-my-cluster-dual-role-0   Bound    5Gi
```

### StorageClass

```text
standard
```

### Verification

```bash
kubectl get pvc -n kafka
```

```bash
kubectl get pv
```

### Important Storage Notes

The existing cluster also contains storage for other workloads, including:

- OpenSearch.
- OpenBao.
- Tekton.

These PVCs were not modified as part of the Strimzi implementation.

The Kafka storage claim was configured separately.

`deleteClaim: false` is a deletion safeguard, not a backup solution.

For production, implement independent Kafka data backup and disaster recovery procedures.

---

# 18. Final Verification Commands

The following commands can be used to verify the complete implementation.

### 18.1 Verify Kafka Cluster

```bash
kubectl get kafka -n kafka
```

### 18.2 Verify KafkaNodePool

```bash
kubectl get kafkanodepool -n kafka
```

### 18.3 Verify Pods

```bash
kubectl get pods -n kafka -o wide
```

### 18.4 Verify PVC

```bash
kubectl get pvc -n kafka
```

### 18.5 Verify KafkaTopic

```bash
kubectl get kafkatopics -n kafka
```

### 18.6 Verify HelmRelease

```bash
kubectl get helmrelease strimzi-cluster-operator -n flux-system
```

### 18.7 Verify Flux Kustomization

```bash
flux get kustomization strimzi -n flux-system
```

### 18.8 Verify Kafka Broker Topics

```bash
kubectl exec -n kafka my-cluster-dual-role-0 -- \
  bin/kafka-topics.sh \
  --bootstrap-server localhost:9092 \
  --list
```

### 18.9 Verify Entity Operator Containers

```bash
kubectl get pods -n kafka \
  -l strimzi.io/name=my-cluster-entity-operator \
  -o jsonpath='{.items[0].spec.containers[*].name}{"\n"}'
```

---

# 19. Final Implementation Status

## 19.1 Completed Components

| Component | Status |
|---|---|
| Strimzi Operator | Completed |
| Helm OCI integration | Completed |
| FluxCD integration | Completed |
| Kafka 4.4.0 | Deployed |
| KRaft mode | Enabled |
| KafkaNodePool | Deployed |
| Broker | Running |
| Controller | Running |
| Persistent storage | Bound |
| Entity Operator | Deployed |
| Topic Operator | Functionally verified |
| User Operator | Deployed, functional test pending |
| KafkaTopic GitOps | Functionally verified |
| Producer test | Passed |
| Consumer test | Passed |
| E2E communication | Passed |

## 19.2 Current Cluster Details

| Parameter | Actual Value |
|---|---|
| Namespace | kafka |
| Cluster name | my-cluster |
| Kafka version | 4.4.0 |
| Metadata version | 4.4-IV2 |
| NodePool | dual-role |
| Node ID | 0 |
| Broker count | 1 |
| Controller count | 1 |
| Kafka pod | my-cluster-dual-role-0 |
| Entity Operator | 1 pod |
| Entity Operator readiness | 2/2 |
| PVC | 5Gi |
| Kafka listener | Internal plaintext |
| Bootstrap service | my-cluster-kafka-bootstrap.kafka.svc:9092 |
| GitOps controller | FluxCD |

## 19.3 Final Kafka Topics

The Kafka broker returned the following topics:

```text
__consumer_offsets
application-events
kafka-smoke-test
```

Description:

| Topic | Purpose |
|---|---|
| `__consumer_offsets` | Internal consumer offset management |
| `application-events` | GitOps-managed application topic |
| `kafka-smoke-test` | E2E testing topic |

---

# 20. Limitations and Future Improvements

The current implementation is intended for development and functional testing.

The following improvements should be considered before production deployment.

## 20.1 High Availability

Current setup:

- One Kafka broker.
- One KRaft controller.
- One combined broker/controller node.

Recommended production planning:

- Three dedicated KRaft controllers.
- Multiple dedicated Kafka brokers.
- Appropriate topic replication factor.
- Independent failure domains.

The exact number of brokers should depend on workload and availability requirements.

## 20.2 Authentication and Authorization

The current Kafka listener is plaintext:

```yaml
tls: false
```

The User Operator is deployed, but a KafkaUser has not yet been functionally tested.

Future work:

- Configure an authenticated listener.
- Create KafkaUser resources.
- Configure SCRAM-SHA-512 or another supported authentication mechanism.
- Configure authorization and ACLs.
- Verify generated Kubernetes Secrets.
- Test authenticated producer and consumer clients.

Creating a KafkaUser alone does not automatically enable authentication on a plaintext listener.

## 20.3 Monitoring

Future monitoring improvements:

- Kafka broker metrics.
- Controller metrics.
- Consumer lag monitoring.
- Kafka topic metrics.
- Prometheus integration.
- Grafana dashboards.
- Alerting for broker and controller health.

## 20.4 Backup and Recovery

Future improvements:

- Kafka data backup.
- Persistent volume recovery procedures.
- Disaster recovery testing.
- Retention policy review.

## 20.5 Application Integration

Future work can integrate Kafka with the existing frontend and backend services.

Possible architecture:

```text
Frontend
   |
   |
Backend API
   |
   |
Kafka Producer
   |
   |
Kafka Cluster
   |
   |
Kafka Topic
   |
   |
Kafka Consumer
   |
   |
Background Processing Service
```

---

# 21. Implementation Conclusion

Strimzi Kafka has been successfully implemented in the existing Kubernetes development environment using FluxCD GitOps.

The implementation includes:

1. Strimzi Cluster Operator installation.
2. Kafka 4.4.0 deployment.
3. KRaft architecture.
4. KafkaNodePool with combined broker/controller roles.
5. Persistent storage configuration.
6. Entity Operator deployment.
7. Topic Operator functional verification.
8. GitOps-managed Kafka topic creation.
9. Producer-consumer E2E verification.
10. FluxCD reconciliation and deployment health verification.

The Kafka cluster is operational, the `application-events` topic is successfully managed through GitOps, and producer-consumer communication has been verified.

**User Operator is deployed but its KafkaUser and authenticated-client workflow remains pending.**

The current implementation is a single-node development setup. Production readiness requires additional work for high availability, authentication, authorization, monitoring, backup, and disaster recovery.

**Final Status: Core Strimzi Kafka implementation completed and verified for development use.**