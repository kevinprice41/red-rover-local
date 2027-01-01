# Kubernetes namespaces: local cluster contract

## Requirements overview

The Kubernetes tab requires this laptop shape, matching the tenant cluster:

1. Foundation applications run in a protected `foundations` namespace.
2. Client applications run in a client application namespace and reach foundations only through the foundations interface.
3. Client data runs in a separate client data namespace.
4. Local stand-ins for AWS, MinIO and host credentials, are reached from foundations workloads. Client namespaces do not receive those credentials.

The laptop has one synthetic client, `local`, matching current `CLIENT_ID=local`.

## Current state

[`cluster/namespaces.yaml`](../../../cluster/namespaces.yaml) creates the GitOps workload namespaces:

| Namespace | Current local workloads |
| --- | --- |
| `apps` | `document-hub` |
| `agents` | harness processes |
| `knowledge` | projector, semantic-runtime, semantic-gateway |
| `inference` | LiteLLM |
| `data` | ClickHouse |
| `identity` | none |
| `observability` | collectors and Grafana stack |
| `observability-node` | node collectors |

Hub is a foundation application currently placed in the same namespace GitOps uses for client products.

Current DNS used by local workloads:

| Name | Use |
| --- | --- |
| `document-hub.apps.svc:4177` | Harness and `up.sh` recompute |
| `semantic-gateway.knowledge.svc:8080` | Hub and harness |
| `projector.knowledge.svc:8080` | Hub |
| `semantic-runtime.knowledge.svc:8080` | Gateway |
| `harness.agents.svc:8080` | Eval, when present |
| `litellm.inference.svc:4000` | Harness |
| `clickhouse-data.data.svc.cluster.local` | Graph, harness, Grafana, collectors |

Sibling local profiles hardcode the old namespaces:

- `red-rover-hub` deploy and [`cluster/hub/kustomization.yaml`](../../../cluster/hub/kustomization.yaml): `apps`
- `red-rover-graph/deploy/local`: `knowledge`
- `red-rover-agent-harness/deploy/local`: `agents`

[`scripts/up.sh`](../../../scripts/up.sh) waits on those namespaces. [`scripts/apply-inference-secret.sh`](../../../scripts/apply-inference-secret.sh) writes Secret `litellm` into `inference` and `agents`.

## Target namespace contract

| Namespace | Local contents |
| --- | --- |
| `foundations` | document-hub, graph processes, harness processes, LiteLLM, foundations interface Service |
| `data` | Foundation ClickHouse |
| `local` | Client application namespace for the laptop client. Empty until a local product is attached |
| `local-data` | Client data namespace for the laptop client. Empty until a local product data store is attached |
| `identity` | Keep. Still unused locally |
| `observability`, `observability-node` | Keep |

Retire local namespaces `apps`, `agents`, `knowledge`, and `inference`.

```mermaid
flowchart TB
  subgraph k3d [k3d cluster red-rover]
    Foundations[foundations]
    Data[data]
    LocalApps[local]
    LocalData[local-data]
    Obs[observability]
  end

  Hub[document-hub] --> Foundations
  Graph[projector runtime gateway] --> Foundations
  Harness[harness processes] --> Foundations
  LLM[LiteLLM] --> Foundations
  CH[ClickHouse] --> Data
  Admin[Admin on host] --> Hub
  Hub --> MinIO[MinIO on host]
  Graph --> MinIO
  Graph --> CH
  Harness --> Hub
  Harness --> Graph
  Harness --> LLM
  LocalApps -->|"interface.foundations.svc"| Foundations
  LocalApps --> LocalData
```

Target DNS:

| Name | Use |
| --- | --- |
| `interface.foundations.svc` | Only foundations address a client namespace may call |
| `document-hub.foundations.svc:4177` | Harness, admin path inside the cluster, `up.sh` recompute |
| `semantic-gateway.foundations.svc:8080` | Hub and harness |
| `projector.foundations.svc:8080` | Hub |
| `semantic-runtime.foundations.svc:8080` | Gateway |
| `harness.foundations.svc:8080` | Local callers of harness control |
| `litellm.foundations.svc:4000` | Harness |
| `clickhouse-data.data.svc.cluster.local` | Unchanged |

Host ports stay the same. NodePorts still publish hub `4177`, harness `8080`, gateway `8081`, projector `8082`, runtime `8083`, ClickHouse `8123`, LiteLLM `4000`.

## New and enhanced

### New

- Namespaces `foundations`, `local`, and `local-data`
- Service `interface` in `foundations` as the client entry. Until the later Foundation Interface design lands, this Service may select document-hub so the laptop has a reachable interface address
- Local NetworkPolicy is optional on k3d. The namespace split still has to match GitOps so sibling manifests and DNS stay aligned

### Enhanced

- [`cluster/namespaces.yaml`](../../../cluster/namespaces.yaml)
- Hub kustomization and workloads: `apps` becomes `foundations`
- ConfigMaps `knowledge-storage` and `harness`: move into `foundations`
- LiteLLM manifests and secret script: `inference` and `agents` become `foundations`
- [`scripts/up.sh`](../../../scripts/up.sh) waits and execs
- Sibling graph and harness local kustomizations, called from `up.sh`
- Observability scrape targets if they select namespace names

### Unchanged

- k3d cluster name and host ports
- ClickHouse in `data`
- MinIO on the host
- Auth remains off locally
- Observability namespaces

## Required changes

### Namespaces

Replace the workload namespace list in `cluster/namespaces.yaml`. Keep pod-security labels:

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: foundations
  labels:
    red-rover.io/metrics: "true"
    pod-security.kubernetes.io/enforce: restricted
    pod-security.kubernetes.io/audit: restricted
    pod-security.kubernetes.io/warn: restricted
---
apiVersion: v1
kind: Namespace
metadata:
  name: local
  labels:
    red-rover.io/metrics: "true"
    red-rover.io/client: local
    pod-security.kubernetes.io/enforce: restricted
    pod-security.kubernetes.io/audit: restricted
    pod-security.kubernetes.io/warn: restricted
---
apiVersion: v1
kind: Namespace
metadata:
  name: local-data
  labels:
    red-rover.io/metrics: "true"
    red-rover.io/client: local
    pod-security.kubernetes.io/enforce: baseline
```

Keep `data`, `identity`, `observability`, and `observability-node` as they are today.

### Hub

[`cluster/hub/kustomization.yaml`](../../../cluster/hub/kustomization.yaml):

```yaml
namespace: foundations
```

[`cluster/hub/workloads.yaml`](../../../cluster/hub/workloads.yaml): every object namespace `foundations`. Gateway and projector URLs:

```yaml
value: http://semantic-gateway.foundations.svc:8080
value: http://projector.foundations.svc:8080
```

### ConfigMaps

[`cluster/config/knowledge-storage.yaml`](../../../cluster/config/knowledge-storage.yaml) namespace `foundations`. ClickHouse host stays `clickhouse-data.data.svc.cluster.local`.

[`cluster/config/harness.yaml`](../../../cluster/config/harness.yaml) namespace `foundations`.

### LiteLLM

[`cluster/inference/kustomization.yaml`](../../../cluster/inference/kustomization.yaml) and [`cluster/inference/litellm.yaml`](../../../cluster/inference/litellm.yaml): namespace `foundations`. Comment that currently says `litellm.inference.svc:4000` becomes `litellm.foundations.svc:4000`.

[`scripts/apply-inference-secret.sh`](../../../scripts/apply-inference-secret.sh):

```sh
kubectl -n foundations create secret generic litellm \
```

Write the harness copy of that Secret into `foundations` as well.

### Bootstrap

[`scripts/up.sh`](../../../scripts/up.sh) replacements:

| Current | Target |
| --- | --- |
| `kubectl -n inference rollout ... litellm` | `kubectl -n foundations` |
| `kubectl -n apps rollout ... document-hub` | `kubectl -n foundations` |
| `kubectl -n knowledge rollout ...` | `kubectl -n foundations` |
| `http://document-hub.apps.svc:4177/v1/status` | `http://document-hub.foundations.svc:4177/v1/status` |

ClickHouse commands stay `kubectl -n data`.

### Sibling repositories

`up.sh` applies sibling local profiles. Those profiles must move in the same implementation:

| Repository | Current kustomize namespace | Target |
| --- | --- | --- |
| `red-rover-hub` | `apps` | `foundations` |
| `red-rover-graph` | `knowledge` | `foundations` |
| `red-rover-agent-harness` | `agents` | `foundations` |

Harness local env currently uses `GATEWAY_URL=http://semantic-gateway.knowledge.svc:8080`, `DOCUMENT_HUB_URL=http://document-hub.apps.svc:4177`, `LITELLM_URL=http://litellm.inference.svc:4000`, `REGISTRY_URL=http://registry.agents.svc:8080`. All of those names move to `foundations`.

### Observability

[`cluster/observability/values/monitoring.yaml`](../../../cluster/observability/values/monitoring.yaml) and collector values keep ClickHouse DNS. If a scrape or dashboard query filters on `knowledge`, `agents`, `apps`, or `inference`, change that filter to `foundations`.

## Data model

No local record schema changes. Namespace names in manifests, scripts, and DNS change. ClickHouse users and databases stay as they are.

## References needed for implementation

| Artifact | Why |
| --- | --- |
| Kubernetes tab, `red-rover-foundation/.docs/red-rover-foundation.drawio` | Requirements |
| [`cluster/namespaces.yaml`](../../../cluster/namespaces.yaml) | Current laptop namespaces |
| [`cluster/kustomization.yaml`](../../../cluster/kustomization.yaml) | Apply order |
| [`scripts/up.sh`](../../../scripts/up.sh) | Namespace waits and hub status URL |
| [`scripts/apply-inference-secret.sh`](../../../scripts/apply-inference-secret.sh) | Secret namespaces |
| [`.docs/implementation/cluster.md`](../../implementation/cluster.md) | Current namespace table |
| [`.docs/implementation/workloads.md`](../../implementation/workloads.md) | Sibling DNS and namespaces |
| GitOps companion design | Tenant names this laptop copies |
| Sibling local deploy kustomizations | Graph, harness, and hub namespaces |

## Tests

This repository has no automated test suite. Implementation should add a namespace check that can run after `up.sh`.

Recommended checks:

1. `kubectl get ns` lists `foundations`, `data`, `local`, `local-data`, `observability`. It does not list `apps`, `agents`, `knowledge`, or `inference`.
2. `kubectl -n foundations get deploy` shows `document-hub`, `projector`, `semantic-runtime`, `semantic-gateway`, `harness`, and `litellm`.
3. Host health checks in [`scripts/status.sh`](../../../scripts/status.sh) still pass on the same ports.
4. From a pod in `local`, `interface.foundations.svc` resolves. Direct calls to ClickHouse from `local` are out of contract.
5. `sh -n` on changed scripts.
6. Admin `npm run build` if admin URLs change. Current admin talks to host ports, so it may need no change.

## Lint and related checks

Recommended checks:

- `kubectl kustomize cluster` and `kubectl kustomize cluster/hub` succeed
- YAML parse of changed manifests
- `sh -n` on `scripts/up.sh` and `scripts/apply-inference-secret.sh`
- Search the repository for leftover `apps.svc`, `agents.svc`, `knowledge.svc`, and `inference.svc`

Keep the current shell style: `set -eu`, explicit namespace flags, and no extra frameworks.
