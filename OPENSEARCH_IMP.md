# OpenSearch Observability Platform
## Complete Technical Implementation and Application Logging Documentation

**Project:** TDD React TypeScript Application  
**Infrastructure:** Kubernetes (Kind)  
**Observability Stack:** OpenTelemetry, Data Prepper, OpenSearch and OpenSearch Dashboards  
**Documentation Type:** Architecture, Implementation, Configuration, Troubleshooting and Application Instrumentation  
**Environment:** Local Development / Kubernetes

---

# 1. Project Overview

## 1.1 Introduction

This project implements a centralized observability platform for monitoring application activity through three major telemetry signals:

1. **Logs** – Records application events, errors, warnings, API requests and execution details.
2. **Metrics** – Numerical measurements such as request counts, response durations, error rates and system performance.
3. **Traces** – Tracks requests across application components and services to understand request execution flow and identify performance bottlenecks.

The primary objective is to collect telemetry from the frontend and backend applications, process it through a centralized observability pipeline, and store it in OpenSearch for searching, analysis and visualization.

The implementation uses OpenTelemetry for instrumentation and telemetry collection, Data Prepper for telemetry processing, and OpenSearch for storage and analysis.

OpenSearch Dashboards provides the interface for exploring telemetry data and creating visualizations.

## 1.2 Project Objectives

The main objectives of this implementation are:

- Implement centralized logging for frontend and backend applications.
- Collect application metrics and distributed traces.
- Integrate OpenTelemetry instrumentation into application code.
- Deploy an OpenTelemetry Collector inside Kubernetes.
- Configure Data Prepper to receive and process OTLP telemetry.
- Store logs, metrics and traces in OpenSearch.
- Configure OpenSearch Dashboards for telemetry exploration.
- Visualize communication and connectivity between application services.
- Identify application errors and performance issues through telemetry.
- Maintain infrastructure configuration through Kubernetes manifests and GitOps.
- Make the observability architecture expandable for additional services.

## 1.3 Technology Stack

| Component | Technology | Responsibility |
|---|---|---|
| Frontend | React, TypeScript, Vite | User interface and frontend telemetry |
| Backend | Node.js, Express | API processing and backend telemetry |
| Instrumentation | OpenTelemetry SDK | Generate logs, metrics and traces |
| Collector | OpenTelemetry Collector | Receive, process and export telemetry |
| Processing | Data Prepper 2.16.0 | Process OTLP data and prepare OpenSearch indexes |
| Storage | OpenSearch 3.10.1 | Store and search telemetry |
| Previous Storage | OpenSearch 2.19.1 | Preserved previous OpenSearch instance |
| Visualization | OpenSearch Dashboards 3.x | Explore and visualize telemetry |
| Container Platform | Docker | Containerize application and infrastructure |
| Orchestration | Kubernetes (Kind) | Run observability components |
| Configuration Management | FluxCD / Kustomize | Manage infrastructure manifests |
| Metrics Backend | Prometheus | Deployment and integration require separate verification |

## 1.4 High-Level Architecture

The following diagram represents the intended telemetry architecture.

```mermaid
flowchart TD
    A["React Frontend"]
    B["Node.js Backend"]

    A -->|"Logs, Metrics, Traces"| C["OpenTelemetry Collector"]
    B -->|"Logs, Metrics, Traces"| C

    C -->|"General OTLP :21893"| D["Data Prepper"]
    C -->|"Native Traces :21890"| D
    C -->|"Native Metrics :21891"| D

    D --> E["OpenSearch 3.10.1"]

    E --> F["OpenSearch Dashboards"]

    F --> G["Discover"]
    F --> H["Visualizations"]
    F --> I["Observability Views"]
    F --> J["Service Connectivity Dashboard"]
```

**Note:** The diagram shows the configured architecture and intended data flow. Actual ingestion into every native OpenSearch analytics index must be validated separately.

## 1.5 Telemetry Data Flow

### Step 1 — Application Instrumentation

The frontend and backend applications generate telemetry using OpenTelemetry instrumentation.

Examples:

- API request started.
- API request completed.
- API response duration.
- HTTP request failure.
- Database operation.
- Service-to-service communication.
- Exception and error events.

### Step 2 — OpenTelemetry Collector

The Collector receives OTLP telemetry from instrumented applications.

Its responsibilities include:

- Receiving telemetry through OTLP.
- Processing telemetry using configured processors.
- Exporting data to Data Prepper.
- Providing debug output for troubleshooting.

The Collector receives OTLP HTTP traffic on port `4318`.

### Step 3 — Data Prepper

Data Prepper receives telemetry from the OpenTelemetry Collector.

Separate pipelines are configured for:

- General OTLP telemetry.
- Native trace processing.
- Native metrics processing.

It processes telemetry and forwards records to OpenSearch.

### Step 4 — OpenSearch

OpenSearch stores the processed telemetry.

The implementation maintains custom telemetry indexes, including:

- `otel-logs-*`
- `otel-traces-*`
- `otel-metrics-*`
- `otel-service-edges`

Native analytics indexes are also configured for trace and metrics processing.

### Step 5 — OpenSearch Dashboards

OpenSearch Dashboards connects to OpenSearch and provides an interface for:

- Searching application logs.
- Exploring trace data.
- Analyzing metrics.
- Creating visualizations.
- Monitoring service relationships.
- Viewing the application connectivity dashboard.

## 1.6 Kubernetes Deployment Architecture

The observability infrastructure runs inside the local Kind Kubernetes cluster named:

` tdd-cicd `

The primary namespace is:

` observability `

The infrastructure components are deployed as follows:

| Component | Kubernetes Resource | Namespace |
|---|---|---|
| OpenTelemetry Collector | Deployment | observability |
| Collector configuration | ConfigMap | observability |
| Data Prepper | Deployment | observability |
| Data Prepper configuration | ConfigMap | observability |
| Data Prepper networking | Service | observability |
| OpenSearch 3.10.1 | StatefulSet | observability |
| OpenSearch storage | PersistentVolumeClaim | observability |
| OpenSearch Dashboards | Deployment | observability |
| Dashboards networking | Service | observability |

### Local Access Configuration

The following local ports have been used for accessing the Kubernetes services through port forwarding.

| Component | Local Address | Purpose |
|---|---|---|
| OpenTelemetry Collector | `localhost:4318` | OTLP HTTP receiver |
| Previous OpenSearch | `localhost:9200` | OpenSearch 2.19.1 |
| New OpenSearch | `localhost:19200` | OpenSearch 3.10.1 |
| OpenSearch Dashboards | `http://localhost:15601` | New Dashboards interface |

**Important:** These localhost ports are exposed through `kubectl port-forward`. They are not necessarily Kubernetes Service ports.

## 1.7 OpenSearch Version Architecture

Two OpenSearch instances are maintained in the environment.

| Instance | Version | Kubernetes Resource | Local Port | Purpose |
|---|---|---|---|---|
| Previous OpenSearch | 2.19.1 | `opensearch` | 9200 | Existing environment and preserved data |
| New OpenSearch | 3.10.1 | `opensearch-v3` | 19200 | New observability implementation |

The new OpenSearch instance uses persistent storage through the PVC:

`opensearch-v3-data`

The previous OpenSearch instance and its PVC are preserved.

The migration and validation work is being carried out without deleting the old OpenSearch instance or its existing data.

## 1.8 Current Implementation Status

The following table records the implementation status based on the latest verified environment information.

| Feature | Status |
|---|---|
| Kind Kubernetes cluster | Implemented |
| OpenTelemetry Collector deployment | Implemented |
| Collector OTLP HTTP receiver | Implemented |
| Data Prepper deployment | Running |
| General OTLP pipeline | Configured |
| Native trace pipeline | Configured |
| Native metrics pipeline | Configured |
| Data Prepper native trace port 21890 | Connectivity verified |
| Data Prepper native metrics port 21891 | Connectivity verified |
| OpenSearch 3.10.1 | Deployed |
| OpenSearch persistent storage | Configured |
| OpenSearch Dashboards 3.x | Deployed |
| Custom logs index | Receiving documents |
| Custom traces index | Receiving documents |
| Custom metrics index | Receiving documents |
| Dynamic service connectivity index | Existing documents |
| Native trace analytics ingestion | Pending verification |
| Native metrics ingestion | Pending verification |
| Prometheus deployment and integration | Pending verification |

## 1.9 Important Architectural Design Decisions

### Centralized Telemetry Collection

Applications send telemetry to the OpenTelemetry Collector instead of connecting directly to OpenSearch.

This separates application instrumentation from the storage and processing infrastructure.

### Independent Telemetry Pipelines

Logs, metrics and traces are handled through dedicated pipeline configurations where required.

This makes it easier to troubleshoot individual telemetry signals.

### Persistent OpenSearch Storage

OpenSearch uses Kubernetes persistent storage so that telemetry data is not dependent only on the lifecycle of an individual container.

### GitOps-Based Infrastructure

Infrastructure configurations are maintained in the project repository under:

`devops/flux/infrastructure/`

This provides a version-controlled location for Kubernetes deployment manifests and configuration.

### Dynamic Service Connectivity

A major objective is to visualize relationships between services instead of creating only independent metric graphs.

The connectivity dashboard is intended to show relationships such as:

` tdd-frontend → tdd-backend `

The design should support additional services in the future.

---

# 2. OpenSearch Infrastructure — Installation, Deployment and Configuration

## 2.1 Introduction

OpenSearch is the centralized storage and search engine used in this observability implementation.

It stores application telemetry data generated by the frontend and backend applications.

The OpenSearch infrastructure is deployed inside the local Kind Kubernetes cluster in the `observability` namespace.

The implementation maintains two OpenSearch instances:

- Previous OpenSearch 2.19.1.
- New OpenSearch 3.10.1.

The new instance was introduced to support the updated observability implementation while preserving the previous instance and its existing data.

## 2.2 OpenSearch Architecture

```mermaid
flowchart TD
    A["Kind Cluster: tdd-cicd"]
    A --> B["Namespace: observability"]

    B --> C["Previous OpenSearch"]
    B --> D["New OpenSearch"]

    C --> E["OpenSearch 2.19.1"]
    E --> F["PVC: opensearch-data"]
    E --> G["Local Port: 9200"]

    D --> H["OpenSearch 3.10.1"]
    H --> I["StatefulSet: opensearch-v3"]
    H --> J["PVC: opensearch-v3-data"]
    H --> K["Local Port: 19200"]

    K --> L["OpenSearch Dashboards 3.x"]
```

## 2.3 Previous and New OpenSearch Instances

The existing OpenSearch instance was retained during the implementation.

| Property | Previous Instance | New Instance |
|---|---|---|
| Version | 2.19.1 | 3.10.1 |
| StatefulSet | `opensearch` | `opensearch-v3` |
| PVC | `opensearch-data` | `opensearch-v3-data` |
| Namespace | observability | observability |
| Local access | 9200 | 19200 |
| Purpose | Preserve existing environment | New observability implementation |

The two instances have separate Kubernetes resources and storage.

**Important:** The new OpenSearch deployment is not a destructive in-place upgrade of the previous instance. Both instances are maintained independently.

## 2.4 OpenSearch Kubernetes Resources

The new OpenSearch deployment is maintained in the GitOps infrastructure directory.

```text
devops/
└── flux/
    └── infrastructure/
        └── opensearch-v3/
            ├── statefulset.yaml
            ├── service.yaml
            ├── ...
```

The exact filenames and additional manifests should be checked against the current repository because the directory may contain additional resources.

The main Kubernetes resources are:

| Resource | Responsibility |
|---|---|
| StatefulSet | Manages the OpenSearch pod |
| Service | Provides stable network access |
| PersistentVolumeClaim | Requests persistent storage |
| ConfigMap | Stores non-sensitive configuration, if configured |
| Secret | Stores credentials, if configured |

## 2.5 Why StatefulSet Is Used

OpenSearch is a stateful application because it stores indexes and documents.

A Kubernetes StatefulSet is appropriate because it provides:

- Stable pod identity.
- Persistent volume association.
- Controlled pod lifecycle.
- Predictable storage attachment.
- Stable network identity.

Unlike a stateless frontend deployment, OpenSearch must retain its data when its pod is restarted or recreated.

## 2.6 Persistent Storage Configuration

The new OpenSearch instance uses a PersistentVolumeClaim named:

`opensearch-v3-data`

The PVC provides persistent storage for OpenSearch data.

The general storage relationship is:

```mermaid
flowchart TD
    A["OpenSearch StatefulSet"]
    B["OpenSearch Pod"]
    C["PersistentVolumeClaim"]
    D["PersistentVolume"]
    E["OpenSearch Data Directory"]

    A --> B
    B --> C
    C --> D
    D --> E
```

### Storage Responsibilities

- The StatefulSet manages the OpenSearch pod.
- The pod mounts the persistent volume.
- OpenSearch writes index data to its configured data directory.
- Kubernetes manages the persistent volume association.

The previous OpenSearch instance also retains its existing PVC.

**Data preservation requirement:** Do not delete the previous PVC or the new PVC during routine troubleshooting. Deleting storage resources can result in permanent data loss depending on the underlying reclaim policy.

## 2.7 OpenSearch Deployment Image

The new deployment uses the following container image:

```yaml
image: opensearchproject/opensearch:3.10.1
```

This image specifies the OpenSearch server version used by the new StatefulSet.

The previous instance uses:

```yaml
image: opensearchproject/opensearch:2.19.1
```

The exact CPU, memory, environment variables, volume mounts and security settings should be documented from the deployed StatefulSet manifest rather than assumed.

## 2.8 Kubernetes Service and Networking

The OpenSearch Kubernetes Service provides a stable internal endpoint.

Other components in the cluster can communicate with OpenSearch using Kubernetes DNS.

The internal service address follows this format:

```text
http://opensearch-v3.observability.svc.cluster.local:<service-port>
```

The actual service port must be confirmed from:

```bash
kubectl get svc -n observability
```

### Local Port Forwarding

OpenSearch 3.10.1 is accessed locally using port `19200`.

Command:

```bash
kubectl port-forward \
  -n observability \
  svc/opensearch-v3 \
  19200:<service-port>
```

Replace `<service-port>` with the actual port shown by the Kubernetes Service.

Once port forwarding is active, the local endpoint is:

```text
http://localhost:19200
```

The previous OpenSearch instance is accessed through:

```text
http://localhost:9200
```

These local ports allow developers to interact with the respective OpenSearch instances without exposing the services externally.

## 2.9 OpenSearch Backup and Data Preservation

Before working with the new OpenSearch version, a backup of the previous OpenSearch data was maintained.

### Backup File

```text
~/Downloads/opensearch-data-backup-20261202.tar.gz
```

### Snapshot Name

```text
pre_upgrade_20261202
```

### Snapshot Repository Path

```text
/mnt/opensearch-snapshots
```

The snapshot was maintained as a recovery point before the upgrade-related work.

The backup strategy includes:

1. Retaining the original OpenSearch instance.
2. Retaining its persistent volume.
3. Maintaining the backup archive.
4. Maintaining the OpenSearch snapshot.
5. Running the new OpenSearch instance independently.

**Important:** The existence of a backup archive or snapshot does not automatically prove that restoration works. A restoration test should be performed separately before relying on it as the only recovery mechanism.

## 2.10 OpenSearch Dashboards Integration

OpenSearch Dashboards provides the user interface for exploring data stored in OpenSearch.

The new Dashboards deployment uses:

```yaml
image: opensearchproject/opensearch-dashboards:3.10.0
```

The new Dashboards instance is exposed locally through:

```text
http://localhost:15601
```

Its Kubernetes resources include:

- Deployment: `opensearch-dashboards-v3`
- Service: OpenSearch Dashboards service in the `observability` namespace.

The Dashboards configuration must point to the intended OpenSearch 3.x endpoint.

The exact connection URL and authentication settings should be verified from the deployed configuration.

## 2.11 OpenSearch Index Architecture

OpenSearch stores telemetry in indexes.

The implementation contains custom telemetry indexes and native analytics indexes.

### Custom Telemetry Indexes

| Index Pattern | Data |
|---|---|
| `otel-logs-*` | Application and infrastructure logs |
| `otel-traces-*` | Trace documents |
| `otel-metrics-*` | Metric documents |
| `otel-service-edges` | Service connectivity relationships |

### Native Analytics Indexes

| Index / Pattern | Intended Purpose |
|---|---|
| `otel-v1-apm-span-*` | Native trace analytics spans |
| `otel-v1-apm-service-map` | Native service map data |
| `otel_metrics` | Native metrics pipeline output |

The native indexes have been configured, but successful ingestion into them must be verified independently.

## 2.12 OpenSearch Deployment Verification

The following commands are used to verify the Kubernetes deployment.

### Check OpenSearch Pods

```bash
kubectl get pods -n observability -o wide \
  | grep opensearch
```

### Check StatefulSets

```bash
kubectl get statefulsets -n observability
```

### Check Services

```bash
kubectl get svc -n observability
```

### Check Persistent Volume Claims

```bash
kubectl get pvc -n observability
```

### Check OpenSearch Version

With port forwarding active:

```bash
curl -sS http://localhost:19200
```

The response should contain OpenSearch cluster information, including its version.

### Check Index Availability

```bash
curl -sS \
  'http://localhost:19200/_cat/indices?v'
```

### Filter Observability Indexes

```bash
curl -sS \
  'http://localhost:19200/_cat/indices?v' \
  | grep -Ei 'otel|trace|metric|apm'
```

### Check Native Analytics Indexes

```bash
curl -sS \
  'http://localhost:19200/_cat/indices?v' \
  | grep -Ei 'otel-v1-apm|otel_metrics'
```

These commands help verify the presence and document counts of the telemetry indexes.

An index existing does not necessarily mean it contains telemetry documents. Always check the document count.

## 2.13 Important OpenSearch Errors and Resolutions

### Issue 1 — OpenSearch Version Separation

**Problem:**

The environment contained an existing OpenSearch 2.19.1 instance, while the new implementation required OpenSearch 3.10.1.

Replacing the existing instance directly could risk existing data.

**Resolution:**

A separate OpenSearch 3.10.1 StatefulSet and PVC were introduced.

The old OpenSearch 2.19.1 instance and its PVC were preserved.

**Result:**

Both versions can be maintained independently.

### Issue 2 — Persistent Data Protection

**Problem:**

OpenSearch stores its data on persistent storage. Removing the StatefulSet or PVC without understanding the storage configuration can result in data loss.

**Resolution:**

The previous OpenSearch PVC was retained, and a separate PVC was used for the new OpenSearch deployment.

A backup archive and snapshot were also maintained.

**Result:**

The new implementation could be tested without intentionally deleting the previous data.

### Issue 3 — Native Telemetry Indexes Empty

**Problem:**

Native OpenSearch analytics indexes were created, but their document counts remained zero during the latest validation.

Examples:

```text
otel-v1-apm-span-000001
otel-v1-apm-span-000002
otel-v1-apm-service-map
otel_metrics
```

**Resolution / Investigation Status:**

- Verified that the Data Prepper native trace port 21890 was reachable.
- Verified that the Data Prepper native metrics port 21891 was reachable.
- Confirmed that the Data Prepper pod was running.
- Confirmed that application traces reached the OpenTelemetry Collector debug exporter.
- Native ingestion into OpenSearch remains under investigation.

**Important:** Network connectivity and pipeline startup do not prove successful telemetry ingestion.

## 2.14 Operational Safety Guidelines

The following rules must be followed when maintaining OpenSearch:

1. Do not delete the old OpenSearch StatefulSet without an approved migration plan.
2. Do not delete the old PVC.
3. Do not delete the new OpenSearch PVC.
4. Maintain backup archives and snapshots.
5. Verify OpenSearch health before making configuration changes.
6. Verify index document counts after telemetry pipeline changes.
7. Avoid modifying production-like data during troubleshooting.
8. Keep GitOps manifests consistent with the deployed configuration.
9. Avoid applying unrelated infrastructure manifests during targeted troubleshooting.
10. Test recovery procedures before relying on backups.

## 2.15 Section Summary

OpenSearch 3.10.1 has been deployed as an independent Kubernetes StatefulSet in the `observability` namespace.

Persistent storage is configured through `opensearch-v3-data`.

The previous OpenSearch 2.19.1 instance and its storage are preserved.

OpenSearch Dashboards 3.x provides the interface for analyzing telemetry stored in the new OpenSearch instance.

The next implementation stage focuses on Data Prepper, which receives telemetry from the OpenTelemetry Collector, processes it through dedicated pipelines and forwards it to OpenSearch.

---

# 3. Data Prepper — Complete Implementation and Pipeline Configuration

## 3.1 Introduction

Data Prepper is the telemetry processing component used between the OpenTelemetry Collector and OpenSearch.

It receives telemetry through OpenTelemetry Protocol (OTLP), processes the incoming records and forwards the data to OpenSearch.

In this implementation, Data Prepper is deployed inside the Kind Kubernetes cluster in the `observability` namespace.

The deployed version is:

```text
opensearchproject/data-prepper:2.16.0
```

Data Prepper is configured with separate pipelines for general telemetry, native traces and native metrics.

## 3.2 Data Prepper Architecture

```mermaid
flowchart TD
    A["OpenTelemetry Collector"]

    A -->|"OTLP :21893"| B["General OTLP Pipeline"]
    A -->|"OTLP :21890"| C["Native Trace Pipeline"]
    A -->|"OTLP :21891"| D["Native Metrics Pipeline"]

    B --> E["Route Processor"]
    E --> F["Logs"]
    E --> G["Traces"]
    E --> H["Metrics"]

    F --> I["otel-logs-*"]
    G --> J["otel-traces-*"]
    H --> K["otel-metrics-*"]

    C --> L["OTel Traces Processor"]
    L --> M["Raw Trace Sink"]
    L --> N["Service Map Sink"]

    M --> O["otel-v1-apm-span-*"]
    N --> P["otel-v1-apm-service-map"]

    D --> Q["OTel Metrics Processor"]
    Q --> R["otel_metrics"]
    
    I --> S["OpenSearch"]
    J --> S
    K --> S
    O --> S
    P --> S
    R --> S
```

**Note:** This diagram represents the configured pipelines and intended destinations. The custom telemetry indexes have received documents, while successful ingestion into the native analytics indexes remains under verification.

## 3.3 Kubernetes Deployment

Data Prepper is deployed as a Kubernetes Deployment.

### Deployment Details

| Property | Value |
|---|---|
| Deployment | `data-prepper` |
| Namespace | `observability` |
| Container | `data-prepper` |
| Image | `opensearchproject/data-prepper:2.16.0` |
| CPU Request | 500m |
| CPU Limit | 2 |
| Memory Limit | 3Gi |
| Replicas | 1 |
| Current Pod Status | Running |
| Restart Count | 0 |

The deployment is maintained in:

```text
devops/
└── flux/
    └── infrastructure/
        └── data-prepper/
            ├── configmap.yaml
            ├── deployment.yaml
            └── service.yaml
```

### Responsibilities of Each File

| File | Responsibility |
|---|---|
| `configmap.yaml` | Defines Data Prepper pipelines |
| `deployment.yaml` | Defines the Data Prepper container and runtime configuration |
| `service.yaml` | Exposes Data Prepper ports inside Kubernetes |

## 3.4 Data Prepper Network Ports

Three primary OTLP endpoints are configured.

| Port | Pipeline | Purpose |
|---|---|---|
| 21893 | General OTLP | Logs, traces and metrics |
| 21890 | Native Trace | Dedicated trace processing |
| 21891 | Native Metrics | Dedicated metrics processing |

The Kubernetes Service exposes these ports so that the OpenTelemetry Collector can communicate with Data Prepper using Kubernetes DNS.

Internal service hostname:

```text
data-prepper.observability.svc.cluster.local
```

### Endpoint Configuration

```text
General OTLP:
data-prepper.observability.svc.cluster.local:21893

Native Traces:
data-prepper.observability.svc.cluster.local:21890

Native Metrics:
data-prepper.observability.svc.cluster.local:21891
```

These are internal Kubernetes service endpoints, not public internet endpoints.

## 3.5 General OTLP Pipeline

The general OTLP pipeline receives all three telemetry signals through port `21893`.

Pipeline name:

```text
otel-telemetry
```

### Processing Flow

```mermaid
flowchart TD
    A["OTLP Source :21893"]
    B["Route Processor"]
    C["Logs Route"]
    D["Traces Route"]
    E["Metrics Route"]
    F["OpenSearch Logs Sink"]
    G["OpenSearch Traces Sink"]
    H["OpenSearch Metrics Sink"]

    A --> B
    B --> C
    B --> D
    B --> E

    C --> F
    D --> G
    E --> H
```

### Pipeline Configuration Structure

The following is a simplified representation of the configured pipeline architecture.

```yaml
version: "2"

otel-telemetry:
  source:
    otel_logs_source:
      # General OTLP source configuration
      # Port: 21893
      # SSL: disabled in the configured local environment

  processor:
    - route:
        - logs: 'getEventType() == LOG'
        - traces: 'getEventType() == TRACE'
        - metrics: 'getEventType() == METRIC'

  sink:
    - opensearch:
        # Logs destination
        index: "otel-logs-%{yyyy.MM.dd}"
        routes:
          - logs

    - opensearch:
        # Traces destination
        index: "otel-traces-%{yyyy.MM.dd}"
        routes:
          - traces

    - opensearch:
        # Metrics destination
        index: "otel-metrics-%{yyyy.MM.dd}"
        routes:
          - metrics
```

**Configuration note:** This is an architectural illustration, not a complete copy of the repository's ConfigMap. The exact source plugin, OpenSearch endpoint, credentials, authentication and sink options must be taken from the actual `devops/flux/infrastructure/data-prepper/configmap.yaml` file.

### Route Processor

The route processor separates incoming telemetry based on its event type.

The configured routing conditions are:

```text
Logs:
getEventType() == LOG

Traces:
getEventType() == TRACE

Metrics:
getEventType() == METRIC
```

This allows each telemetry signal to be forwarded to its corresponding OpenSearch index.

### Custom Index Naming

| Telemetry | Index Pattern |
|---|---|
| Logs | `otel-logs-%{yyyy.MM.dd}` |
| Traces | `otel-traces-%{yyyy.MM.dd}` |
| Metrics | `otel-metrics-%{yyyy.MM.dd}` |

The date-based naming convention creates separate indexes for different days.

## 3.6 Native Trace Pipeline

A separate native trace pipeline was introduced to support OpenSearch trace analytics.

Pipeline components:

- Native trace source.
- OTel traces processor.
- Raw trace sink.
- Service map sink.

Pipeline names:

```text
native-trace-entry
native-trace-raw
native-service-map
```

### Native Trace Processing Architecture

```mermaid
flowchart TD
    A["OpenTelemetry Collector"]
    B["Native Trace Source :21890"]
    C["OTel Traces Processor"]
    D["Raw Trace Sink"]
    E["Service Map Sink"]
    F["OpenSearch Span Index"]
    G["OpenSearch Service Map Index"]

    A --> B
    B --> C
    C --> D
    C --> E
    D --> F
    E --> G
```

### Native Trace Source

The native trace source receives trace telemetry from the OpenTelemetry Collector.

Configured source plugin:

```yaml
otel_trace_source:
  port: 21890
  ssl: false
```

This is a simplified illustration of the source configuration. Additional settings may be present in the actual manifest.

### OTel Traces Processor

The `otel_traces` processor processes OpenTelemetry trace records.

Its intended role includes preparing span information for raw trace storage and service map generation.

### Raw Trace Sink

The raw trace sink stores processed trace records in the OpenSearch trace analytics index family.

Configured index type:

```yaml
index_type: trace-analytics-raw
```

The corresponding index family observed in OpenSearch includes:

```text
otel-v1-apm-span-000001
otel-v1-apm-span-000002
otel-v1-apm-span-000003
...
```

### Service Map Sink

The service map sink is intended to generate service relationship data from traces.

Configured index type:

```yaml
index_type: trace-analytics-service-map
```

The corresponding index observed is:

```text
otel-v1-apm-service-map
```

These indexes are configured, but native trace ingestion must be validated by checking their document counts.

## 3.7 Native Metrics Pipeline

A separate native metrics pipeline was added to process metrics independently.

Pipeline name:

```text
native-metrics
```

### Processing Flow

```mermaid
flowchart TD
    A["OpenTelemetry Collector"]
    B["Native Metrics Source :21891"]
    C["OTel Metrics Processor"]
    D["OpenSearch Metrics Sink"]
    E["otel_metrics Index"]

    A --> B
    B --> C
    C --> D
    D --> E
```

### Native Metrics Source

Configured plugin:

```yaml
otel_metrics_source:
  port: 21891
  ssl: false
```

### OTel Metrics Processor

The `otel_metrics` processor handles incoming OpenTelemetry metric records before they are forwarded to OpenSearch.

### Metrics Sink

The native metrics sink targets:

```text
otel_metrics
```

This index is separate from the custom date-based index:

```text
otel-metrics-2026.12.02
```

The distinction is important because the two indexes are produced through different configured pipeline paths.

## 3.8 OpenSearch Connection

Data Prepper sends processed telemetry to OpenSearch.

Its Kubernetes deployment uses environment variables for OpenSearch connection credentials.

The connection configuration includes:

- OpenSearch endpoint.
- Authentication credentials.
- OpenSearch sink configuration.
- Index and index type definitions.

Credentials should be stored in Kubernetes Secrets rather than hardcoded directly into pipeline configuration files.

The actual endpoint and authentication values must be checked in the deployed manifest and environment configuration.

## 3.9 Data Prepper Configuration Management

The main configuration file is:

```text
devops/flux/infrastructure/data-prepper/configmap.yaml
```

The ConfigMap contains the pipeline definitions.

The deployment mounts the ConfigMap into the Data Prepper container at:

```text
/usr/share/data-prepper/pipelines
```

This allows Data Prepper to load the pipeline definitions during startup.

The deployment and service configuration are maintained separately.

This separation makes it easier to manage:

- Pipeline definitions.
- Container image and resources.
- Kubernetes networking.
- Runtime configuration.

## 3.10 Implementation Errors and Resolutions

### Issue 1 — Invalid `record_type` Configuration

**Problem:**

During native trace pipeline configuration, the following field was included:

```yaml
record_type: event
```

The Data Prepper 2.16.0 runtime rejected this configuration.

The startup logs reported:

```text
Unrecognized field "record_type"
```

This prevented the pipeline configuration from being accepted correctly.

**Root Cause:**

The configured source plugin did not recognize `record_type` as a supported field.

**Resolution:**

The unsupported field was removed from the native trace source configuration.

**Result:**

The Data Prepper deployment restarted successfully and the pipeline initialization proceeded.

### Issue 2 — ConfigMap YAML Indentation

**Problem:**

While adding multiple pipeline definitions to the ConfigMap, YAML indentation and nesting needed correction.

The pipeline definitions must remain inside the ConfigMap's multiline `pipelines.yaml` content.

**Root Cause:**

Kubernetes ConfigMaps contain YAML data, while Data Prepper pipeline definitions are themselves YAML.

This creates two levels of YAML structure.

**Resolution:**

The pipeline definitions were correctly nested under:

```yaml
data:
  pipelines.yaml: |
```

The indentation was corrected.

**Validation Commands:**

```bash
kubectl kustomize devops/flux/infrastructure \
  > /tmp/infrastructure-rendered.yaml
```

```bash
git diff --check
```

A Kubernetes server-side dry-run was also used during validation.

**Result:**

The rendered infrastructure configuration and YAML formatting checks succeeded after correction.

### Issue 3 — Deprecated Source Plugin Names

**Problem:**

Data Prepper startup logs reported deprecation warnings for:

```text
otel_trace_source
otel_metrics_source
```

The warnings indicated newer plugin names:

```text
otlp_traces
otlp_metrics
```

**Resolution:**

The existing plugin names were retained temporarily while investigating native telemetry ingestion.

**Reason:**

A deprecation warning does not necessarily mean that the pipeline is failing.

Changing plugin names without verifying compatibility could introduce additional configuration issues.

**Current Status:**

The deprecated plugin warnings require future review. They are not, by themselves, proof of an ingestion failure.

### Issue 4 — Native Indexes Created but Empty

**Problem:**

The native analytics indexes were created, but their document counts remained zero during validation.

Examples:

```text
otel-v1-apm-span-000001
otel-v1-apm-service-map
otel_metrics
```

**Investigation Performed:**

1. Confirmed the Data Prepper pod was running.
2. Confirmed the native trace pipeline port was reachable.
3. Confirmed the native metrics pipeline port was reachable.
4. Confirmed application trace batches reached the Collector debug exporter.
5. Checked Data Prepper logs for errors.
6. Checked OpenSearch index document counts.

**Verified Network Results:**

```text
Port 21890: open
Port 21891: open
```

**Current Status:**

Network connectivity is verified, but successful native trace and metrics ingestion remains unconfirmed.

The next investigation must focus on the actual OTLP export and Data Prepper pipeline processing path.

## 3.11 Data Prepper Deployment and Validation Commands

### Check Deployment

```bash
kubectl get deployment data-prepper \
  -n observability
```

### Check Pods

```bash
kubectl get pods \
  -n observability \
  -o wide | grep data-prepper
```

### Check Service Ports

```bash
kubectl get svc data-prepper \
  -n observability
```

### Check Startup Logs

```bash
kubectl logs deployment/data-prepper \
  -n observability \
  --tail=100
```

### Check Recent Errors

```bash
kubectl logs deployment/data-prepper \
  -n observability \
  --since=10m \
  | grep -Ei 'error|exception|failed'
```

An empty result means no matching log lines were returned. It does not prove successful telemetry ingestion.

### Check Native Trace Port

```bash
kubectl run network-debug \
  -n observability \
  --image=busybox:1.36 \
  --restart=Never \
  --rm -it \
  -- nc -zvw3 \
  data-prepper.observability.svc.cluster.local 21890
```

### Check Native Metrics Port

```bash
kubectl run network-debug \
  -n observability \
  --image=busybox:1.36 \
  --restart=Never \
  --rm -it \
  -- nc -zvw3 \
  data-prepper.observability.svc.cluster.local 21891
```

Both commands returned:

```text
open
```

This confirms TCP connectivity from a temporary pod inside the Kubernetes namespace.

## 3.12 Data Prepper Index Verification

To verify whether telemetry documents are being stored, query OpenSearch.

```bash
curl -sS \
  'http://localhost:19200/_cat/indices?v' \
  | grep -Ei 'otel|trace|metric'
```

For more focused native index verification:

```bash
curl -sS \
  'http://localhost:19200/_cat/indices/otel-v1-apm-span*,otel-v1-apm-service-map,otel_metrics?v'
```

Check the following fields:

- `health`
- `status`
- `index`
- `docs.count`
- `store.size`

The `docs.count` field is particularly important.

A successful pipeline startup and an existing index do not guarantee that the index contains telemetry documents.

## 3.13 Deployment Update Process

The Data Prepper configuration is maintained through GitOps infrastructure manifests.

For targeted deployment updates, the relevant Kubernetes resources were applied individually rather than resuming the entire suspended Flux Kustomization.

The previously used targeted command was:

```bash
kubectl apply \
  -f devops/flux/infrastructure/data-prepper/configmap.yaml \
  -f devops/flux/infrastructure/data-prepper/service.yaml \
  -f devops/flux/infrastructure/data-prepper/deployment.yaml
```

After configuration updates, the deployment was restarted and rollout status was checked.

```bash
kubectl rollout restart deployment/data-prepper \
  -n observability
```

```bash
kubectl rollout status deployment/data-prepper \
  -n observability
```

**Operational note:** The infrastructure Kustomization was suspended during this troubleshooting work. Do not resume Flux or apply the full infrastructure configuration without explicit approval.

## 3.14 Data Prepper Security Considerations

The current local pipeline configuration uses:

```yaml
ssl: false
```

This is part of the local development environment.

For production environments, review the following:

- Enable TLS where appropriate.
- Configure authentication between services.
- Protect OpenSearch credentials through Kubernetes Secrets.
- Restrict service network access.
- Avoid exposing OTLP ingestion ports publicly.
- Review Data Prepper source authentication settings.
- Avoid logging sensitive application data.

## 3.15 Section Summary

Data Prepper 2.16.0 is deployed inside the `observability` namespace.

It exposes three configured OTLP ingestion paths:

- Port 21893 for general telemetry.
- Port 21890 for native traces.
- Port 21891 for native metrics.

The general pipeline routes logs, traces and metrics into custom OpenSearch indexes.

Dedicated native trace and metrics pipelines are also configured for OpenSearch analytics.

During implementation, an unsupported `record_type` field was removed, ConfigMap indentation was corrected, and deprecated source plugin warnings were identified.

Both native pipeline ports are reachable. However, successful ingestion into the native analytics indexes still requires further validation.

---

# 4. OpenTelemetry Collector — Complete Implementation and Configuration

## 4.1 Introduction

OpenTelemetry Collector is the central telemetry collection and forwarding component in the observability architecture.

It receives telemetry generated by the frontend and backend applications, processes it and exports it to Data Prepper.

Instead of configuring every application to communicate directly with OpenSearch, the Collector provides a centralized telemetry processing layer.

The Collector supports three primary telemetry signals:

- Logs
- Metrics
- Traces

The implementation uses the OpenTelemetry Collector Contrib distribution.

The deployed version is:

```text
0.143.0
```

## 4.2 Collector Architecture

```mermaid
flowchart TD
    A["React Frontend"]
    B["Node.js Backend"]

    A --> C["OTLP HTTP Receiver :4318"]
    B --> C

    C --> D["OpenTelemetry Collector"]

    D --> E["Batch Processor"]

    E --> F["Logs Pipeline"]
    E --> G["Traces Pipeline"]
    E --> H["Metrics Pipeline"]

    F --> I["General OTLP Exporter"]
    G --> J["General OTLP Exporter"]
    G --> K["Native Trace Exporter"]
    H --> L["General OTLP Exporter"]
    H --> M["Native Metrics Exporter"]

    I --> N["Data Prepper :21893"]
    J --> N
    K --> O["Data Prepper :21890"]
    L --> N
    M --> P["Data Prepper :21891"]

    D --> Q["Debug Exporter"]
```

## 4.3 Kubernetes Deployment

The OpenTelemetry Collector is deployed inside the Kind Kubernetes cluster.

### Deployment Information

| Property | Value |
|---|---|
| Component | OpenTelemetry Collector |
| Namespace | `observability` |
| Kubernetes Resource | Deployment |
| Configuration Resource | ConfigMap |
| OTLP Receiver Port | 4318 |
| Collector Distribution | Contrib |
| Verified Version | 0.143.0 |
| Configuration Format | YAML |

The configuration is maintained in:

```text
devops/
└── flux/
    └── infrastructure/
        └── otel-collector/
            └── configmap.yaml
```

This is the GitOps source-of-truth configuration file for the Collector.

## 4.4 OTLP Receiver Configuration

The Collector receives telemetry through the OpenTelemetry Protocol.

The configured receiver is:

```yaml
receivers:
  otlp:
    protocols:
      http:
        endpoint: 0.0.0.0:4318
```

### Receiver Responsibilities

- Accept incoming OTLP HTTP requests.
- Receive application telemetry.
- Make telemetry available to configured Collector pipelines.
- Support logs, metrics and traces through the same receiver.

The receiver listens on:

```text
0.0.0.0:4318
```

Binding to `0.0.0.0` allows the Collector to accept connections on its available network interfaces inside the container.

## 4.5 Batch Processor

The Collector uses a batch processor.

Configuration:

```yaml
processors:
  batch: {}
```

### Why Batch Processing Is Used

The batch processor groups telemetry records before exporting them.

Benefits include:

- Reducing the number of export requests.
- Improving export efficiency.
- Reducing communication overhead.
- Supporting efficient telemetry delivery.

The batch processor is included in all three configured telemetry pipelines.

## 4.6 Exporter Configuration

The Collector uses multiple OTLP exporters to send telemetry to different Data Prepper endpoints.

It also uses a debug exporter to inspect telemetry during development and troubleshooting.

### General OTLP Exporter

Configured exporter:

```yaml
exporters:
  otlp:
    endpoint: data-prepper.observability.svc.cluster.local:21893
    tls:
      insecure: true
```

Purpose:

- Forward general telemetry to Data Prepper.
- Send logs, traces and metrics through the general OTLP pipeline.
- Support the custom date-based OpenSearch indexes.

### Native Trace Exporter

Configured exporter:

```yaml
  otlp/native-traces:
    endpoint: data-prepper.observability.svc.cluster.local:21890
    tls:
      insecure: true
```

Purpose:

- Forward traces to the dedicated native trace pipeline.
- Support OpenSearch trace analytics processing.

### Native Metrics Exporter

Configured exporter:

```yaml
  otlp/native-metrics:
    endpoint: data-prepper.observability.svc.cluster.local:21891
    tls:
      insecure: true
```

Purpose:

- Forward metrics to the dedicated native metrics pipeline.
- Support the separate native metrics index.

### Debug Exporter

Configured exporter:

```yaml
  debug:
    verbosity: detailed
```

Purpose:

- Display telemetry received by the Collector.
- Inspect resource attributes and span information.
- Verify whether application telemetry reaches the Collector.
- Support debugging during pipeline implementation.

The debug exporter is especially useful when investigating whether telemetry is generated correctly before it reaches Data Prepper.

## 4.7 Collector Pipelines

Three primary telemetry pipelines are configured.

```yaml
service:
  pipelines:
    logs:
      receivers: [otlp]
      processors: [batch]
      exporters: [otlp, debug]

    traces:
      receivers: [otlp]
      processors: [batch]
      exporters: [otlp, otlp/native-traces, debug]

    metrics:
      receivers: [otlp]
      processors: [batch]
      exporters: [otlp, otlp/native-metrics, debug]
```

This is a representation of the configured pipeline structure.

### Logs Pipeline

```mermaid
flowchart LR
    A["OTLP Receiver"] --> B["Batch Processor"]
    B --> C["General OTLP Exporter"]
    B --> D["Debug Exporter"]
    C --> E["Data Prepper :21893"]
```

Responsibilities:

- Receive application logs.
- Batch log records.
- Export logs to the general Data Prepper pipeline.
- Display log telemetry through the debug exporter.

### Traces Pipeline

```mermaid
flowchart LR
    A["OTLP Receiver"] --> B["Batch Processor"]
    B --> C["General OTLP Exporter"]
    B --> D["Native Trace Exporter"]
    B --> E["Debug Exporter"]
    C --> F["Data Prepper :21893"]
    D --> G["Data Prepper :21890"]
```

Responsibilities:

- Receive distributed traces.
- Batch spans.
- Export traces to the general telemetry pipeline.
- Export traces separately to the native trace pipeline.
- Display trace records through debug output.

### Metrics Pipeline

```mermaid
flowchart LR
    A["OTLP Receiver"] --> B["Batch Processor"]
    B --> C["General OTLP Exporter"]
    B --> D["Native Metrics Exporter"]
    B --> E["Debug Exporter"]
    C --> F["Data Prepper :21893"]
    D --> G["Data Prepper :21891"]
```

Responsibilities:

- Receive application metrics.
- Batch metric records.
- Export metrics to the general telemetry pipeline.
- Export metrics to the native metrics pipeline.
- Display metric records through debug output.

## 4.8 Endpoints and Network Configuration

The Collector communicates with Data Prepper using Kubernetes service DNS.

| Destination | Port | Purpose |
|---|---:|---|
| `data-prepper.observability.svc.cluster.local` | 21893 | General telemetry |
| `data-prepper.observability.svc.cluster.local` | 21890 | Native traces |
| `data-prepper.observability.svc.cluster.local` | 21891 | Native metrics |

All three endpoints are internal to the Kubernetes cluster.

The Collector receives telemetry on port `4318` and exports it through the configured OTLP endpoints.

## 4.9 Local Port Forwarding

During development and testing, the Collector receiver is accessed through port forwarding.

Command:

```bash
kubectl port-forward \
  -n observability \
  svc/otel-collector \
  4318:4318
```

This exposes the Collector receiver locally:

```text
http://localhost:4318
```

The port-forwarding process must remain active while applications running outside Kubernetes send telemetry to the Collector through this address.

**Important:** If port forwarding stops, local applications may fail to send telemetry to the Collector.

Applications running inside Kubernetes should use an appropriate Kubernetes service endpoint instead of assuming that `localhost` points to the Collector.

## 4.10 Collector Deployment Verification

### Check Deployment

```bash
kubectl get deployment otel-collector \
  -n observability
```

### Check Pods

```bash
kubectl get pods \
  -n observability \
  -o wide | grep otel-collector
```

### Check Collector Service

```bash
kubectl get svc otel-collector \
  -n observability
```

### Check Collector Image

```bash
kubectl describe deployment otel-collector \
  -n observability
```

### Check Collector Logs

```bash
kubectl logs deployment/otel-collector \
  -n observability \
  --tail=100
```

### Check Recent Collector Logs

```bash
kubectl logs deployment/otel-collector \
  -n observability \
  --since=10m
```

## 4.11 Collector Debug Exporter Validation

The debug exporter is used to confirm that telemetry reaches the Collector.

During implementation, the Collector logs showed application trace batches.

Examples of observed trace batches:

```text
ResourceSpans: 1
Spans: 19
```

```text
ResourceSpans: 1
Spans: 3
```

```text
ResourceSpans: 2
Spans: 8
```

These outputs confirmed that application trace data reached the Collector.

The Collector also displayed internal OpenTelemetry metrics, including Collector service information and metric datapoints.

**Important:** Debug exporter output confirms that telemetry reached the Collector. It does not independently confirm successful delivery to Data Prepper or storage in OpenSearch.

## 4.12 Collector Troubleshooting and Errors

### Issue 1 — Local Application Telemetry Failed When Port Forwarding Was Stopped

**Problem:**

The frontend application was configured to send telemetry to the local Collector endpoint.

When the port-forwarding process was stopped, the application could no longer reach the receiver through localhost.

**Root Cause:**

The local application depended on the active Kubernetes port-forwarding connection.

**Resolution:**

The Collector port-forward was started again:

```bash
kubectl port-forward \
  -n observability \
  svc/otel-collector \
  4318:4318
```

**Result:**

Application telemetry reached the Collector again.

### Issue 2 — Collector Container Did Not Have a Shell

**Problem:**

An attempt was made to execute a shell inside the Collector container:

```bash
kubectl exec -it deployment/otel-collector \
  -n observability -- sh
```

The command failed with:

```text
exec: "sh": executable file not found in $PATH
```

**Root Cause:**

The Collector container image did not contain the `sh` executable.

Minimal container images commonly omit interactive shell utilities.

**Resolution:**

A temporary BusyBox pod was used for network testing instead of executing shell commands inside the Collector container.

Example:

```bash
kubectl run network-debug \
  -n observability \
  --image=busybox:1.36 \
  --restart=Never \
  --rm -it \
  -- nc -zvw3 \
  data-prepper.observability.svc.cluster.local 21890
```

The same method was used to test port `21891`.

**Result:**

Both Data Prepper native endpoints returned:

```text
open
```

This verified TCP connectivity from within Kubernetes.

### Issue 3 — Collector Export Success Not Yet Proven

**Problem:**

Application traces appeared in the Collector debug exporter, but native OpenSearch trace and metrics indexes remained empty during validation.

**Investigation:**

- Confirmed application traces reached the Collector.
- Confirmed Data Prepper was running.
- Confirmed Data Prepper ports 21890 and 21891 were reachable.
- Checked Collector logs for exporter errors.
- Checked native OpenSearch index document counts.

**Current Status:**

Application-to-Collector delivery is verified.

Data Prepper endpoint connectivity is verified.

Successful export and native ingestion still require separate verification.

## 4.13 Collector Configuration Update Process

The Collector configuration is maintained in:

```text
devops/flux/infrastructure/otel-collector/configmap.yaml
```

This file is the GitOps source of truth for the Collector configuration.

During targeted troubleshooting, the ConfigMap was applied individually rather than applying the entire infrastructure configuration.

Example:

```bash
kubectl apply \
  -f devops/flux/infrastructure/otel-collector/configmap.yaml
```

After configuration changes, the deployment was restarted:

```bash
kubectl rollout restart deployment/otel-collector \
  -n observability
```

Check rollout status:

```bash
kubectl rollout status deployment/otel-collector \
  -n observability
```

**Operational note:** The `tdd-infrastructure` Flux Kustomization remains suspended in this implementation state. Do not resume it without explicit approval.

## 4.14 Collector Security Considerations

The current local configuration uses insecure OTLP connections to Data Prepper.

This is suitable only for the intended local development environment.

For production deployments, review:

- TLS encryption.
- Authentication.
- Network restrictions.
- OTLP receiver exposure.
- Kubernetes Secrets.
- Sensitive information in debug logs.
- Exporter retry and queue settings.
- Collector resource limits and monitoring.

Detailed debug logging should be reduced or disabled where it could expose sensitive application information.

## 4.15 Section Summary

The OpenTelemetry Collector is deployed in Kubernetes and receives application telemetry through an OTLP HTTP receiver on port `4318`.

A batch processor is configured to process incoming telemetry before export.

Three telemetry pipelines are configured:

- Logs pipeline.
- Traces pipeline.
- Metrics pipeline.

The general OTLP exporter forwards telemetry to Data Prepper on port `21893`.

Dedicated exporters forward traces to port `21890` and metrics to port `21891`.

The debug exporter provides visibility into incoming telemetry.

Application trace batches have been verified in Collector logs. Network connectivity to both native Data Prepper endpoints has also been verified.

Successful native ingestion into OpenSearch remains a separate validation task.

---

# 5. Application Instrumentation — Frontend and Backend

## 5.1 Introduction

Application instrumentation is the process of adding telemetry generation capabilities to application code.

The frontend and backend applications generate telemetry that helps developers understand:

- What is happening inside the application.
- Which API requests are being executed.
- How long requests take to complete.
- Which services communicate with each other.
- Where application errors occur.
- Which operations are causing performance issues.

The implementation uses OpenTelemetry to instrument both frontend and backend applications.

Three telemetry signals are important:

| Signal | Purpose | Example |
|---|---|---|
| Logs | Record application events | API request failed |
| Metrics | Measure application performance | API response duration |
| Traces | Follow request execution | Frontend → Backend |

## 5.2 Application Architecture

```mermaid
flowchart TD
    A["React Frontend"]
    B["Node.js Backend"]

    A --> C["Frontend Instrumentation"]
    B --> D["Backend Instrumentation"]

    C --> E["Frontend Logs, Metrics and Traces"]
    D --> F["Backend Logs, Metrics and Traces"]

    E --> G["OpenTelemetry Collector"]
    F --> G

    G --> H["Data Prepper"]
    H --> I["OpenSearch"]

    I --> J["OpenSearch Dashboards"]
```

The frontend and backend have separate instrumentation configurations.

This allows each application to identify itself through service attributes and generate telemetry independently.

## 5.3 Frontend Instrumentation

### 5.3.1 Frontend Technology Stack

The frontend application uses:

- React
- TypeScript
- Vite
- OpenTelemetry SDK
- OpenTelemetry Fetch instrumentation
- OpenTelemetry trace exporter

The frontend instrumentation is maintained in:

```text
frontend/
└── src/
    ├── instrumentation.ts
    ├── App.tsx
    ├── api.ts
    └── ...
```

The `instrumentation.ts` file initializes the frontend OpenTelemetry instrumentation.

### 5.3.2 Frontend Instrumentation Responsibilities

The frontend instrumentation is responsible for:

1. Initializing the OpenTelemetry tracing provider.
2. Configuring the OTLP trace exporter.
3. Configuring context propagation.
4. Instrumenting browser Fetch requests.
5. Generating spans for supported HTTP requests.
6. Exporting traces to the Collector.

### 5.3.3 Frontend OpenTelemetry Components

| Component | Responsibility |
|---|---|
| `WebTracerProvider` | Provides browser-side tracing |
| `OTLPTraceExporter` | Exports trace data |
| `FetchInstrumentation` | Instruments Fetch API requests |
| `ZoneContextManager` | Maintains tracing context |
| `instrumentation.ts` | Initializes instrumentation |

### 5.3.4 Frontend Instrumentation Flow

```mermaid
flowchart TD
    A["React Application"]
    B["instrumentation.ts"]
    C["WebTracerProvider"]
    D["FetchInstrumentation"]
    E["OTLPTraceExporter"]
    F["OpenTelemetry Collector :4318"]

    A --> B
    B --> C
    C --> D
    D --> E
    E --> F
```

### 5.3.5 Frontend Initialization Order

Instrumentation should be initialized before application code makes API requests.

The general initialization sequence is:

1. Load the instrumentation module.
2. Initialize the tracing provider.
3. Register Fetch instrumentation.
4. Configure the OTLP exporter.
5. Start the React application.

A simplified example:

```typescript
// frontend/src/main.tsx

import "./instrumentation";

// Initialize React application after instrumentation.
```

The exact initialization location should match the project's existing Vite entry point.

### 5.3.6 Frontend Collector Endpoint

The frontend environment configuration has used:

```env
VITE_API_URL=http://localhost:4000
```

The application API endpoint and OpenTelemetry Collector endpoint serve different purposes.

| Configuration | Purpose |
|---|---|
| `VITE_API_URL` | Backend API communication |
| OTLP endpoint | Telemetry export to Collector |

For a local development environment, the Collector endpoint is exposed through:

```text
http://localhost:4318
```

For OTLP HTTP traces, the traces export path is:

```text
http://localhost:4318/v1/traces
```

The endpoint must match the actual OTLP exporter configuration.

**Important:** Vite environment variables prefixed with `VITE_` are exposed to browser code. Never place credentials, passwords or private secrets in them.

## 5.4 Backend Instrumentation

### 5.4.1 Backend Technology Stack

The backend application uses:

- Node.js
- Express
- TypeScript
- OpenTelemetry Node SDK
- OTLP exporters
- HTTP instrumentation
- Express instrumentation
- Undici instrumentation

The main instrumentation file is:

```text
backend/
└── src/
    └── instrumentation.ts
```

The application entry point includes:

```text
backend/src/app.ts
```

### 5.4.2 Backend Instrumentation Responsibilities

The backend instrumentation is responsible for:

1. Initializing the Node.js OpenTelemetry SDK.
2. Configuring trace export.
3. Configuring metric export.
4. Configuring HTTP instrumentation.
5. Configuring Express instrumentation.
6. Configuring Undici instrumentation.
7. Identifying the backend service.
8. Exporting telemetry to the Collector.

### 5.4.3 Backend OpenTelemetry Components

| Component | Responsibility |
|---|---|
| `NodeSDK` | Initializes OpenTelemetry in Node.js |
| `OTLPTraceExporter` | Exports trace data |
| `OTLPMetricExporter` | Exports metric data |
| `PeriodicExportingMetricReader` | Periodically exports metrics |
| `HttpInstrumentation` | Instruments HTTP operations |
| `ExpressInstrumentation` | Instruments Express requests |
| `UndiciInstrumentation` | Instruments Undici HTTP operations |

### 5.4.4 Backend Instrumentation Architecture

```mermaid
flowchart TD
    A["Node.js Application"]
    B["instrumentation.ts"]
    C["NodeSDK"]

    C --> D["HTTP Instrumentation"]
    C --> E["Express Instrumentation"]
    C --> F["Undici Instrumentation"]

    D --> G["Trace Provider"]
    E --> G
    F --> G

    G --> H["OTLP Trace Exporter"]
    C --> I["OTLP Metric Exporter"]

    H --> J["OpenTelemetry Collector"]
    I --> J
```

### 5.4.5 Backend Initialization

OpenTelemetry instrumentation should be initialized before Express and other instrumented modules are loaded.

A simplified example:

```typescript
// backend/src/app.ts

import "./instrumentation";

// Load application modules after instrumentation.
```

The actual import structure must be checked against the backend entry point and build configuration.

This ordering is important because automatic instrumentation needs to patch supported modules before they are initialized.

### 5.4.6 Backend Service Identification

The backend service has been identified as:

```text
tdd-backend
```

The service name is important because it allows OpenSearch and the tracing pipeline to distinguish backend spans from frontend spans.

The service name can be configured through:

```env
OTEL_SERVICE_NAME=tdd-backend
```

Other service attributes may include:

- Service version.
- Deployment environment.
- Host information.
- Runtime information.

Avoid placing secrets or personally identifiable information in resource attributes.

## 5.5 Frontend API Logging

Frontend API communication is an important location for application-level logging.

The project includes:

```text
frontend/src/api.ts
```

This file is an appropriate central location for logging API request activity when requests are routed through a shared API client.

### Recommended Events

| Event | Log Level | Purpose |
|---|---|---|
| API request started | INFO | Request initiated |
| API request completed | INFO | Request completed |
| API request failed | ERROR | Request failure |
| API response delayed | WARN | Slow response |
| Authentication failure | WARN | Authentication issue |

### Recommended Logging Structure

```typescript
// Example: frontend/src/api.ts

interface ApiLog {
  event: string;
  method?: string;
  endpoint?: string;
  statusCode?: number;
  durationMs?: number;
  error?: string;
}

function logApiEvent(data: ApiLog): void {
  console.info(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      service: "tdd-frontend",
      ...data,
    })
  );
}
```

This example creates structured console output.

It is a logging format example, not an existing verified implementation.

### Request Lifecycle

A request lifecycle should capture:

1. Request initiation.
2. Request method.
3. Request endpoint.
4. Request completion.
5. HTTP status code.
6. Request duration.
7. Failure details, when applicable.

Example event:

```json
{
  "timestamp": "2026-12-04T10:00:00.000Z",
  "service": "tdd-frontend",
  "event": "api.request.completed",
  "method": "GET",
  "endpoint": "/api/challenges",
  "statusCode": 200,
  "durationMs": 76
}
```

Use sanitized endpoint paths. Do not include access tokens, passwords or sensitive query parameters.

## 5.6 Backend API Logging

Backend API logging should capture incoming requests and their execution results.

The main application entry point is:

```text
backend/src/app.ts
```

This is an appropriate place to configure shared Express middleware.

### Recommended Logging Locations

| File / Layer | Recommended Logging |
|---|---|
| `backend/src/app.ts` | Incoming HTTP requests and global errors |
| Route files | Route-level events |
| Controller files | Request validation and business operation results |
| Service files | Important business operations |
| Database layer | Database operation failures and duration |
| Error middleware | Unhandled application errors |

The actual route and service filenames should be mapped from the current repository structure.

### Recommended Express Request Logging

```typescript
import type { Request, Response, NextFunction } from "express";

export function requestLogger(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const start = Date.now();

  res.on("finish", () => {
    const durationMs = Date.now() - start;

    console.info(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        service: "tdd-backend",
        event: "http.request.completed",
        method: req.method,
        endpoint: req.path,
        statusCode: res.statusCode,
        durationMs,
      })
    );
  });

  next();
}
```

This middleware records the completed HTTP response.

Register it before the application routes so that it can observe their responses.

### Example Express Middleware Registration

```typescript
// backend/src/app.ts

app.use(requestLogger);

// Register application routes after the logger.
```

The exact middleware order should be adjusted to match the current Express application.

## 5.7 Application Error Logging

Errors should be logged at the point where useful context is available.

Examples include:

- Invalid request payload.
- Authentication failure.
- Authorization failure.
- Database connection error.
- External service failure.
- Unexpected exception.
- Internal server error.

### Recommended Error Log Structure

```json
{
  "timestamp": "2026-12-04T10:00:00.000Z",
  "service": "tdd-backend",
  "level": "ERROR",
  "event": "api.request.failed",
  "method": "POST",
  "endpoint": "/api/challenges",
  "statusCode": 500,
  "error": {
    "name": "InternalServerError",
    "message": "Request processing failed"
  }
}
```

Avoid recording full request bodies, credentials, authorization headers or sensitive user information.

### Error Logging Best Practices

1. Record the event name.
2. Record the service name.
3. Record the error category.
4. Record the HTTP status code.
5. Record a safe error message.
6. Include trace correlation information when available.
7. Avoid duplicate error logging at every layer.
8. Preserve the original exception for debugging without exposing sensitive details.

## 5.8 Logging Levels

A consistent logging-level convention should be followed.

| Level | Usage | Example |
|---|---|---|
| DEBUG | Detailed diagnostic information | Internal processing details |
| INFO | Normal application events | API request completed |
| WARN | Unexpected but recoverable conditions | Slow API response |
| ERROR | Failed operations | Database operation failed |
| FATAL | Application cannot continue | Critical startup failure |

The application should use consistent log levels across frontend and backend.

For production, DEBUG-level logs should generally be restricted to controlled troubleshooting.

## 5.9 Distributed Tracing

Distributed tracing follows a request as it travels through application components.

For example:

```text
tdd-frontend → tdd-backend
```

A trace contains one or more spans.

### Trace

A trace represents the complete execution of a request.

### Span

A span represents an individual operation within a trace.

### Parent Span

A parent span identifies the operation that initiated another span.

### Child Span

A child span represents a nested operation.

### Example Request Flow

```mermaid
flowchart TD
    A["Frontend API Request"]
    B["Frontend HTTP Span"]
    C["Backend HTTP Span"]
    D["Backend Service Operation"]
    E["Database Operation"]

    A --> B
    B --> C
    C --> D
    D --> E
```

This example represents the intended distributed request flow. Database spans will exist only if database instrumentation or manual spans are implemented.

## 5.10 Trace ID and Span ID

Trace IDs and span IDs are important for correlating telemetry.

| Identifier | Purpose |
|---|---|
| Trace ID | Identifies the complete distributed trace |
| Span ID | Identifies an individual operation |
| Parent Span ID | Identifies the parent operation |

When logging an error associated with a trace, include the trace and span identifiers when available.

Example:

```json
{
  "service": "tdd-backend",
  "event": "api.request.failed",
  "trace_id": "TRACE_ID",
  "span_id": "SPAN_ID",
  "level": "ERROR",
  "statusCode": 500
}
```

The example identifiers are placeholders, not actual trace IDs.

### Why Trace Correlation Matters

Suppose an API request fails.

With correlated logs and traces, developers can:

1. Search for the error log.
2. Identify its trace ID.
3. Locate the corresponding trace.
4. Inspect the backend spans.
5. Identify the operation that failed.
6. Understand the execution path.

This provides more useful debugging information than isolated console messages.

## 5.11 Application Metrics

Metrics provide numerical information about application behavior.

The implementation includes frontend API metrics.

Previously observed metric names include:

```text
tdd.frontend.api.requests
tdd.frontend.api.request.duration
```

The frontend smoke test also produced telemetry for API request counts and request duration.

### Recommended Application Metrics

| Metric | Type | Purpose |
|---|---|---|
| API request count | Counter | Total API requests |
| API request duration | Histogram | API latency |
| API error count | Counter | Failed requests |
| Active requests | UpDownCounter | Concurrent operations |
| Operation duration | Histogram | Business operation latency |

These are recommended metrics. Do not assume every metric has already been implemented.

### Metric Naming Convention

Use names that are:

- Consistent.
- Descriptive.
- Lowercase where appropriate.
- Unit-aware.
- Independent of user-specific values.

Examples:

```text
tdd.frontend.api.requests
tdd.frontend.api.request.duration
tdd.backend.api.requests
tdd.backend.api.request.duration
tdd.backend.errors
```

Avoid putting user IDs, email addresses, request IDs or other unbounded values into metric labels.

## 5.12 Where to Add Logs in the Application

The following table provides the recommended logging placement.

### Frontend

| File | What to Log |
|---|---|
| `frontend/src/instrumentation.ts` | Instrumentation initialization failures |
| `frontend/src/main.tsx` | Application startup failures |
| `frontend/src/App.tsx` | Application-level errors and important lifecycle events |
| `frontend/src/api.ts` | API request start, completion, duration and errors |
| React error boundaries | Component rendering failures |
| Authentication modules | Login/logout outcomes without credentials |
| Feature components | Important user-triggered operations |

### Backend

| File | What to Log |
|---|---|
| `backend/src/instrumentation.ts` | SDK initialization failures |
| `backend/src/app.ts` | Server startup, middleware and global errors |
| Route files | Incoming route-level operations |
| Controller files | Validation and operation outcomes |
| Service files | Business operation start, completion and failure |
| Database modules | Query failures and latency |
| Error middleware | Centralized error handling |

**Important:** This is a recommended placement map based on the known project files and application architecture. Exact route, controller and database filenames must be confirmed from the repository.

## 5.13 Console Logging vs OpenTelemetry Logs

This distinction is important.

A statement such as:

```typescript
console.log("API request completed");
```

writes a message to the application console.

It does not automatically guarantee that the message reaches OpenSearch.

There are different ways to collect application logs.

### Method 1 — Structured Console Logs

Applications write structured logs to stdout or stderr.

Example:

```typescript
console.info(
  JSON.stringify({
    service: "tdd-backend",
    event: "api.request.completed",
    statusCode: 200,
  })
);
```

These logs require a collection mechanism, such as a Kubernetes log collector or a configured file/stdout ingestion pipeline.

The current Collector configuration described in this project uses an OTLP receiver. A separate stdout/file collection mechanism must not be assumed.

### Method 2 — OpenTelemetry Logs SDK

Applications use an OpenTelemetry Logs SDK and an OTLP log exporter.

The logs can then be sent to the Collector through the OTLP logs endpoint.

For OTLP HTTP:

```text
http://localhost:4318/v1/logs
```

This requires explicit SDK and exporter configuration.

### Method 3 — Log Collection Agent

A separate agent can collect container stdout/stderr logs and forward them to the observability pipeline.

Examples of possible collection approaches include Fluent Bit or an OpenTelemetry Collector filelog receiver.

These are alternative approaches and are not confirmed as deployed in the current implementation.

## 5.14 Recommended Application Logging Architecture

```mermaid
flowchart TD
    A["Frontend Application"]
    B["Backend Application"]

    A --> C["Frontend Structured Logs"]
    A --> D["Frontend Traces and Metrics"]

    B --> E["Backend Structured Logs"]
    B --> F["Backend Traces and Metrics"]

    C --> G["Configured Log Export Path"]
    E --> G

    D --> H["OTLP Collector"]
    F --> H
    G --> H

    H --> I["Data Prepper"]
    I --> J["OpenSearch"]

    J --> K["OpenSearch Dashboards"]
```

The configured log export path must be implemented explicitly. Structured console output alone is not sufficient for OTLP ingestion.

## 5.15 Sensitive Information and Security

Application logs must not expose sensitive information.

Never log:

- Passwords.
- Access tokens.
- Refresh tokens.
- Authorization headers.
- API secrets.
- Private keys.
- Full payment information.
- Sensitive personal information.

Instead, log safe operational details.

For example:

```json
{
  "event": "authentication.failed",
  "service": "tdd-backend",
  "reason": "invalid_credentials",
  "statusCode": 401
}
```

Do not include the supplied password or authentication token.

Also review:

- Log retention.
- Access controls.
- Debug logging in production.
- Trace attribute sanitization.
- Metric cardinality.
- Sensitive request and response headers.

## 5.16 Application Instrumentation Verification

### Verify Frontend Build

```bash
npm run build --workspace frontend
```

Use the actual workspace name and script available in the project.

### Verify Backend Tests

```bash
npm run test --workspace backend
```

The backend Vitest test suite was previously executed successfully during project development.

### Verify Backend Health Endpoint

```bash
curl -i http://localhost:4000/api/health
```

Expected successful response:

```json
{
  "status": "ok"
}
```

### Verify Backend API

```bash
curl -i http://localhost:4000/api/challenges
```

### Verify Collector Logs

```bash
kubectl logs deployment/otel-collector \
  -n observability \
  --since=10m
```

Check for trace and metric batches from the application.

### Verify OpenSearch Custom Indexes

```bash
curl -sS \
  'http://localhost:19200/_cat/indices?v' \
  | grep -Ei 'otel-logs|otel-traces|otel-metrics'
```

### Verify Trace Documents

```bash
curl -sS \
  'http://localhost:19200/otel-traces-*/_count?pretty'
```

### Verify Metrics Documents

```bash
curl -sS \
  'http://localhost:19200/otel-metrics-*/_count?pretty'
```

These commands verify document counts in the custom indexes. They do not independently prove that every native OpenSearch analytics pipeline is working.

## 5.17 Application Logging Implementation Checklist

### Frontend

- [ ] Initialize OpenTelemetry before application requests.
- [ ] Configure the OTLP trace exporter.
- [ ] Configure Fetch instrumentation.
- [ ] Configure service identification.
- [ ] Add structured API lifecycle logs.
- [ ] Add API error logging.
- [ ] Add React error boundary logging.
- [ ] Avoid sensitive information in browser logs.
- [ ] Verify frontend traces reach the Collector.

### Backend

- [ ] Initialize OpenTelemetry before Express imports.
- [ ] Configure NodeSDK.
- [ ] Configure HTTP instrumentation.
- [ ] Configure Express instrumentation.
- [ ] Configure Undici instrumentation.
- [ ] Configure OTLP trace export.
- [ ] Configure OTLP metrics export.
- [ ] Add centralized request logging.
- [ ] Add global error logging.
- [ ] Add business-operation logs.
- [ ] Add trace and span correlation.
- [ ] Verify backend telemetry reaches the Collector.

### End-to-End

- [ ] Verify application telemetry reaches the Collector.
- [ ] Verify Collector export to Data Prepper.
- [ ] Verify Data Prepper processing.
- [ ] Verify documents are stored in OpenSearch.
- [ ] Verify logs, metrics and traces in Dashboards.

## 5.18 Section Summary

The frontend and backend applications use OpenTelemetry instrumentation to generate observability data.

The frontend uses browser tracing components, including `WebTracerProvider`, `FetchInstrumentation` and `OTLPTraceExporter`.

The backend uses `NodeSDK`, HTTP instrumentation, Express instrumentation, Undici instrumentation and OTLP exporters.

Application-level logging should be implemented in shared API clients, Express middleware, controllers, services and centralized error-handling layers.

Structured console logs and OTLP logs are separate collection approaches. Logs must be explicitly exported or collected before they can be stored in OpenSearch.

Distributed tracing enables frontend and backend operations to be correlated through trace IDs and span IDs.

---

# 6. OpenSearch Dashboards — Visualization and Dashboard Implementation

## 6.1 Introduction

OpenSearch Dashboards is the visualization and exploration interface used with OpenSearch.

It provides a graphical interface for searching, analyzing and visualizing telemetry stored in OpenSearch indexes.

In this implementation, OpenSearch Dashboards is used to explore:

- Application logs.
- Distributed traces.
- Application metrics.
- Service connectivity relationships.
- Application request activity.
- API latency.
- Service-level telemetry.

The new Dashboards deployment is configured to connect with the new OpenSearch 3.x instance.

## 6.2 Deployment Information

| Property | Value |
|---|---|
| Component | OpenSearch Dashboards |
| Kubernetes Deployment | `opensearch-dashboards-v3` |
| Namespace | `observability` |
| Container Image | `opensearchproject/opensearch-dashboards:3.10.0` |
| Local Access | `http://localhost:15601` |
| Backend | OpenSearch 3.10.1 |

The deployment runs inside the Kind Kubernetes cluster.

The local interface is accessed through port forwarding.

```bash
kubectl port-forward \
  -n observability \
  svc/<dashboards-service-name> \
  15601:5601
```

Replace `<dashboards-service-name>` with the actual Kubernetes Service name.

## 6.3 Dashboard Architecture

```mermaid
flowchart TD
    A["OpenSearch 3.10.1"]
    B["OpenSearch Indexes"]
    C["OpenSearch Dashboards 3.x"]

    A --> B
    B --> C

    C --> D["Discover"]
    C --> E["Data Views"]
    C --> F["Visualizations"]
    C --> G["Dashboards"]

    G --> H["Logs Analysis"]
    G --> I["Metrics Analysis"]
    G --> J["Trace Analysis"]
    G --> K["Service Connectivity Graph"]
```

OpenSearch stores telemetry, while Dashboards provides the interface for exploring and presenting it.

## 6.4 Connecting OpenSearch Dashboards to OpenSearch

OpenSearch Dashboards requires a valid OpenSearch endpoint.

The new Dashboards deployment must connect to the OpenSearch 3.x service inside Kubernetes.

The internal connection generally follows this format:

```text
http://opensearch-v3.observability.svc.cluster.local:<service-port>
```

The actual endpoint and authentication settings must be verified in the Dashboards deployment configuration.

The local browser interface is:

```text
http://localhost:15601
```

This local address is provided through Kubernetes port forwarding.

## 6.5 Data Views and Index Patterns

Data Views allow OpenSearch Dashboards to work with matching OpenSearch indexes.

For example, a Data View can match all daily application log indexes.

The implementation uses the following index patterns.

| Data View | Index Pattern | Purpose |
|---|---|---|
| Application Logs | `otel-logs-*` | Search application logs |
| Application Traces | `otel-traces-*` | Explore trace documents |
| Application Metrics | `otel-metrics-*` | Explore metric documents |
| Service Connectivity | `otel-service-edges` | Explore service relationships |

Native analytics indexes are separate:

| Data | Index Pattern |
|---|---|
| Native spans | `otel-v1-apm-span-*` |
| Native service map | `otel-v1-apm-service-map` |
| Native metrics | `otel_metrics` |

The native index patterns should be configured as separate Data Views when their documents and mappings are ready for exploration.

**Important:** Creating a Data View does not create telemetry data. It only provides a way for Dashboards to query matching indexes.

## 6.6 Discover — Exploring Application Telemetry

Discover is used to search and inspect individual documents stored in OpenSearch.

It is useful for debugging application behavior and verifying telemetry ingestion.

### Logs Investigation

Select the application logs Data View:

```text
otel-logs-*
```

Useful fields include:

- Timestamp.
- Service name.
- Log level.
- Message.
- Event name.
- HTTP status code.
- Trace ID, if available.

Example search:

```text
service.name: "tdd-backend"
```

To find error records:

```text
level: "ERROR"
```

The actual searchable field names depend on the document mappings and stored data.

### Traces Investigation

Select:

```text
otel-traces-*
```

Useful fields include:

- `traceId`
- `spanId`
- `parentSpanId`
- `durationInNanos`
- `startTime`
- `endTime`
- `resource.attributes`
- `instrumentationScope.name`

These fields were observed in the custom trace documents during implementation.

Example investigation:

1. Open Discover.
2. Select the traces Data View.
3. Select an appropriate time range.
4. Search for the service name.
5. Inspect the trace ID.
6. Open the corresponding document.
7. Review span attributes and timing information.

### Metrics Investigation

Select:

```text
otel-metrics-*
```

Useful information includes:

- Metric name.
- Metric value.
- Timestamp.
- Service attributes.
- Metric type.
- Resource attributes.

The exact field names depend on the stored metric document structure.

## 6.7 Existing Custom Visualizations

Several visualizations were created during the observability implementation.

The main objective was to understand application activity and service relationships.

### 1. Trace Service Distribution

**Visualization type:** Data Table

Purpose:

- Display trace service distribution.
- Understand which services are generating trace data.
- Compare service-level trace activity.

This visualization supports investigation of the services represented in the trace index.

### 2. Backend Request Activity

Purpose:

- Display backend request activity.
- Understand API request patterns.
- Analyze incoming backend operations.

### 3. Frontend API Latency Telemetry

Purpose:

- Display frontend API latency information.
- Understand request duration.
- Identify slow API operations.

### 4. TDD Error Logs Over Time

Purpose:

- Analyze application errors over time.
- Identify periods with increased errors.
- Investigate error patterns.

This visualization was previously edited or removed during dashboard work. It should not be treated as a currently saved visualization without checking the Dashboards interface.

## 6.8 Dynamic Service Connectivity Dashboard

A major objective of this implementation is to visualize communication between application services.

Instead of focusing only on individual metric charts, the dashboard should clearly represent service relationships.

For example:

```text
tdd-frontend
      |
      | HTTP Request
      v
tdd-backend
```

The intended visualization should support future services without requiring a completely new dashboard design.

### Connectivity Data Architecture

```mermaid
flowchart TD
    A["Frontend Application"]
    B["Backend Application"]

    A --> C["OpenTelemetry Traces"]
    B --> C

    C --> D["Collector"]
    D --> E["Data Prepper"]
    E --> F["OpenSearch Trace Index"]

    F --> G["Service Relationship Processing"]
    G --> H["otel-service-edges"]

    H --> I["TDD Dynamic Service Connectivity Graph"]
```

This diagram describes the intended connectivity data flow. The custom service-edge generation and dashboard visualization are separate from native OpenSearch service-map ingestion.

### Custom Connectivity Index

The custom connectivity index is:

```text
otel-service-edges
```

The index contained 29 documents during the earlier implementation validation.

This confirms that the custom index had existing records at that point.

### Connectivity Graph

The saved dashboard visualization is:

```text
TDD Dynamic Service Connectivity Graph
```

Its purpose is to display service relationships, such as:

```text
tdd-frontend → tdd-backend
```

The graph is intended to be dynamic so that additional services can be represented as the application expands.

## 6.9 Service Connectivity Data Generation

A custom script exists in the project:

```text
scripts/generate-service-edges.js
```

This script is associated with the custom service-edge generation workflow.

The generated records are stored in:

```text
otel-service-edges
```

The exact transformation logic, source index, edge schema and execution frequency should be documented after reviewing the current script.

A service connectivity document should ideally represent:

- Source service.
- Destination service.
- Relationship or protocol.
- Request count.
- Error count, where available.
- Time window.
- Other relevant relationship attributes.

These are recommended data fields, not a claim that all of them are already present in the existing index.

### Example Service Relationship

```json
{
  "source": "tdd-frontend",
  "target": "tdd-backend",
  "relationship": "HTTP",
  "request_count": 1
}
```

This is an illustrative example, not a verified document copied from the existing index.

## 6.10 Logs, Metrics and Traces in One Dashboard

The main dashboard objective is to provide a consolidated observability view.

The dashboard should help developers understand:

1. Which services are communicating?
2. How many requests are being generated?
3. How long requests are taking?
4. Are application errors occurring?
5. Which service is producing the telemetry?
6. Can a trace be inspected for a failed request?
7. Are the telemetry pipelines receiving data?

### Recommended Dashboard Layout

```mermaid
flowchart TD
    A["TDD Observability Dashboard"]

    A --> B["Service Connectivity"]
    A --> C["Request Activity"]
    A --> D["API Latency"]
    A --> E["Application Errors"]
    A --> F["Trace Distribution"]
    A --> G["Metrics Overview"]

    B --> H["Frontend to Backend Relationships"]
    C --> I["Request Counts"]
    D --> J["Response Duration"]
    E --> K["Error Trends"]
    F --> L["Service Trace Activity"]
    G --> M["Application Performance"]
```

The connectivity graph should remain a prominent part of the dashboard.

Supporting charts should be added only when they provide useful information for understanding application connectivity and performance.

## 6.11 Recommended Dashboard Filters

Useful dashboard filters include:

| Filter | Purpose |
|---|---|
| Time Range | Select the telemetry time window |
| Service Name | Filter a specific service |
| Environment | Separate development and production data |
| Log Level | Find warnings and errors |
| HTTP Status Code | Investigate failed requests |
| Trace ID | Inspect a particular request |
| Endpoint | Analyze API-level behavior |

Filters must use fields that actually exist in the selected Data View.

## 6.12 Dashboard Troubleshooting

### Issue 1 — Visualization Duplication Warning

**Problem:**

While saving a visualization, OpenSearch Dashboards displayed a warning related to an existing visualization with the same title.

**Root Cause:**

A visualization with the same title already existed.

**Resolution:**

Review the existing saved visualization before creating another one.

Use a different title only when the new visualization serves a genuinely different purpose.

### Issue 2 — Empty Native Trace Analytics Views

**Problem:**

Native trace analytics indexes existed, but their document counts were zero during the earlier validation.

**Root Cause:**

Index creation and pipeline startup do not prove that trace documents are being ingested.

**Investigation:**

- Verified Collector debug trace output.
- Verified Data Prepper port 21890 connectivity.
- Checked native trace index document counts.

**Current Status:**

Native trace analytics ingestion remains under verification.

The custom trace index and native trace analytics indexes must be treated separately.

### Issue 3 — Dashboard Does Not Show Expected Data

**Possible Causes:**

- Incorrect Data View.
- Incorrect time range.
- No documents in the selected index.
- Field mapping differences.
- Incorrect timestamp field.
- Data ingestion delay.

**Troubleshooting:**

1. Check the selected Data View.
2. Confirm the time range.
3. Check the index document count.
4. Inspect documents through Discover.
5. Confirm the timestamp field.
6. Verify that the dashboard panels use existing field names.

## 6.13 Dashboard Verification Commands

### Check Custom Indexes

```bash
curl -sS \
  'http://localhost:19200/_cat/indices?v' \
  | grep -Ei 'otel-service-edges|otel-logs|otel-traces|otel-metrics'
```

### Check Service Edge Document Count

```bash
curl -sS \
  'http://localhost:19200/otel-service-edges/_count?pretty'
```

### Check Custom Trace Document Count

```bash
curl -sS \
  'http://localhost:19200/otel-traces-*/_count?pretty'
```

### Check Custom Metrics Document Count

```bash
curl -sS \
  'http://localhost:19200/otel-metrics-*/_count?pretty'
```

### Check Native Trace Document Count

```bash
curl -sS \
  'http://localhost:19200/otel-v1-apm-span-*/_count?pretty'
```

### Check Native Service Map Document Count

```bash
curl -sS \
  'http://localhost:19200/otel-v1-apm-service-map/_count?pretty'
```

These queries provide document counts and help distinguish populated custom indexes from empty native analytics indexes.

## 6.14 Dashboard Design Guidelines

The following design principles should be followed:

1. Keep the service connectivity graph visible.
2. Display frontend and backend relationships clearly.
3. Show logs, metrics and traces together where possible.
4. Avoid creating unnecessary duplicate visualizations.
5. Use consistent service names.
6. Use meaningful visualization titles.
7. Apply appropriate time filters.
8. Use trace IDs to correlate logs and traces where available.
9. Ensure all visualizations use the correct Data View.
10. Keep the dashboard expandable for future services.

## 6.15 Section Summary

OpenSearch Dashboards 3.x is deployed alongside OpenSearch 3.10.1.

It is used to explore custom logs, traces, metrics and service connectivity data.

The implementation includes custom visualizations for trace service distribution, backend request activity and frontend API latency.

The custom `otel-service-edges` index supports the dynamic service connectivity graph named `TDD Dynamic Service Connectivity Graph`.

The primary dashboard goal is to present service relationships and telemetry together rather than creating a large collection of unrelated graphs.

Native OpenSearch trace analytics indexes remain subject to ingestion validation.

---

# 7. Dynamic Service Connectivity — Architecture and Implementation

## 7.1 Introduction

The Dynamic Service Connectivity feature is designed to visualize communication relationships between different application services.

Traditional observability dashboards often display separate charts for logs, metrics and traces.

However, understanding how services communicate with each other is equally important.

The objective of this implementation is to provide a visual representation of service-to-service communication.

For example:

```text
tdd-frontend
     |
     | HTTP Request
     v
tdd-backend
```

The connectivity visualization is designed to support additional services as the application architecture expands.

## 7.2 Project Objective

The main objectives are:

- Identify application services.
- Visualize communication between services.
- Represent source and destination services.
- Display frontend-to-backend relationships.
- Use telemetry data to support service relationship analysis.
- Maintain a dynamic connectivity graph.
- Support future microservices without redesigning the entire dashboard.
- Combine connectivity information with logs, metrics and traces.

## 7.3 Connectivity Architecture

```mermaid
flowchart TD
    A["tdd-frontend"]
    B["tdd-backend"]

    A -->|"HTTP Request"| B

    A --> C["OpenTelemetry Instrumentation"]
    B --> D["OpenTelemetry Instrumentation"]

    C --> E["OpenTelemetry Collector"]
    D --> E

    E --> F["Data Prepper"]
    F --> G["OpenSearch"]

    G --> H["Service Connectivity Data"]
    H --> I["otel-service-edges"]

    I --> J["TDD Dynamic Service Connectivity Graph"]
```

This represents the intended telemetry-based connectivity architecture.

The custom service-edge index and native OpenSearch service-map index are separate implementations.

## 7.4 Service Connectivity Data Model

A service relationship can be represented as a directed edge.

An edge describes communication from one service to another.

For example:

```text
Source Service: tdd-frontend
Destination Service: tdd-backend
Relationship: HTTP
```

The graph contains two major types of elements:

### Nodes

Nodes represent individual application services.

Examples:

- `tdd-frontend`
- `tdd-backend`
- Future application services.

### Edges

Edges represent communication between services.

Example:

```text
tdd-frontend → tdd-backend
```

A directed edge is useful because it identifies which service initiated communication and which service received it.

## 7.5 Custom Service Connectivity Index

The custom OpenSearch index is:

```text
otel-service-edges
```

Its purpose is to store service connectivity relationship records for the custom visualization.

During previous implementation validation, the index contained:

```text
Document Count: 29
```

This confirms that the index had 29 documents at that point in time. It does not establish that all documents represented unique service relationships.

### Verify the Index

```bash
curl -sS \
  'http://localhost:19200/otel-service-edges/_count?pretty'
```

### Inspect Index Mapping

```bash
curl -sS \
  'http://localhost:19200/otel-service-edges/_mapping?pretty'
```

### Inspect Sample Documents

```bash
curl -sS \
  'http://localhost:19200/otel-service-edges/_search?pretty&size=5'
```

These commands help identify the actual document structure and field names.

## 7.6 Service Edge Data Structure

A service connectivity record generally needs to identify the source and destination services.

An illustrative record:

```json
{
  "source": "tdd-frontend",
  "target": "tdd-backend",
  "relationship": "HTTP",
  "request_count": 1
}
```

This is an example of a possible graph record, not a verified copy of the current OpenSearch document.

Recommended additional attributes include:

| Field | Purpose |
|---|---|
| `source` | Initiating service |
| `target` | Receiving service |
| `relationship` | Communication type |
| `request_count` | Number of requests |
| `error_count` | Failed request count |
| `timestamp` | Observation time |
| `duration` | Request duration |
| `environment` | Deployment environment |

The actual schema must be documented using the mapping and sample documents from `otel-service-edges`.

## 7.7 Service Edge Generation Script

The project contains a custom script:

```text
scripts/generate-service-edges.js
```

This script is associated with the custom service-edge generation workflow.

Its exact implementation should be reviewed before documenting its detailed behavior.

The following items need to be verified directly from the script:

1. Which source index or indexes it reads.
2. How it identifies service names.
3. How it identifies source and destination services.
4. How it constructs edge documents.
5. How it handles duplicate relationships.
6. How it writes records into OpenSearch.
7. Whether it supports incremental updates.
8. Whether it runs manually or through automation.

### Inspect the Script

```bash
cat scripts/generate-service-edges.js
```

### Search for OpenSearch Index References

```bash
grep -nEi \
  'otel-service-edges|index|search|bulk|source|target|service.name' \
  scripts/generate-service-edges.js
```

### Check Script References

```bash
grep -Rni \
  'generate-service-edges' \
  package.json scripts devops \
  --exclude-dir=node_modules
```

These checks identify the script's actual data source, execution method and indexing behavior.

## 7.8 Trace-Based Service Relationships

Distributed traces can provide information about communication between application services.

A trace can contain:

- Trace ID.
- Span ID.
- Parent Span ID.
- Service name.
- HTTP method.
- HTTP status code.
- Request URL.
- Span duration.

Previously observed trace documents included fields such as:

```text
traceId
spanId
parentSpanId
durationInNanos
startTime
endTime
```

Resource attributes also contained:

```text
service.name
```

These fields can help identify service operations and correlate related spans.

### Example Communication Flow

```mermaid
sequenceDiagram
    participant FE as tdd-frontend
    participant BE as tdd-backend
    participant OTEL as OpenTelemetry Collector
    participant DP as Data Prepper
    participant OS as OpenSearch

    FE->>BE: HTTP API Request
    FE->>OTEL: Frontend Telemetry
    BE->>OTEL: Backend Telemetry
    OTEL->>DP: OTLP Export
    DP->>OS: Processed Telemetry
```

This illustrates the intended telemetry flow. It does not establish that every request currently produces a complete correlated distributed trace.

## 7.9 Native Service Map vs Custom Connectivity Graph

There are two separate service relationship approaches in this implementation.

### Custom Connectivity Graph

| Property | Value |
|---|---|
| Index | `otel-service-edges` |
| Visualization | `TDD Dynamic Service Connectivity Graph` |
| Purpose | Custom service connectivity representation |
| Existing document count | 29 in earlier validation |

### Native OpenSearch Service Map

| Property | Value |
|---|---|
| Index | `otel-v1-apm-service-map` |
| Purpose | Native trace analytics service map |
| Ingestion status | Pending verification |

These two approaches should not be treated as interchangeable.

The custom graph can contain manually or programmatically generated edge records, while the native service map depends on successful native trace analytics processing.

## 7.10 Dynamic Graph Visualization

The saved custom visualization is:

```text
TDD Dynamic Service Connectivity Graph
```

Its objective is to represent services as nodes and communication relationships as edges.

### Conceptual Graph

```mermaid
flowchart LR
    A["tdd-frontend"]
    B["tdd-backend"]
    C["Future Service A"]
    D["Future Service B"]

    A --> B
    B --> C
    C --> D
```

This is a conceptual example showing how the architecture could expand. Future services are illustrative, not existing deployed services.

### Recommended Graph Information

Each service node should ideally provide:

- Service name.
- Request activity.
- Error activity.
- Performance information.

Each relationship should ideally provide:

- Source service.
- Destination service.
- Request count.
- Communication type.
- Error count.
- Latency information.

Only fields available in the actual graph data should be displayed.

## 7.11 Adding Future Services

The connectivity architecture should be expandable.

For example, if additional backend services are introduced:

```text
tdd-frontend
      |
      v
tdd-backend
      |
      +----> tdd-auth-service
      |
      +----> tdd-payment-service
      |
      +----> tdd-notification-service
```

Each new service should:

1. Have a unique OpenTelemetry service name.
2. Generate appropriate telemetry.
3. Export telemetry through the configured Collector.
4. Include sufficient service relationship information.
5. Be represented in the service-edge data when a relationship is identified.
6. Appear in the connectivity visualization after the corresponding data is indexed and refreshed.

The graph should be driven by service data rather than hardcoded service names wherever possible.

## 7.12 Connectivity Verification

### Step 1 — Check the Custom Index

```bash
curl -sS \
  'http://localhost:19200/_cat/indices?v' \
  | grep otel-service-edges
```

### Step 2 — Check Document Count

```bash
curl -sS \
  'http://localhost:19200/otel-service-edges/_count?pretty'
```

### Step 3 — Inspect Edge Documents

```bash
curl -sS \
  'http://localhost:19200/otel-service-edges/_search?pretty&size=10'
```

### Step 4 — Check Trace Index

```bash
curl -sS \
  'http://localhost:19200/otel-traces-*/_count?pretty'
```

### Step 5 — Inspect Trace Service Attributes

```bash
curl -sS \
  'http://localhost:19200/otel-traces-*/_search?pretty&size=2'
```

Review the resource attributes and identify the actual service names.

### Step 6 — Check Native Service Map Index

```bash
curl -sS \
  'http://localhost:19200/otel-v1-apm-service-map/_count?pretty'
```

This distinguishes custom connectivity data from native service map ingestion.

## 7.13 Troubleshooting

### Issue 1 — Custom Connectivity Index and Native Service Map Are Different

**Problem:**

The custom graph index contains documents, but the native OpenSearch service map index may remain empty.

**Root Cause:**

The custom connectivity workflow and native trace analytics pipeline have separate data-generation and ingestion paths.

**Resolution:**

Validate both independently.

Do not use the custom index document count as proof of native service-map ingestion.

### Issue 2 — Missing Service Relationships

**Possible Causes:**

- Missing service names.
- Missing trace context.
- Incomplete trace ingestion.
- Incorrect edge-generation logic.
- Missing source or destination fields.
- Incorrect Data View or graph field configuration.

**Troubleshooting:**

1. Inspect the raw trace documents.
2. Confirm service attributes.
3. Inspect the custom script.
4. Inspect the edge index mapping.
5. Inspect sample edge documents.
6. Verify the graph's source and destination fields.

### Issue 3 — Duplicate Service Relationships

**Possible Causes:**

- Repeated generation of edge records.
- No deterministic edge identifier.
- No deduplication logic.
- Repeated indexing without update semantics.

**Recommended Resolution:**

Use a stable identifier for each relationship, based on the actual relationship dimensions required by the graph.

The precise deduplication method must be selected after reviewing the existing script and index schema.

## 7.14 Design and Maintenance Guidelines

1. Use consistent OpenTelemetry service names.
2. Keep source and destination fields consistent.
3. Preserve directionality of communication.
4. Avoid creating unnecessary duplicate edges.
5. Maintain a clear distinction between custom and native service maps.
6. Use actual telemetry to identify service relationships.
7. Avoid hardcoding future services into the graph.
8. Include request and error information when available.
9. Verify document counts after edge generation.
10. Keep the connectivity graph central to the observability dashboard.

## 7.15 Section Summary

The dynamic connectivity implementation uses the custom OpenSearch index:

```text
otel-service-edges
```

The saved visualization is:

```text
TDD Dynamic Service Connectivity Graph
```

The index contained 29 documents during earlier validation.

The custom connectivity workflow is associated with:

```text
scripts/generate-service-edges.js
```

Distributed tracing provides the information required to understand service execution and communication.

The implementation also includes a separate native OpenSearch service-map pipeline targeting:

```text
otel-v1-apm-service-map
```

Custom connectivity data and native service-map ingestion must be verified independently.

The long-term objective is to support a dynamic service graph that can expand as additional application services are introduced.

---

# 8. Prometheus — Architecture, Metrics Collection and Integration

## 8.1 Introduction

Prometheus is an open-source monitoring and metrics collection system.

It collects numerical metrics from applications and infrastructure and stores them as time-series data.

Prometheus is commonly used for:

- Application performance monitoring.
- Infrastructure monitoring.
- Request-rate monitoring.
- Error-rate monitoring.
- CPU and memory monitoring.
- Service availability monitoring.
- Performance alerting.

In an observability architecture, Prometheus can work alongside OpenTelemetry and OpenSearch.

However, Prometheus and OpenTelemetry serve different purposes.

OpenTelemetry provides instrumentation and telemetry collection capabilities, while Prometheus provides a metrics storage and querying system.

## 8.2 Prometheus vs OpenTelemetry

| Feature | OpenTelemetry | Prometheus |
|---|---|---|
| Primary Purpose | Telemetry instrumentation and collection | Metrics monitoring and storage |
| Logs | Supported | Not its primary purpose |
| Metrics | Supported | Core functionality |
| Traces | Supported | Not natively designed for distributed tracing |
| Data Collection | Push and pull through supported receivers/exporters | Primarily pull-based scraping |
| Query Language | Depends on backend | PromQL |
| Visualization | Requires a compatible backend or UI | Commonly integrated with Grafana |

Both technologies can be used together.

## 8.3 Prometheus in the Observability Architecture

A possible architecture for integrating Prometheus with the existing project is:

```mermaid
flowchart TD
    A["Frontend Application"]
    B["Backend Application"]

    A --> C["OpenTelemetry Instrumentation"]
    B --> D["OpenTelemetry Instrumentation"]

    C --> E["OpenTelemetry Collector"]
    D --> E

    E --> F["Data Prepper"]
    F --> G["OpenSearch"]

    H["Prometheus"] -->|"Scrape Metrics"| I["Application Metrics Endpoint"]

    G --> J["OpenSearch Dashboards"]
    H --> K["Prometheus-Compatible Metrics UI"]
```

This diagram illustrates a possible integration architecture. It does not represent a verified Prometheus deployment in the current cluster.

## 8.4 Metrics Collection Methods

There are two common approaches to collecting application metrics.

### Method 1 — OpenTelemetry Metrics

Applications generate metrics using OpenTelemetry instrumentation.

Examples:

- API request count.
- Request duration.
- Error count.
- Active requests.
- Business operation duration.

The OpenTelemetry Collector receives and exports these metrics through configured pipelines.

The current implementation uses the following paths:

```text
Application
    |
    v
OpenTelemetry Collector
    |
    +----> Data Prepper :21893
    |
    +----> Data Prepper :21891
```

The corresponding OpenSearch destinations are:

```text
otel-metrics-*
otel_metrics
```

The first is the custom date-based metrics index, while the second is the configured native metrics destination.

### Method 2 — Prometheus Scraping

Prometheus periodically requests metrics from an HTTP metrics endpoint.

For example:

```text
http://application-service:9464/metrics
```

The endpoint exposes metrics in a Prometheus-compatible format.

Prometheus scrapes the endpoint and stores the collected measurements as time-series data.

The actual endpoint depends on the application's metrics exporter configuration.

## 8.5 Prometheus Scraping Architecture

```mermaid
flowchart TD
    A["Application"]
    B["Metrics Instrumentation"]
    C["Prometheus Metrics Endpoint"]
    D["Prometheus Server"]
    E["Time-Series Database"]
    F["PromQL Queries"]
    G["Metrics Visualization"]

    A --> B
    B --> C
    D -->|"Periodic Scraping"| C
    D --> E
    E --> F
    F --> G
```

Prometheus uses scrape configurations to identify the targets from which it collects metrics.

A target must expose a reachable metrics endpoint.

## 8.6 Prometheus Configuration Example

A simplified Prometheus scrape configuration looks like this:

```yaml
global:
  scrape_interval: 15s

scrape_configs:
  - job_name: application
    static_configs:
      - targets:
          - application-service:9464
```

### Configuration Explanation

| Field | Purpose |
|---|---|
| `global` | Defines global Prometheus settings |
| `scrape_interval` | Defines how frequently targets are scraped |
| `scrape_configs` | Defines the metrics collection jobs |
| `job_name` | Identifies a monitoring job |
| `static_configs` | Defines static scrape targets |
| `targets` | Contains the target addresses |

This is an illustrative configuration. It has not been verified as part of the current project's deployed manifests.

## 8.7 Prometheus and OpenTelemetry Integration

Prometheus can be integrated into an OpenTelemetry-based observability architecture in multiple ways.

### Option A — Prometheus Scrapes Application Metrics

```mermaid
flowchart LR
    A["Application"] --> B["Prometheus Metrics Endpoint"]
    C["Prometheus Server"] -->|"Scrape"| B
    C --> D["Prometheus Storage"]
```

In this approach, Prometheus collects metrics directly from application endpoints.

### Option B — OpenTelemetry Collector Exposes Prometheus Metrics

```mermaid
flowchart LR
    A["Application"]
    B["OpenTelemetry Collector"]
    C["Prometheus Exporter Endpoint"]
    D["Prometheus Server"]

    A --> B
    B --> C
    D -->|"Scrape"| C
```

In this approach, the Collector receives telemetry and exposes compatible metrics for Prometheus to scrape.

The Collector's Prometheus exporter must be configured for this approach.

### Option C — OpenTelemetry Collector Exports to Prometheus Remote Write

```mermaid
flowchart LR
    A["Application"]
    B["OpenTelemetry Collector"]
    C["Prometheus Remote Write Endpoint"]
    D["Prometheus-Compatible Storage"]

    A --> B
    B --> C
    C --> D
```

This approach requires a compatible remote-write receiver or backend.

The correct approach depends on the project's monitoring requirements and the selected Prometheus deployment.

## 8.8 Prometheus in Kubernetes

Prometheus can be deployed inside Kubernetes using a Deployment or a StatefulSet, depending on its storage and operational requirements.

A typical Kubernetes implementation may contain:

| Resource | Responsibility |
|---|---|
| Deployment or StatefulSet | Runs Prometheus |
| ConfigMap | Stores Prometheus configuration |
| Service | Exposes the Prometheus endpoint |
| PersistentVolumeClaim | Stores metrics data persistently |
| ServiceAccount | Provides Kubernetes API access when required |
| RBAC | Controls Kubernetes discovery permissions |

The exact resources must be confirmed from the actual project manifests.

## 8.9 Prometheus Deployment Verification

Before documenting Prometheus as deployed, verify the cluster.

### Check Prometheus Pods

```bash
kubectl get pods -A | grep -i prometheus
```

### Check Prometheus Deployments

```bash
kubectl get deployments -A | grep -i prometheus
```

### Check Prometheus StatefulSets

```bash
kubectl get statefulsets -A | grep -i prometheus
```

### Check Prometheus Services

```bash
kubectl get svc -A | grep -i prometheus
```

### Check Prometheus ConfigMaps

```bash
kubectl get configmaps -A | grep -i prometheus
```

These commands identify whether Prometheus-related Kubernetes resources exist.

A resource existing does not automatically prove that Prometheus is healthy or collecting metrics.

## 8.10 Prometheus Health Verification

If a Prometheus server is deployed and accessible, its health endpoint can be checked.

Example:

```bash
curl -sS http://localhost:9090/-/healthy
```

Expected successful response:

```text
Prometheus is Healthy.
```

The Prometheus server's readiness endpoint can also be checked:

```bash
curl -sS http://localhost:9090/-/ready
```

These commands require an active port-forward to the actual Prometheus Service.

Example port-forward:

```bash
kubectl port-forward \
  -n <namespace> \
  svc/<prometheus-service> \
  9090:9090
```

The namespace and service name must be obtained from the deployed Kubernetes resources.

## 8.11 Prometheus Targets Verification

Prometheus provides an API for checking scrape targets.

Example:

```bash
curl -sS \
  http://localhost:9090/api/v1/targets
```

The response provides information about configured scrape targets.

Important target information includes:

- Target address.
- Job name.
- Health status.
- Last scrape time.
- Last scrape duration.
- Last scrape error.

A healthy target indicates that Prometheus can successfully scrape that endpoint.

## 8.12 PromQL Examples

Prometheus Query Language (PromQL) is used to query time-series metrics.

The following are general examples.

### Check Up Targets

```promql
up
```

This returns the availability status of configured scrape targets.

### Request Rate

```promql
rate(http_requests_total[5m])
```

This calculates the per-second rate of HTTP requests over a five-minute window.

### CPU Usage

```promql
rate(process_cpu_seconds_total[5m])
```

This calculates CPU time consumption rate for a process.

### Memory Usage

```promql
process_resident_memory_bytes
```

This returns process resident memory usage.

These queries only work when the corresponding metrics are exposed and collected.

## 8.13 Prometheus and OpenSearch Responsibilities

Prometheus and OpenSearch can coexist in the same observability architecture.

Their responsibilities should remain clear.

| Requirement | Prometheus | OpenSearch |
|---|---|---|
| Time-series metric collection | Primary use case | Can store metric documents |
| PromQL | Supported | Not the standard query language |
| Application logs | Not primary | Supported through indexed documents |
| Distributed traces | Not primary | Supported through trace indexes and analytics |
| Log search | Not primary | Supported |
| Service connectivity visualization | Requires additional tooling/data | Custom and native approaches available |

The two platforms should not be treated as interchangeable storage systems.

## 8.14 Current Project Status

Based on the implementation information currently verified:

| Item | Status |
|---|---|
| OpenTelemetry Collector | Deployed |
| Collector metrics pipeline | Configured |
| General Data Prepper metrics pipeline | Configured |
| Native Data Prepper metrics pipeline | Configured |
| Custom OpenSearch metrics index | Populated |
| Native OpenSearch metrics index | Ingestion pending verification |
| Prometheus Kubernetes deployment | Not verified |
| Prometheus scrape configuration | Not verified |
| Prometheus persistent storage | Not verified |
| PromQL monitoring | Not verified |

The project has a configured OpenTelemetry metrics pipeline, but that does not prove that a Prometheus server has been deployed.

## 8.15 Troubleshooting Guidelines

### Issue 1 — Prometheus Is Not Showing Application Metrics

Possible causes:

- Prometheus server is not deployed.
- Metrics endpoint is unavailable.
- Incorrect scrape target.
- Incorrect scrape configuration.
- Network connectivity issue.
- Metrics are not exposed in Prometheus format.

Recommended checks:

1. Verify the Prometheus pod.
2. Verify the Prometheus Service.
3. Check the configured scrape targets.
4. Check target health.
5. Verify the application's metrics endpoint.
6. Inspect Prometheus logs.

### Issue 2 — Prometheus Target Is Down

Possible causes:

- Application pod is unavailable.
- Incorrect service name.
- Incorrect port.
- Incorrect metrics path.
- Network policy restrictions.
- Application exporter is not initialized.

Verify the endpoint independently before modifying Prometheus configuration.

### Issue 3 — Metrics Exist in OpenSearch but Not in Prometheus

OpenSearch metrics and Prometheus time-series data use separate storage and ingestion paths.

Metrics stored in `otel-metrics-*` or `otel_metrics` do not automatically become Prometheus time-series data.

A dedicated Prometheus scraping or remote-write integration is required.

## 8.16 Section Summary

Prometheus is a metrics monitoring and time-series storage system that can complement the existing OpenTelemetry and OpenSearch architecture.

The current project has an OpenTelemetry metrics pipeline configured through the Collector and Data Prepper.

Custom metrics documents have previously been observed in OpenSearch.

However, the deployment and integration status of a separate Prometheus server has not yet been verified.

Prometheus should only be documented as an active deployed component after its Kubernetes resources, health endpoint and scrape targets have been checked.

---

# 9. Kubernetes, GitOps and Infrastructure Management

## 9.1 Introduction

The observability infrastructure is deployed and managed using Kubernetes.

The project uses a local Kind cluster for running application and observability components.

Kubernetes manages the lifecycle of containers, networking, configuration and persistent storage.

GitOps principles are used to maintain infrastructure configuration in the project repository.

The main technologies used are:

- Kubernetes
- Kind
- Docker
- Kustomize
- FluxCD
- Kubernetes Deployments
- Kubernetes StatefulSets
- ConfigMaps
- Secrets
- Services
- PersistentVolumeClaims

## 9.2 Kubernetes Architecture

The local Kubernetes cluster is named:

```text
tdd-cicd
```

The main observability namespace is:

```text
observability
```

The cluster contains application workloads and infrastructure components.

```mermaid id="6x7quj"
flowchart TD
    A["Kind Cluster: tdd-cicd"]

    A --> B["Application Namespaces"]
    A --> C["observability"]
    A --> D["flux-system"]

    C --> E["OpenTelemetry Collector"]
    C --> F["Data Prepper"]
    C --> G["OpenSearch 3.10.1"]
    C --> H["OpenSearch Dashboards"]

    G --> I["Persistent Storage"]

    D --> J["FluxCD Controllers"]
    J --> K["GitOps Reconciliation"]
```

The diagram represents the logical organization of the infrastructure.

## 9.3 Kind Kubernetes Cluster

Kind is used to run Kubernetes locally using Docker containers as cluster nodes.

Cluster name:

```text
tdd-cicd
```

The environment has used the following Kubernetes tools:

| Tool | Purpose |
|---|---|
| Docker | Container runtime |
| Kind | Local Kubernetes cluster |
| kubectl | Kubernetes administration |
| Kustomize | Kubernetes manifest composition |
| FluxCD | GitOps reconciliation |
| Helm | Kubernetes package management |

### Check Cluster Information

```bash
kubectl cluster-info
```

### List Cluster Nodes

```bash
kubectl get nodes -o wide
```

### Check Current Context

```bash
kubectl config current-context
```

These commands verify the Kubernetes cluster connection and active context.

## 9.4 Kubernetes Namespaces

Namespaces logically separate Kubernetes resources.

The observability components are deployed in:

```text
observability
```

FluxCD resources are maintained in:

```text
flux-system
```

Other application namespaces may include:

```text
app1
```

```text
default
```

```text
cert-manager
```

```text
tekton-pipelines
```

```text
observability
```

### Check Namespaces

```bash
kubectl get namespaces
```

### Check Observability Resources

```bash
kubectl get all -n observability
```

This command displays common Kubernetes workload and Service resources in the observability namespace.

## 9.5 Kubernetes Deployments

Deployments are used for stateless or replaceable application workloads.

The observability infrastructure includes these Deployments:

| Deployment | Responsibility |
|---|---|
| `otel-collector` | Receives and exports telemetry |
| `data-prepper` | Processes telemetry |
| `opensearch-dashboards-v3` | Provides the visualization interface |

Deployments manage pod replicas and support controlled updates.

### Check Deployments

```bash
kubectl get deployments -n observability
```

### Describe a Deployment

```bash
kubectl describe deployment otel-collector \
  -n observability
```

### Check Deployment Rollout

```bash
kubectl rollout status deployment/otel-collector \
  -n observability
```

## 9.6 Kubernetes StatefulSets

StatefulSets are used for stateful workloads that require stable identities and persistent storage.

The OpenSearch instances are deployed as StatefulSets.

| StatefulSet | OpenSearch Version |
|---|---|
| `opensearch` | 2.19.1 |
| `opensearch-v3` | 3.10.1 |

### Check StatefulSets

```bash
kubectl get statefulsets -n observability
```

### Describe New OpenSearch StatefulSet

```bash
kubectl describe statefulset opensearch-v3 \
  -n observability
```

StatefulSets must be managed carefully because they are associated with persistent application data.

## 9.7 Kubernetes Services

Services provide stable network endpoints for communicating with pods.

The observability infrastructure uses Services for internal communication.

| Service | Responsibility |
|---|---|
| `otel-collector` | Exposes the Collector receiver |
| `data-prepper` | Exposes general and native OTLP endpoints |
| `opensearch-v3` | Provides access to OpenSearch 3.10.1 |
| Dashboards Service | Provides access to OpenSearch Dashboards |

### Check Services

```bash
kubectl get svc -n observability
```

### Inspect Data Prepper Service

```bash
kubectl describe svc data-prepper \
  -n observability
```

### Data Prepper Ports

| Port | Purpose |
|---|---|
| 21893 | General OTLP pipeline |
| 21890 | Native trace pipeline |
| 21891 | Native metrics pipeline |

The native trace and metrics ports were tested from a temporary BusyBox pod and both returned `open`.

## 9.8 Kubernetes ConfigMaps

ConfigMaps store non-sensitive configuration data.

The observability infrastructure uses ConfigMaps to maintain component configuration.

### Important ConfigMap Files

```text
devops/flux/infrastructure/
```

Relevant configuration files:

```text
data-prepper/configmap.yaml
```

```text
otel-collector/configmap.yaml
```

These files define the pipeline and telemetry configuration for their respective components.

### Check ConfigMaps

```bash
kubectl get configmaps -n observability
```

### Inspect Data Prepper ConfigMap

```bash
kubectl get configmap data-prepper-config \
  -n observability -o yaml
```

### Inspect Collector ConfigMap

```bash
kubectl get configmap otel-collector-config \
  -n observability -o yaml
```

Configuration should be updated in the GitOps source-of-truth files rather than through undocumented manual changes.

## 9.9 Kubernetes Secrets

Secrets are used to store sensitive configuration values.

Examples include:

- OpenSearch credentials.
- Backend application credentials.
- External service credentials.
- Authentication information.

The backend infrastructure also uses Kubernetes secret integration.

Sensitive values should not be committed directly into Git repositories.

### Check Secret Names

```bash
kubectl get secrets -n observability
```

To inspect secret metadata without displaying credential values:

```bash
kubectl describe secret <secret-name> \
  -n observability
```

Do not share decoded Secret values in logs, screenshots or documentation.

## 9.10 PersistentVolumeClaims

PersistentVolumeClaims provide persistent storage for stateful workloads.

OpenSearch uses separate storage for the previous and new instances.

| PVC | Purpose |
|---|---|
| `opensearch-data` | Previous OpenSearch storage |
| `opensearch-v3-data` | New OpenSearch storage |

### Check PVCs

```bash
kubectl get pvc -n observability
```

### Check Persistent Volumes

```bash
kubectl get pv
```

Storage resources must be preserved unless an explicit data migration and deletion plan has been approved.

## 9.11 GitOps Infrastructure Structure

The infrastructure source of truth is maintained in:

```text
devops/flux/infrastructure/
```

The repository structure includes:

```text
devops/
└── flux/
    └── infrastructure/
        ├── kustomization.yaml
        ├── data-prepper/
        │   ├── configmap.yaml
        │   ├── deployment.yaml
        │   └── service.yaml
        ├── otel-collector/
        │   └── configmap.yaml
        └── opensearch-v3/
            └── ...
```

The actual directory may contain additional manifests and resources.

### Responsibilities

| Directory/File | Responsibility |
|---|---|
| `infrastructure/kustomization.yaml` | Combines infrastructure resources |
| `data-prepper/` | Data Prepper deployment and pipeline configuration |
| `otel-collector/` | Collector configuration |
| `opensearch-v3/` | New OpenSearch infrastructure |

The Git repository maintains the desired infrastructure configuration.

## 9.12 Kustomize

Kustomize is used to compose Kubernetes resources.

It reads a `kustomization.yaml` file and combines the referenced manifests.

This helps organize infrastructure into reusable directories.

### Validate Kustomize Rendering

```bash
kubectl kustomize devops/flux/infrastructure \
  > /tmp/infrastructure-rendered.yaml
```

This generates the combined Kubernetes YAML without applying it to the cluster.

### Validate YAML Changes

```bash
git diff --check
```

This identifies whitespace and formatting issues in the Git changes.

### Kubernetes Server-Side Dry Run

For a specific resource:

```bash
kubectl apply --dry-run=server \
  -f devops/flux/infrastructure/data-prepper/configmap.yaml
```

A server-side dry run validates the resource against the Kubernetes API without persisting the change.

## 9.13 FluxCD

FluxCD is the GitOps controller used to reconcile Kubernetes resources with the desired configuration stored in Git.

FluxCD watches configured sources and Kustomizations.

When reconciliation is enabled, Flux can apply changes from the repository to the Kubernetes cluster.

The relevant infrastructure Kustomization is:

```text
tdd-infrastructure
```

It is maintained in:

```text
flux-system
```

### Check Flux Kustomizations

```bash
kubectl get kustomizations -n flux-system
```

### Check Infrastructure Kustomization

```bash
kubectl describe kustomization tdd-infrastructure \
  -n flux-system
```

### Important Operational State

During the recent OpenSearch and Data Prepper troubleshooting work, the `tdd-infrastructure` Flux Kustomization remained suspended.

This was intentional to prevent unintended reconciliation of unrelated infrastructure changes.

**Do not resume Flux without explicit approval.**

## 9.14 Why Targeted kubectl Apply Was Used

The infrastructure Kustomization was suspended during the targeted observability changes.

Instead of resuming Flux and reconciling the complete infrastructure, the required Data Prepper and Collector resources were applied individually.

The command used for Data Prepper resources was:

```bash
kubectl apply \
  -f devops/flux/infrastructure/data-prepper/configmap.yaml \
  -f devops/flux/infrastructure/data-prepper/service.yaml \
  -f devops/flux/infrastructure/data-prepper/deployment.yaml
```

The Collector ConfigMap was applied separately:

```bash
kubectl apply \
  -f devops/flux/infrastructure/otel-collector/configmap.yaml
```

This approach limited the scope of the infrastructure update.

It did not require resuming the complete Flux Kustomization.

## 9.15 Deployment Update Workflow

The following workflow was used for targeted infrastructure updates.

```mermaid id="c96rpx"
flowchart TD
    A["Edit GitOps Manifest"]
    B["Validate YAML"]
    C["Render Kustomize"]
    D["Server-Side Dry Run"]
    E["Apply Targeted Resource"]
    F["Restart Deployment if Required"]
    G["Check Rollout Status"]
    H["Validate Application Behavior"]

    A --> B
    B --> C
    C --> D
    D --> E
    E --> F
    F --> G
    G --> H
```

### Step 1 — Edit the Source Manifest

Edit the appropriate file under:

```text
devops/flux/infrastructure/
```

### Step 2 — Validate Formatting

```bash
git diff --check
```

### Step 3 — Render Infrastructure

```bash
kubectl kustomize devops/flux/infrastructure \
  > /tmp/infrastructure-rendered.yaml
```

### Step 4 — Validate Resource

```bash
kubectl apply --dry-run=server \
  -f <manifest-path>
```

### Step 5 — Apply Only the Required Resource

```bash
kubectl apply -f <manifest-path>
```

### Step 6 — Restart When Necessary

```bash
kubectl rollout restart deployment/<deployment-name> \
  -n observability
```

Only restart workloads when the change requires it.

### Step 7 — Verify Rollout

```bash
kubectl rollout status deployment/<deployment-name> \
  -n observability
```

### Step 8 — Verify Logs and Application Behavior

```bash
kubectl logs deployment/<deployment-name> \
  -n observability \
  --tail=100
```

The final verification must confirm that the application or pipeline is functioning, not merely that Kubernetes accepted the resource.

## 9.16 Important GitOps Error Prevention

### Issue 1 — Editing the Wrong Collector ConfigMap File

**Problem:**

An alternate Collector configuration file was edited during troubleshooting:

```text
devops/observability/otel-collector/configmap.yaml
```

However, the GitOps source of truth is:

```text
devops/flux/infrastructure/otel-collector/configmap.yaml
```

**Resolution:**

The alternate file was restored.

Future Collector configuration changes should be made in the GitOps infrastructure file.

**Result:**

The source-of-truth location was clarified.

### Issue 2 — Applying the Complete Infrastructure During Troubleshooting

**Problem:**

Applying the entire infrastructure configuration could reconcile unrelated resources.

This was particularly important because the infrastructure Kustomization was suspended and the repository contained other pending changes.

**Resolution:**

Only the specifically approved Data Prepper and Collector resources were applied.

**Result:**

The scope of changes was limited.

### Issue 3 — ConfigMap YAML Nesting

**Problem:**

Data Prepper pipeline YAML was nested inside a Kubernetes ConfigMap.

Incorrect indentation could cause rendering or configuration parsing failures.

**Resolution:**

The nested YAML structure was corrected and validated through Kustomize rendering and Kubernetes dry-run.

**Result:**

The configuration passed the recorded validation checks.

## 9.17 Git Change Management

Infrastructure changes should be reviewed before committing.

### Check Working Tree

```bash
git status --short
```

### Review Infrastructure Changes

```bash
git diff -- devops/flux/infrastructure/
```

### Check Whitespace

```bash
git diff --check
```

### Review Individual Files

```bash
git diff -- \
  devops/flux/infrastructure/data-prepper/configmap.yaml
```

Do not revert unrelated frontend, backend or infrastructure changes as part of an observability-only task.

## 9.18 Operational Safety Rules

The following rules are important for maintaining the environment:

1. Keep the previous OpenSearch 2.19.1 instance preserved.
2. Do not delete existing OpenSearch PVCs.
3. Do not delete the new OpenSearch PVC.
4. Maintain snapshot and backup files.
5. Edit the correct GitOps source-of-truth manifest.
6. Validate nested YAML before applying.
7. Use targeted deployment updates where appropriate.
8. Do not resume the suspended Flux Kustomization without approval.
9. Avoid applying unrelated infrastructure resources.
10. Verify actual telemetry ingestion after infrastructure changes.
11. Avoid displaying Secret values.
12. Preserve existing dashboards and telemetry indexes.

## 9.19 Section Summary

The observability infrastructure runs inside the local Kind cluster named `tdd-cicd`.

Kubernetes resources are organized primarily in the `observability` namespace.

Deployments manage the OpenTelemetry Collector, Data Prepper and Dashboards workloads.

StatefulSets manage the OpenSearch instances and their persistent storage.

ConfigMaps store non-sensitive pipeline configurations, while Secrets store sensitive credentials.

Kustomize is used to render infrastructure manifests, and FluxCD provides the GitOps reconciliation mechanism.

During targeted troubleshooting, the infrastructure Kustomization remained suspended and only approved resources were applied individually.

This approach protects existing infrastructure and reduces unintended changes during observability development.

---

# 10. Errors, Root Causes and Resolutions

## 10.1 Introduction

During the implementation of the OpenSearch observability platform, multiple configuration, deployment, networking and telemetry ingestion issues were encountered.

These issues were investigated through:

- Kubernetes pod and deployment inspection.
- Container logs.
- OpenTelemetry Collector debug output.
- Data Prepper pipeline logs.
- OpenSearch index document counts.
- Kubernetes network connectivity tests.
- Kustomize rendering.
- Kubernetes server-side dry-run validation.

This section documents the identified issues, their causes, resolutions and remaining investigation items.

## 10.2 Error 1 — OpenSearch Version Separation

**Component:** OpenSearch

**Problem:**

The existing environment used OpenSearch 2.19.1, while the new observability implementation required OpenSearch 3.10.1.

Replacing the existing instance directly could risk existing telemetry data and dashboards.

**Root Cause:**

The new implementation required a separate OpenSearch environment without destroying the previous installation.

**Resolution:**

A new OpenSearch StatefulSet was introduced:

```text
opensearch-v3
```

The new container image was:

```text
opensearchproject/opensearch:3.10.1
```

A separate PVC was configured:

```text
opensearch-v3-data
```

The previous OpenSearch 2.19.1 StatefulSet and PVC were preserved.

**Result:**

Both OpenSearch versions could be maintained independently.

<badge color="success">Resolved</badge>

## 10.3 Error 2 — Persistent Storage and Data Preservation

**Component:** OpenSearch / Kubernetes Storage

**Problem:**

OpenSearch stores its indexes and documents on persistent storage. Removing the wrong storage resource during infrastructure changes could cause data loss.

**Root Cause:**

Stateful applications depend on persistent volume associations, and deleting a PVC may permanently remove data depending on the storage reclaim policy.

**Resolution:**

The following resources were preserved:

```text
opensearch-data
opensearch-v3-data
```

A backup archive was maintained:

```text
~/Downloads/opensearch-data-backup-20261202.tar.gz
```

A snapshot was also maintained:

```text
pre_upgrade_20261202
```

Snapshot repository:

```text
/mnt/opensearch-snapshots
```

**Result:**

The old OpenSearch instance and its storage remained preserved while the new instance was developed.

**Note:** Backup restoration was not confirmed by the available implementation evidence.

<badge color="success">Preservation implemented</badge>

## 10.4 Error 3 — Data Prepper Unsupported `record_type` Field

**Component:** Data Prepper

**Problem:**

The native trace pipeline initially included:

```yaml
record_type: event
```

Data Prepper 2.16.0 rejected the field.

The startup error was:

```text
Unrecognized field "record_type"
```

**Root Cause:**

The configured native trace source did not recognize `record_type` as a supported configuration field.

**Resolution:**

The unsupported field was removed from the native trace source configuration.

**Result:**

Data Prepper restarted successfully and native pipeline initialization proceeded.

<badge color="success">Resolved</badge>

## 10.5 Error 4 — Data Prepper ConfigMap YAML Indentation

**Component:** Data Prepper / Kubernetes ConfigMap

**Problem:**

Multiple Data Prepper pipeline definitions were added inside the Kubernetes ConfigMap.

Incorrect nesting or indentation could prevent correct YAML rendering and pipeline configuration parsing.

**Root Cause:**

Two YAML structures were involved:

1. Kubernetes ConfigMap YAML.
2. Data Prepper pipeline YAML stored as a multiline string.

**Resolution:**

The pipeline definitions were correctly nested beneath:

```yaml
data:
  pipelines.yaml: |
```

Indentation was corrected.

The infrastructure was then validated using:

```bash
kubectl kustomize devops/flux/infrastructure \
  > /tmp/infrastructure-rendered.yaml
```

Additional formatting validation:

```bash
git diff --check
```

A Kubernetes server-side dry-run was also performed.

**Result:**

The corrected configuration passed the recorded rendering and validation checks.

<badge color="success">Resolved</badge>

## 10.6 Error 5 — Deprecated Data Prepper Plugin Names

**Component:** Data Prepper

**Problem:**

Data Prepper startup logs displayed deprecation warnings for:

```text
otel_trace_source
otel_metrics_source
```

The runtime indicated newer plugin names:

```text
otlp_traces
otlp_metrics
```

**Root Cause:**

The configured source plugin names were deprecated in the Data Prepper version being used.

**Resolution:**

The existing plugin names were temporarily retained while investigating native trace and metrics ingestion.

The names were not changed immediately because startup warnings alone did not prove that the pipelines were failing.

**Result:**

The pipelines initialized, but native ingestion remained under investigation.

**Current Status:**

Deprecation cleanup is pending compatibility verification.

<badge color="warning">Pending review</badge>

## 10.7 Error 6 — Collector Container Did Not Have a Shell

**Component:** OpenTelemetry Collector

**Problem:**

An attempt was made to open a shell inside the Collector container.

Command:

```bash
kubectl exec -it deployment/otel-collector \
  -n observability -- sh
```

The command returned:

```text
exec: "sh": executable file not found in $PATH
```

**Root Cause:**

The Collector container image did not include the `sh` executable.

Minimal container images may omit interactive shell utilities.

**Resolution:**

A temporary BusyBox pod was used for network testing.

Example:

```bash
kubectl run network-debug \
  -n observability \
  --image=busybox:1.36 \
  --restart=Never \
  --rm -it \
  -- nc -zvw3 \
  data-prepper.observability.svc.cluster.local 21890
```

**Result:**

The network test succeeded.

The same approach was used for the native metrics port.

<badge color="success">Workaround verified</badge>

## 10.8 Error 7 — Local Collector Port Forwarding Stopped

**Component:** OpenTelemetry Collector / Local Development

**Problem:**

Frontend application telemetry failed to reach the Collector when the local port-forwarding process was stopped.

The frontend was using the local Collector endpoint.

**Root Cause:**

Applications running outside Kubernetes depended on the active port-forwarding connection.

Without the connection, `localhost:4318` was not connected to the Collector service.

**Resolution:**

Port forwarding was started again:

```bash
kubectl port-forward \
  -n observability \
  svc/otel-collector \
  4318:4318
```

**Result:**

Application traces reached the Collector debug exporter again.

**Operational Learning:**

The port-forward process must remain active while local applications depend on it.

<badge color="success">Resolved</badge>

## 10.9 Error 8 — Native Trace and Metrics Indexes Empty

**Component:** Data Prepper / OpenSearch

**Problem:**

The native OpenSearch analytics indexes existed, but their document counts remained zero during validation.

Affected indexes included:

```text
otel-v1-apm-span-000001
otel-v1-apm-span-000002
otel-v1-apm-span-000003
otel-v1-apm-service-map
otel_metrics
```

**Root Cause:**

The exact ingestion failure has not yet been identified.

Pipeline startup and network connectivity do not prove successful telemetry ingestion.

**Investigation Performed:**

1. Confirmed Data Prepper deployment was running.
2. Confirmed the Data Prepper pod was ready.
3. Confirmed zero restarts during the latest pod inspection.
4. Confirmed native trace port 21890 was reachable.
5. Confirmed native metrics port 21891 was reachable.
6. Confirmed application trace batches reached Collector debug output.
7. Checked Data Prepper logs for errors.
8. Checked native OpenSearch index document counts.

**Network Test Results:**

```text
Port 21890: open
Port 21891: open
```

**Current Status:**

Application-to-Collector telemetry delivery is verified.

Data Prepper native endpoint connectivity is verified.

Successful native trace and metrics ingestion into OpenSearch remains pending investigation.

<badge color="warning">Open investigation</badge>

## 10.10 Error 9 — Blank Data Prepper Logs During Recent Checks

**Component:** Data Prepper

**Problem:**

The following command returned no output:

```bash
kubectl logs deployment/data-prepper \
  -n observability \
  --since=10m \
  | grep -Ei 'error|exception|native-trace|native-metrics|otel_trace|otel_metrics|failed'
```

A subsequent command also returned no output:

```bash
kubectl logs deployment/data-prepper \
  -n observability \
  --since=10m \
  | tail -60
```

**Investigation:**

The Data Prepper pod was checked:

```text
data-prepper-545fdbd6cc-h9qhw
```

Its observed state was:

```text
Ready: 1/1
Status: Running
Restart Count: 0
```

The container image was:

```text
opensearchproject/data-prepper:2.16.0
```

**Root Cause:**

Not conclusively identified.

An empty log result can mean that no logs were emitted during the selected time window. It does not establish whether telemetry was received or processed.

**Resolution:**

The pod status and container details were verified.

Further investigation of startup and runtime logs remains necessary.

<badge color="warning">Pending investigation</badge>

## 10.11 Error 10 — Incorrect Collector ConfigMap File Edited

**Component:** GitOps / OpenTelemetry Collector

**Problem:**

An alternate Collector configuration file was edited during troubleshooting:

```text
devops/observability/otel-collector/configmap.yaml
```

However, the GitOps source of truth is:

```text
devops/flux/infrastructure/otel-collector/configmap.yaml
```

**Root Cause:**

Multiple similarly named configuration locations existed in the repository.

**Resolution:**

The alternate file was restored.

Future infrastructure changes were directed to the GitOps infrastructure path.

**Result:**

The source-of-truth configuration location was clarified.

<badge color="success">Resolved</badge>

## 10.12 Error 11 — Full Flux Reconciliation Could Affect Unrelated Resources

**Component:** FluxCD / Kubernetes

**Problem:**

The infrastructure Kustomization contained multiple infrastructure resources and unrelated pending repository changes.

Applying the complete infrastructure during targeted troubleshooting could affect resources outside the intended scope.

**Root Cause:**

The project contained a larger infrastructure configuration than the specific Data Prepper and Collector changes being investigated.

**Resolution:**

The following Kustomization remained suspended:

```text
tdd-infrastructure
```

The approved Data Prepper and Collector resources were applied individually.

**Result:**

The targeted resources could be updated without resuming full infrastructure reconciliation.

**Important:** The Flux Kustomization must not be resumed without explicit approval.

<badge color="success">Scope controlled</badge>

## 10.13 Error 12 — Duplicate Visualization Warning

**Component:** OpenSearch Dashboards

**Problem:**

A warning appeared when saving a visualization with a title that already existed.

**Root Cause:**

A visualization with the same title was already saved.

**Resolution:**

Existing visualizations were reviewed before creating additional ones.

Duplicate visualizations were avoided unless they served a distinct purpose.

**Result:**

The dashboard design remained focused and unnecessary duplicate graphs were avoided.

<badge color="success">Resolved through review</badge>

## 10.14 Error 13 — Custom Service Graph and Native Service Map Were Treated Separately

**Component:** OpenSearch / Service Connectivity

**Problem:**

The custom service connectivity index contained documents, while the native OpenSearch service-map index remained empty during validation.

**Root Cause:**

The two service relationship implementations use different data paths.

Custom connectivity records are stored in:

```text
otel-service-edges
```

Native service map output targets:

```text
otel-v1-apm-service-map
```

**Resolution:**

The two implementations were separated in the validation process.

The custom graph's document count was not used as proof of successful native service-map ingestion.

**Result:**

Custom connectivity and native trace analytics can be investigated independently.

<badge color="success">Validation distinction established</badge>

## 10.15 Consolidated Issue Tracking

The following table summarizes the troubleshooting status.

| No. | Issue | Resolution / Status |
|---:|---|---|
| 1 | OpenSearch version separation | Resolved |
| 2 | Persistent data preservation | Implemented |
| 3 | Unsupported `record_type` | Resolved |
| 4 | ConfigMap YAML indentation | Resolved |
| 5 | Deprecated Data Prepper plugins | Pending review |
| 6 | Collector container shell unavailable | Workaround verified |
| 7 | Local port-forward stopped | Resolved |
| 8 | Native indexes empty | Open investigation |
| 9 | Blank Data Prepper logs | Open investigation |
| 10 | Incorrect Collector ConfigMap edited | Resolved |
| 11 | Full Flux reconciliation risk | Scope controlled |
| 12 | Duplicate Dashboards visualization | Resolved through review |
| 13 | Custom vs native service map | Validation separated |

## 10.16 General Troubleshooting Workflow

When an observability issue occurs, use the following investigation order.

```mermaid id="x97b6d"
flowchart TD
    A["Application Request"]
    B["Check Application Logs"]
    C["Check Collector Logs"]
    D["Check Data Prepper Pod"]
    E["Check Data Prepper Pipeline"]
    F["Check OpenSearch Index"]
    G["Check Document Count"]
    H["Inspect Dashboards"]

    A --> B
    B --> C
    C --> D
    D --> E
    E --> F
    F --> G
    G --> H
```

### Investigation Checklist

1. Verify that the application is generating telemetry.
2. Verify that the Collector receives telemetry.
3. Verify that Collector exporters are not reporting delivery failures.
4. Verify that Data Prepper is running.
5. Verify that the intended Data Prepper pipeline receives data.
6. Verify that OpenSearch contains the expected index.
7. Verify the index document count.
8. Inspect sample documents.
9. Verify the Data View and time range in Dashboards.
10. Record the root cause and resolution.

## 10.17 Important Troubleshooting Commands

### Check Observability Pods

```bash
kubectl get pods -n observability -o wide
```

### Check Deployments

```bash
kubectl get deployments -n observability
```

### Check Data Prepper Logs

```bash
kubectl logs deployment/data-prepper \
  -n observability \
  --tail=100
```

### Check Collector Logs

```bash
kubectl logs deployment/otel-collector \
  -n observability \
  --tail=100
```

### Check Kubernetes Events

```bash
kubectl get events \
  -n observability \
  --sort-by=.lastTimestamp
```

### Check OpenSearch Indexes

```bash
curl -sS \
  'http://localhost:19200/_cat/indices?v'
```

### Check Git Changes

```bash
git status --short
```

### Validate Infrastructure Formatting

```bash
git diff --check
```

## 10.18 Lessons Learned

The implementation highlighted several important operational lessons.

### 1. Pod Health Is Not Pipeline Health

A pod can be running while a telemetry pipeline is not receiving data.

Always verify actual telemetry delivery.

### 2. Port Connectivity Is Not Ingestion Success

A TCP connection to Data Prepper proves that the endpoint is reachable.

It does not prove that OTLP requests are accepted, processed or indexed.

### 3. Index Creation Is Not Document Ingestion

An OpenSearch index may exist with zero documents.

Always inspect document counts and sample records.

### 4. Collector Debug Output Is an Important Validation Layer

Debug output confirms whether telemetry reaches the Collector.

However, downstream delivery must be checked separately.

### 5. GitOps Changes Must Be Controlled

Updating one configuration should not unintentionally reconcile unrelated infrastructure.

### 6. Persistent Storage Must Be Protected

Stateful workloads must be handled carefully, especially during upgrades and troubleshooting.

### 7. Custom and Native Analytics Pipelines Must Be Validated Independently

A successful custom telemetry pipeline does not prove that native OpenSearch analytics ingestion is working.

---

# 11. End-to-End Testing, Smoke Tests and Validation Evidence

## 11.1 Objective

The objective of end-to-end testing is to verify that telemetry generated by the frontend and backend applications can travel through the observability infrastructure.

The intended flow is:

```text
Frontend / Backend
        |
        v
OpenTelemetry SDK
        |
        v
OpenTelemetry Collector
        |
        v
Data Prepper
        |
        v
OpenSearch
        |
        v
OpenSearch Dashboards
```

Testing is performed at each layer instead of relying only on the final dashboard.

## 11.2 Test Environment

The following components were used during the validation process.

| Component | Configuration |
|---|---|
| Kubernetes | Kind cluster |
| Cluster | tdd-cicd |
| Observability namespace | observability |
| OpenTelemetry Collector | Version 0.143.0 |
| Data Prepper | Version 2.16.0 |
| OpenSearch | Version 3.10.1 |
| OpenSearch Dashboards | Version 3.10.0 |
| Collector OTLP HTTP | 4318 |
| Data Prepper OTLP | 21893 |
| Data Prepper native traces | 21890 |
| Data Prepper native metrics | 21891 |

## 11.3 Test 1 — Kubernetes Observability Components

**Objective:** Verify that the observability components are deployed and running.

**Command:**

```bash
kubectl get pods -n observability -o wide
```

**Additional deployment check:**

```bash
kubectl get deployments -n observability
```

**Expected checks:**

- Collector pod is Running and Ready.
- Data Prepper pod is Running and Ready.
- Deployments have the expected number of available replicas.
- No unexpected restart or CrashLoopBackOff state is present.

**Previously observed Data Prepper state:**

```text
Pod: data-prepper-545fdbd6cc-h9qhw
Status: Running
Ready: 1/1
Restart Count: 0
Image: opensearchproject/data-prepper:2.16.0
```

**Result:** Data Prepper pod health was verified at the recorded inspection time.

**Note:** This is a historical observation, not a guarantee of current pod health.

## 11.4 Test 2 — OpenTelemetry Collector Configuration

**Objective:** Verify that the Collector is configured to receive OTLP HTTP telemetry.

The configured receiver endpoint is:

```yaml
receivers:
  otlp:
    protocols:
      http:
        endpoint: 0.0.0.0:4318
```

**Collector service check:**

```bash
kubectl get svc otel-collector \
  -n observability
```

**Collector configuration inspection:**

```bash
kubectl get configmap otel-collector-config \
  -n observability \
  -o yaml
```

The actual ConfigMap name should be confirmed using:

```bash
kubectl get configmaps -n observability
```

**Result:** The Collector OTLP HTTP receiver was configured on port 4318.

## 11.5 Test 3 — Local Collector Port Forwarding

**Objective:** Make the in-cluster Collector available to locally running applications.

**Command:**

```bash
kubectl port-forward \
  -n observability \
  svc/otel-collector \
  4318:4318
```

The local OTLP HTTP endpoint becomes:

```text
http://localhost:4318
```

The traces endpoint is:

```text
http://localhost:4318/v1/traces
```

The logs endpoint is:

```text
http://localhost:4318/v1/logs
```

**Important:**

Keep the port-forwarding process running while local applications are sending telemetry.

Stopping the process breaks the local connection to the in-cluster Collector.

## 11.6 Test 4 — Collector OTLP HTTP Receiver

**Objective:** Verify that the Collector OTLP HTTP receiver responds to an incoming telemetry request.

The Collector was tested using an OTLP HTTP request.

Example endpoint:

```bash
curl -i \
  http://localhost:4318/v1/traces
```

A GET request is not a complete OTLP trace ingestion test. The meaningful validation is a correctly formatted OTLP POST request.

The previously performed Collector endpoint test returned:

```text
HTTP/1.1 200 OK
{"partialSuccess":{}}
```

This response was observed during an OTLP HTTP test.

**Interpretation:**

An HTTP 200 response with an OTLP partial-success response indicates that the tested request was accepted by the receiver.

It does not independently prove that the complete application-to-OpenSearch pipeline is working.

## 11.7 Test 5 — Application Trace Generation

**Objective:** Verify that application instrumentation generates trace data.

### Backend instrumentation

The backend instrumentation file is:

```text
backend/src/instrumentation.ts
```

The implementation includes:

- NodeSDK.
- OTLPTraceExporter.
- OTLPMetricExporter.
- PeriodicExportingMetricReader.
- HttpInstrumentation.
- ExpressInstrumentation.
- UndiciInstrumentation.

The backend service name observed in telemetry is:

```text
tdd-backend
```

### Frontend instrumentation

The frontend instrumentation file is:

```text
frontend/src/instrumentation.ts
```

The implementation includes:

- OTLPTraceExporter.
- ZoneContextManager.
- FetchInstrumentation.
- WebTracerProvider.

**Application endpoint:**

```text
http://localhost:4000
```

**Frontend API URL:**

```text
VITE_API_URL=http://localhost:4000
```

**Result:** Frontend and backend instrumentation were implemented, and application trace batches were observed reaching the Collector debug exporter.

## 11.8 Test 6 — Collector Debug Exporter

**Objective:** Verify that application trace telemetry reaches the Collector.

The Collector configuration includes a debug exporter.

Relevant configuration:

```yaml
exporters:
  debug:
    verbosity: detailed
```

The traces pipeline includes:

```yaml
service:
  pipelines:
    traces:
      receivers:
        - otlp
      processors:
        - batch
      exporters:
        - otlp
        - otlp/native-traces
        - debug
```

**Command:**

```bash
kubectl logs deployment/otel-collector \
  -n observability \
  --tail=200
```

**Previously observed trace batches:**

```text
1 resource spans, 19 spans
1 resource spans, 3 spans
2 resource spans, 8 spans
```

**Result:** Application trace batches reached the Collector debug exporter.

<badge color="success">Verified</badge>

**Validation boundary:** This confirms application-to-Collector delivery. It does not confirm successful Data Prepper processing or native OpenSearch trace indexing.

## 11.9 Test 7 — Data Prepper Pod Health

**Objective:** Verify that Data Prepper is running.

**Command:**

```bash
kubectl get pods \
  -n observability \
  -l app=data-prepper
```

If the deployment does not use this label, inspect all namespace pods:

```bash
kubectl get pods -n observability
```

**Deployment details:**

```bash
kubectl describe deployment data-prepper \
  -n observability
```

**Logs:**

```bash
kubectl logs deployment/data-prepper \
  -n observability \
  --tail=100
```

**Previously observed state:**

```text
Deployment: data-prepper
Image: opensearchproject/data-prepper:2.16.0
Pod Status: Running
Ready: 1/1
Restart Count: 0
```

**Result:** Data Prepper deployment health was verified during the recorded inspection.

## 11.10 Test 8 — Data Prepper Service Connectivity

**Objective:** Verify that the Data Prepper native trace and metrics ports are reachable inside the Kubernetes cluster.

The configured service hostname is:

```text
data-prepper.observability.svc.cluster.local
```

### Native trace port

```text
21890
```

### Native metrics port

```text
21891
```

A temporary BusyBox pod was used for connectivity testing.

**Native trace test:**

```bash
kubectl run network-debug \
  -n observability \
  --image=busybox:1.36 \
  --restart=Never \
  --rm -it \
  -- nc -zvw3 \
  data-prepper.observability.svc.cluster.local 21890
```

**Native metrics test:**

```bash
kubectl run network-debug \
  -n observability \
  --image=busybox:1.36 \
  --restart=Never \
  --rm -it \
  -- nc -zvw3 \
  data-prepper.observability.svc.cluster.local 21891
```

**Previously observed results:**

```text
Port 21890: Open
Port 21891: Open
```

**Result:** Both native Data Prepper ports were reachable.

<badge color="success">Connectivity verified</badge>

**Important:** A successful TCP connection does not prove that telemetry is successfully decoded, processed or indexed.

## 11.11 Test 9 — Backend Health Endpoint

**Objective:** Verify that the backend application is responding.

**Health endpoint:**

```text
/api/health
```

**Command:**

```bash
curl -i http://localhost:4000/api/health
```

The backend smoke test used a port-forwarded backend endpoint:

```bash
curl -i http://localhost:14001/api/health
```

**Previously observed response:**

```json
{
  "status": "ok"
}
```

**Result:** Backend health endpoint returned HTTP 200 during the smoke test.

<badge color="success">Verified</badge>

## 11.12 Test 10 — Backend API Endpoint

**Objective:** Verify that a business API endpoint responds correctly.

**Endpoint:**

```text
/api/challenges
```

**Command:**

```bash
curl -i http://localhost:4000/api/challenges
```

During the backend smoke test, the port-forwarded endpoint was also tested:

```bash
curl -i http://localhost:14001/api/challenges
```

**Result:** The endpoint returned JSON successfully during the recorded smoke test.

**Validation scope:**

This verifies API availability and response generation. It does not independently prove that all requests produce correctly correlated traces or logs.

## 11.13 Test 11 — Frontend Smoke Test

**Objective:** Verify frontend deployment and API connectivity.

The frontend smoke test involved:

1. Building the frontend Docker image.
2. Loading the image into the Kind cluster.
3. Creating a temporary frontend pod.
4. Validating frontend access.
5. Testing the frontend-to-backend API path.
6. Inspecting telemetry delivered to the Collector.

The frontend API metrics previously observed included:

```text
tdd.frontend.api.requests
tdd.frontend.api.request.duration
```

A recorded metric observation included:

```text
Metric: tdd.frontend.api.requests
Count: 1
```

The request duration histogram also contained a recorded observation of approximately 76 ms.

**Result:** Frontend API telemetry was observed during the smoke test.

## 11.14 Test 12 — Backend Smoke Test

**Objective:** Verify the backend container and its application endpoints.

The backend smoke test involved:

1. Building the backend Docker image.
2. Loading the image into Kind.
3. Creating the temporary backend pod.
4. Port-forwarding the backend endpoint.
5. Calling `/api/health`.
6. Calling `/api/challenges`.
7. Inspecting backend application logs.
8. Inspecting Collector telemetry output.

The following endpoint was tested:

```text
http://localhost:14001/api/health
```

The backend returned:

```json
{
  "status": "ok"
}
```

The `/api/challenges` endpoint also returned JSON.

**Result:** Backend application smoke tests passed during the recorded test session.

## 11.15 Test 13 — OpenSearch Connectivity

**Objective:** Verify that the new OpenSearch instance is accessible.

The new OpenSearch endpoint was exposed locally on port 19200.

**Basic cluster check:**

```bash
curl -sS \
  http://localhost:19200/
```

**Cluster health:**

```bash
curl -sS \
  'http://localhost:19200/_cluster/health?pretty'
```

**Index listing:**

```bash
curl -sS \
  'http://localhost:19200/_cat/indices?v'
```

**Result:** OpenSearch was accessible through the local port-forward during the recorded validation process.

## 11.16 Test 14 — OpenSearch Telemetry Index Validation

**Objective:** Verify whether telemetry documents were indexed.

The following custom telemetry indexes had previously been observed:

| Index | Historical document count |
|---|---:|
| `otel-service-edges` | 29 |
| `otel-logs-2026.12.02` | 60 |
| `otel-traces-2026.12.02` | 87 |
| `otel-metrics-2026.12.02` | 58,258 |

These counts represent a historical observation on December 2, 2026. They are not current document-count guarantees.

**Check indexes:**

```bash
curl -sS \
  'http://localhost:19200/_cat/indices/otel-*?v'
```

**Check one index:**

```bash
curl -sS \
  'http://localhost:19200/otel-traces-2026.12.02/_count?pretty'
```

**Inspect a trace document:**

```bash
curl -sS \
  'http://localhost:19200/otel-traces-2026.12.02/_search?size=1&pretty'
```

**Important fields observed in a trace document:**

```text
traceId
spanId
parentSpanId
durationInNanos
startTime
endTime
resource.attributes.service.name
instrumentationScope.name
```

The recorded backend service name was:

```text
tdd-backend
```

**Result:** Custom telemetry indexes contained documents during the recorded validation.

## 11.17 Test 15 — Native OpenSearch Analytics Indexes

**Objective:** Verify native Data Prepper output separately from custom telemetry indexing.

The following indexes were checked:

```text
otel_metrics
otel-v1-apm-service-map
otel-v1-apm-span-000001
otel-v1-apm-span-000002
otel-v1-apm-span-000003
otel-v1-apm-span-000004
otel-v1-apm-span-000005
otel-v1-apm-span-000006
```

**Previously observed result:**

The native indexes existed, but their document counts were zero during the validation.

**Interpretation:**

- Index existence is not ingestion success.
- Custom trace index data does not prove native trace analytics ingestion.
- Open TCP ports do not prove valid OTLP processing.
- Native service-map generation must be verified independently.

**Current Status:** Native trace and metrics indexing requires further validation.

<badge color="warning">Pending verification</badge>

## 11.18 Test 16 — OpenSearch Dashboards

**Objective:** Verify that indexed telemetry can be explored through Dashboards.

The new Dashboards instance was exposed locally:

```text
http://localhost:15601
```

The following tasks were performed:

1. Opened OpenSearch Dashboards.
2. Created Data Views for telemetry indexes.
3. Opened Discover.
4. Inspected telemetry documents.
5. Created visualizations.
6. Added visualizations to the dashboard.
7. Created a custom service connectivity visualization.

Previously created visualization names included:

```text
Trace Service Distribution
Backend Request Activity
Frontend API Latency Telemetry
TDD Dynamic Service Connectivity Graph
```

**Result:** The dashboard and custom visualizations were created and used to explore the available telemetry data.

## 11.19 Test 17 — Custom Service Connectivity Index

**Objective:** Verify the custom service connectivity data used by the dynamic graph.

The custom index is:

```text
otel-service-edges
```

The associated script is:

```text
scripts/generate-service-edges.js
```

The saved visualization is:

```text
TDD Dynamic Service Connectivity Graph
```

A historical validation showed 29 documents in the custom index.

**Check command:**

```bash
curl -sS \
  'http://localhost:19200/otel-service-edges/_count?pretty'
```

**Important:**

The custom service connectivity index and the native OpenSearch service-map index are separate outputs. Their data counts and validation results must not be mixed.

## 11.20 Test 18 — Logs, Metrics and Traces Validation

The three telemetry signals require separate validation.

| Signal | Validation evidence | Status |
|---|---|---|
| Logs | Custom logs index contained documents | Verified historically |
| Metrics | Custom metrics index contained documents | Verified historically |
| Traces | Custom traces index contained documents | Verified historically |
| Native traces | Native span indexes had zero documents during validation | Pending |
| Native metrics | Native metrics index had zero documents during validation | Pending |
| Native service map | Native service-map index had zero documents during validation | Pending |

### Logs

Logs were observed in:

```text
otel-logs-2026.12.02
```

However, ordinary `console.log()` output is not automatically sent to OpenSearch.

Application logs must be explicitly exported using an OpenTelemetry Logs SDK/exporter or collected from stdout using a configured log collection pipeline.

### Metrics

Custom metrics were observed in:

```text
otel-metrics-2026.12.02
```

Previously observed frontend metrics included:

```text
tdd.frontend.api.requests
tdd.frontend.api.request.duration
```

### Traces

Custom trace documents were observed in:

```text
otel-traces-2026.12.02
```

The recorded trace data included trace and span identifiers, timing fields and service resource attributes.

## 11.21 End-to-End Validation Matrix

| Test | Component | Expected evidence | Recorded status |
|---:|---|---|---|
| 1 | Kubernetes | Pods ready | Data Prepper verified |
| 2 | Collector receiver | OTLP HTTP configured | Verified |
| 3 | Port forwarding | Local port 4318 accessible | Verified during test |
| 4 | Collector receiver | OTLP HTTP response | HTTP 200 observed |
| 5 | Application SDK | Trace generation | Implemented |
| 6 | Collector debug | Trace batches visible | Verified |
| 7 | Data Prepper | Pod healthy | Verified historically |
| 8 | Data Prepper ports | 21890 and 21891 reachable | Verified |
| 9 | Backend health | HTTP 200 | Verified |
| 10 | Backend API | JSON response | Verified |
| 11 | Frontend | API telemetry | Verified historically |
| 12 | Backend | Application smoke test | Verified |
| 13 | OpenSearch | Cluster accessible | Verified historically |
| 14 | Custom indexes | Documents available | Verified historically |
| 15 | Native indexes | Documents available | Pending |
| 16 | Dashboards | Visualizations available | Verified |
| 17 | Custom service graph | Edge documents available | Verified historically |
| 18 | All native signals | Complete ingestion | Pending |

## 11.22 Recommended Final End-to-End Test Sequence

For a fresh validation session, execute the following sequence.

### Step 1 — Check Kubernetes

```bash
kubectl get pods -n observability -o wide
```

### Step 2 — Start Collector Port Forward

```bash
kubectl port-forward \
  -n observability \
  svc/otel-collector \
  4318:4318
```

### Step 3 — Generate Application Traffic

Call the backend endpoints:

```bash
curl -i http://localhost:4000/api/health

curl -i http://localhost:4000/api/challenges
```

Generate frontend API traffic by opening the frontend application and performing a normal API-driven action.

### Step 4 — Check Collector Output

```bash
kubectl logs deployment/otel-collector \
  -n observability \
  --since=10m
```

Look for trace, metric or log batches and exporter errors.

### Step 5 — Check Data Prepper

```bash
kubectl logs deployment/data-prepper \
  -n observability \
  --since=10m
```

Check the pod status and pipeline-related messages.

### Step 6 — Check OpenSearch Indexes

```bash
curl -sS \
  'http://localhost:19200/_cat/indices?v'
```

### Step 7 — Verify Document Counts

Check the relevant custom and native indexes independently.

### Step 8 — Inspect Sample Documents

Verify fields, service names, timestamps, trace identifiers and metric attributes.

### Step 9 — Open Dashboards

```text
http://localhost:15601
```

Select the correct Data View and time range.

### Step 10 — Record Results

For each test, record:

- Date and time.
- Command or test action.
- Expected result.
- Actual result.
- Evidence.
- Pass, fail or pending status.

## 11.23 Test Evidence and Reporting Rules

To avoid incorrect validation conclusions, use the following evidence levels:

| Evidence | What it proves |
|---|---|
| Pod Running | Container is running |
| Pod Ready | Readiness probe passed |
| TCP port open | Network endpoint is reachable |
| Collector debug output | Telemetry reached the Collector debug exporter |
| Data Prepper pipeline startup | Pipeline configuration initialized |
| OpenSearch index exists | Index is present |
| OpenSearch document count greater than zero | Documents are indexed |
| Sample document inspection | Stored document structure can be examined |
| Dashboard visualization | Data can be presented through Dashboards |

A complete end-to-end success requires evidence across the relevant stages, not only a successful pod status or a visible dashboard.

---

# 12. Production Readiness, Security, Maintenance and Future Improvements

## 12.1 Objective

The objective of this section is to define the operational requirements for maintaining the OpenTelemetry and OpenSearch observability platform.

The platform should provide:

- Reliable telemetry collection.
- Consistent logs, metrics and traces.
- Service-level visibility.
- Secure communication between components.
- Persistent storage.
- Backup and recovery capabilities.
- Controlled infrastructure updates.
- Operational troubleshooting.
- Expandability for additional services.

The current implementation contains working components and verified telemetry paths, but some native Data Prepper ingestion paths still require validation before declaring the complete platform production-ready.

## 12.2 Production Architecture

The intended production architecture is:

```text
                    Applications
                         |
             +-----------+-----------+
             |                       |
          Frontend                Backend
             |                       |
             +-----------+-----------+
                         |
                OpenTelemetry SDK
                         |
                         v
               OpenTelemetry Collector
                         |
                         v
                    Data Prepper
                         |
                         v
                    OpenSearch
                         |
                         v
                OpenSearch Dashboards
```

Kubernetes manages the application and observability workloads.

FluxCD manages the GitOps infrastructure configuration, subject to the project's controlled reconciliation process.

## 12.3 Production Readiness Checklist

| Area | Requirement | Current status |
|---|---|---|
| Application instrumentation | Frontend and backend instrumentation | Implemented |
| Trace collection | Collector trace reception | Verified |
| Metrics collection | Custom metrics indexing | Verified historically |
| Logs collection | Custom logs indexing | Verified historically |
| Data Prepper | Deployment health | Verified historically |
| Native trace ingestion | Native span documents | Pending |
| Native metrics ingestion | Native metrics documents | Pending |
| Native service map | Service-map documents | Pending |
| OpenSearch | Persistent storage | Configured |
| OpenSearch Dashboards | Visualizations and dashboard | Implemented |
| GitOps | Infrastructure manifests | Maintained |
| Backup | Backup archive and snapshot | Existing backup evidence |
| Restore | Recovery test | Not verified |
| Authentication | End-to-end security review | Pending |
| TLS | Component-to-component TLS review | Pending |
| Resource monitoring | Capacity and usage review | Pending |

## 12.4 Security Considerations

Security must be reviewed across all application and infrastructure layers.

### 12.4.1 OpenSearch Security

OpenSearch should not be exposed publicly without appropriate authentication and network restrictions.

Recommended controls:

- Enable and verify authentication.
- Use role-based access control.
- Restrict administrative access.
- Avoid sharing administrative credentials.
- Protect OpenSearch endpoints.
- Review access permissions for Dashboards users.
- Store credentials in Kubernetes Secrets or an approved secret-management system.

The actual authentication configuration must be verified against the deployed OpenSearch manifests before documenting it as enabled.

### 12.4.2 OpenSearch Dashboards Security

Dashboards provide access to logs, traces, metrics and potentially sensitive application information.

Recommended controls:

- Restrict access to authorized users.
- Use role-based permissions.
- Avoid exposing Dashboards directly to the public internet.
- Protect saved objects and data views.
- Review user access periodically.

### 12.4.3 OpenTelemetry Collector Security

The Collector receives telemetry from applications and forwards it to Data Prepper.

Recommended controls:

- Restrict access to OTLP receiver ports.
- Avoid unnecessary external exposure.
- Use TLS for communication where required.
- Validate authentication requirements for remote clients.
- Monitor rejected telemetry and exporter errors.

The current Collector-to-Data Prepper exporters were configured with insecure transport. This is suitable only for an appropriately protected internal network and must be reviewed before production exposure.

### 12.4.4 Data Prepper Security

Data Prepper processes telemetry and sends it to OpenSearch.

Recommended controls:

- Restrict access to ports 21893, 21890 and 21891.
- Allow connections only from intended workloads.
- Configure secure OpenSearch sink credentials.
- Protect pipeline configuration.
- Avoid exposing ingestion ports publicly.
- Review plugin compatibility and deprecation warnings.

### 12.4.5 Application Security

Application telemetry can contain sensitive information.

Do not record:

- Passwords.
- Access tokens.
- Refresh tokens.
- Session secrets.
- Authorization headers.
- Personal information that is not required for debugging.
- Database credentials.
- Payment information.

Sensitive values should be filtered or redacted before telemetry export.

## 12.5 Application Logging Standards

Frontend and backend applications should follow consistent logging practices.

Recommended log levels:

| Level | Purpose |
|---|---|
| DEBUG | Detailed development and diagnostic information |
| INFO | Normal application activity |
| WARN | Unexpected but recoverable situations |
| ERROR | Failed operations and exceptions |
| FATAL | Critical failures requiring immediate attention |

### Recommended Structured Log Fields

```json
{
  "timestamp": "2026-12-04T10:30:00.000Z",
  "level": "INFO",
  "service.name": "tdd-backend",
  "message": "API request completed",
  "traceId": "example-trace-id",
  "spanId": "example-span-id",
  "http.method": "GET",
  "http.route": "/api/health",
  "http.status_code": 200
}
```

This is a recommended example schema, not a claim that every field is currently emitted by the application.

### Log Correlation

Where available, logs should include:

- `traceId`
- `spanId`
- `service.name`
- Timestamp
- Log level
- Request or operation name

This allows developers to move from an application log to its corresponding distributed trace.

### Important Logging Requirement

Calling `console.log()` does not automatically send application logs to OpenSearch.

A complete application logging implementation requires either:

1. An OpenTelemetry Logs SDK and OTLP exporter.
2. A configured stdout collection agent or equivalent log pipeline.

The actual method used must be verified for each application.

## 12.6 Resource Management

Observability workloads consume CPU, memory and persistent storage.

Resource requirements should be monitored to avoid affecting application workloads.

### Data Prepper

Previously observed resource configuration:

| Resource | Configuration |
|---|---|
| CPU limit | 2 |
| Memory request | 500m |
| Memory limit | 3Gi |

These are recorded configuration values and should be reviewed against actual workload demand.

### OpenSearch

Monitor:

- JVM heap usage.
- CPU utilization.
- Memory utilization.
- Disk utilization.
- Cluster health.
- Shard allocation.
- Index growth.
- Query latency.
- Indexing latency.

### OpenTelemetry Collector

Monitor:

- Received spans.
- Received metrics.
- Received logs.
- Exported telemetry.
- Failed exports.
- Queue capacity.
- Memory limiter activity.
- Dropped telemetry.

### Kubernetes

Useful commands:

```bash
kubectl top pods -n observability
```

```bash
kubectl top nodes
```

```bash
kubectl get pods -n observability
```

These commands require the Kubernetes Metrics API to be available.

## 12.7 Persistent Storage and Backup Strategy

OpenSearch data must be protected because it contains historical observability information.

The implementation maintains separate storage for the previous and new OpenSearch instances.

```text
Old OpenSearch
    |
    +-- opensearch-data

New OpenSearch
    |
    +-- opensearch-v3-data
```

### Existing Backup References

Backup archive:

```text
~/Downloads/opensearch-data-backup-20261202.tar.gz
```

Snapshot:

```text
pre_upgrade_20261202
```

Snapshot repository:

```text
/mnt/opensearch-snapshots
```

### Recommended Backup Strategy

1. Take regular OpenSearch snapshots.
2. Store backups outside the primary OpenSearch data volume.
3. Maintain backup retention policies.
4. Verify snapshot completion.
5. Test restoration in a separate environment.
6. Document the recovery procedure.
7. Preserve the old OpenSearch data until migration and recovery requirements are satisfied.

### Recovery Validation

A backup is not considered fully validated merely because the archive or snapshot exists.

A recovery test should confirm:

- Snapshot can be accessed.
- Required indexes can be restored.
- Restored documents are readable.
- Dashboards can access restored data.
- Application telemetry can continue indexing.

**Current status:** Backup artifacts were previously recorded, but a complete restore test has not been verified.

## 12.8 GitOps Maintenance

The infrastructure source of truth is maintained under:

```text
devops/flux/infrastructure/
```

Important paths include:

```text
devops/flux/infrastructure/
├── data-prepper/
├── otel-collector/
├── opensearch-v3/
└── kustomization.yaml
```

### Configuration Validation

Before infrastructure changes:

```bash
kubectl kustomize devops/flux/infrastructure \
  > /tmp/infrastructure-rendered.yaml
```

Check whitespace and formatting:

```bash
git diff --check
```

Inspect pending changes:

```bash
git status --short
```

### Controlled Deployment

The `tdd-infrastructure` Flux Kustomization was intentionally left suspended during the recorded work.

Do not resume it automatically.

Any future reconciliation must be reviewed and explicitly approved because it can affect additional infrastructure resources.

## 12.9 Maintenance Procedures

### Daily Operational Checks

Recommended checks:

- Observability pod status.
- Collector restart count.
- Data Prepper restart count.
- OpenSearch cluster health.
- Disk usage.
- Recent indexing activity.
- Dashboard availability.

### Weekly Checks

Recommended checks:

- Index growth.
- Storage utilization.
- Data Prepper warnings.
- Collector exporter failures.
- OpenSearch shard allocation.
- Unusual telemetry volume.
- Application logging quality.

### Monthly Checks

Recommended checks:

- Backup completion.
- Restore testing according to recovery policy.
- Retention policy review.
- Security configuration review.
- Resource capacity review.
- Deprecated plugin compatibility review.
- Infrastructure manifest review.

These are recommended operational routines, not evidence that scheduled checks are currently configured.

## 12.10 Index Lifecycle and Retention

Telemetry data can grow quickly, particularly metrics and trace indexes.

A retention policy should be defined according to:

- Business requirements.
- Debugging requirements.
- Available storage.
- Compliance requirements.
- Indexing volume.
- Query performance.

Recommended areas to review:

| Data type | Retention consideration |
|---|---|
| Logs | Operational and debugging requirements |
| Traces | Distributed request investigation requirements |
| Metrics | Trend and capacity analysis requirements |
| Service edges | Service relationship history requirements |

Index State Management or another supported retention mechanism can be evaluated for automated lifecycle management.

No specific retention period should be considered configured until it is verified in the deployed environment.

## 12.11 Dashboard Maintenance

The primary dashboard objective is to show service connectivity and telemetry flow.

The dashboard should prioritize:

1. Frontend-to-backend connectivity.
2. Service relationships.
3. Logs and error activity.
4. Trace visibility.
5. API request metrics.
6. Latency and performance trends.

Avoid creating unnecessary standalone visualizations.

### Recommended Dashboard Structure

```text
TDD Observability Dashboard
│
├── Service Connectivity
│   ├── Frontend
│   ├── Backend
│   └── Service Relationships
│
├── Logs
│   ├── Application Logs
│   └── Error Logs
│
├── Traces
│   ├── Trace Distribution
│   ├── Service Activity
│   └── Request Flow
│
└── Metrics
    ├── API Requests
    └── API Latency
```

The custom connectivity visualization should remain distinguishable from the native OpenSearch service map until native ingestion is verified.

## 12.12 Future Improvements

The following improvements are recommended for the next development phase.

### 1. Complete Native Trace Ingestion

Investigate why native span indexes remain empty.

Validate:

- OTLP protocol compatibility.
- Collector exporter configuration.
- Data Prepper source plugin compatibility.
- Pipeline processing.
- OpenSearch sink output.
- Index document counts.

Do not assume that TCP connectivity proves successful ingestion.

### 2. Complete Native Metrics Ingestion

Investigate the native metrics pipeline.

Validate:

- OTLP metrics payload reception.
- Native metrics source compatibility.
- Metrics processor behavior.
- OpenSearch sink output.
- Indexed document structure.

### 3. Complete Native Service Map

Once native trace ingestion works, validate native service-map generation.

Verify:

- Service names.
- Parent-child span relationships.
- Service dependency relationships.
- Native service-map index document counts.
- Dashboard visualization.

### 4. Standardize Application Logs

Implement consistent structured logging across frontend and backend.

Include trace correlation fields where available.

Ensure that sensitive values are redacted.

### 5. Improve Alerting

Evaluate alerts for:

- OpenSearch cluster health.
- High disk usage.
- Collector exporter failures.
- Data Prepper pod failures.
- Application error-rate increases.
- High API latency.
- Missing telemetry.

Alert thresholds must be defined using actual workload baselines.

### 6. Review TLS and Authentication

Review the security configuration between:

- Applications and Collector.
- Collector and Data Prepper.
- Data Prepper and OpenSearch.
- Users and OpenSearch Dashboards.

### 7. Automate Validation

Create repeatable smoke tests for:

- Application health.
- Collector receiver availability.
- Data Prepper availability.
- OpenSearch connectivity.
- Telemetry document indexing.
- Dashboard accessibility.

### 8. Review Data Prepper Plugin Deprecations

Evaluate migration from the deprecated source plugin names:

```text
otel_trace_source
otel_metrics_source
```

to the suggested names:

```text
otlp_traces
otlp_metrics
```

Test compatibility before changing the deployed pipelines.

## 12.13 Remaining Work and Priority

| Priority | Task | Status |
|---|---|---|
| High | Verify native trace indexing | Pending |
| High | Verify native metrics indexing | Pending |
| High | Verify native service-map generation | Pending |
| High | Review OpenSearch authentication and TLS | Pending |
| Medium | Complete application structured logging | Review required |
| Medium | Review deprecated Data Prepper plugins | Pending |
| Medium | Test OpenSearch snapshot restoration | Pending |
| Medium | Define index retention policy | Pending |
| Medium | Review resource utilization | Pending |
| Low | Automate recurring smoke tests | Recommended |
| Low | Expand dashboard for additional services | Future improvement |

## 12.14 Final Production Readiness Assessment

The implementation has established the major observability components and demonstrated several important telemetry paths.

### Verified or Previously Observed

- Frontend and backend instrumentation.
- OpenTelemetry Collector OTLP HTTP receiver.
- Application trace batches reaching Collector debug output.
- Data Prepper deployment health.
- Native Data Prepper TCP port connectivity.
- Backend health endpoint.
- Backend API response.
- Custom telemetry indexes containing documents.
- OpenSearch Dashboards visualizations.
- Custom service connectivity index.

### Still Requiring Verification

- Complete native trace ingestion.
- Complete native metrics ingestion.
- Native service-map generation.
- End-to-end application log export method.
- Backup restoration.
- Production authentication and TLS configuration.
- Index retention and alerting policies.

**Final assessment:**

The observability infrastructure and custom telemetry flow have been implemented and partially validated. The complete native OpenSearch trace and metrics analytics pipeline, together with production security and recovery checks, must be validated before the platform is declared fully production-ready.

---









