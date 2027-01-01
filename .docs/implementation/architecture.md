# Architecture

The local environment has two planes: host Compose and a k3d cluster named `red-rover`.

| Plane | Pieces |
| --- | --- |
| Host Compose | MinIO, one-shot lake seed, admin workbench |
| k3d | Namespaces, ClickHouse, LiteLLM, document hub, graph processes, harness processes, observability |

Sibling repositories supply images and seed data. This repository supplies the laptop wiring.

```mermaid
flowchart LR
  Admin["Admin :4180"]
  Hub["document-hub.foundations.svc:4177"]
  GW["semantic-gateway.foundations.svc:8080"]
  Harness["harness.foundations.svc:8080"]
  LLM["litellm.foundations.svc:4000"]
  CH["clickhouse-data.data.svc"]
  S3["MinIO host.k3d.internal:9000"]

  Admin --> Hub
  Admin --> Harness
  Hub --> S3
  Hub --> GW
  Harness --> Hub
  Harness --> GW
  Harness --> LLM
  Harness --> CH
  GW --> CH
```

## Ownership

| Repository | Owns |
| --- | --- |
| `red-rover-local` | Compose, k3d profile, local ClickHouse, local LiteLLM, local hub manifests, observability values, admin workbench, bootstrap scripts |
| `red-rover-hub` | Document service image, seed corpus, executable registry |
| `red-rover-graph` | Graph image and `deploy/local/` for projector, runtime, and gateway |
| `red-rover-agent-harness` | Harness image and `deploy/local/` for five harness processes |
| `red-rover-gitops` | Tenant cluster desired state. This local profile copies names and ports from that contract and does not apply GitOps |

## Cluster DNS used by local workloads

| Name | Use |
| --- | --- |
| `document-hub.foundations.svc:4177` | Harness and `up.sh` recompute |
| `semantic-gateway.foundations.svc:8080` | Hub and harness |
| `projector.foundations.svc:8080` | Hub projection requests |
| `litellm.foundations.svc:4000` | Harness model calls |
| `clickhouse-data.data.svc.cluster.local` | Graph, harness, Grafana, collectors, migrate Job |
| `host.k3d.internal:9000` | S3 API on host MinIO |
| `collector-gateway.observability.svc:4317` | OTLP from hub, graph, harness, LiteLLM |

Local hub Service port is `4177`. Tenant GitOps also points harness at `document-hub.foundations.svc:4177`. Local hub NodePort is `30477`, published on host `4177`.

## Auth

Local hub, graph, and harness control set `REQUIRE_AUTH=false`. Other harness local processes omit that variable. The admin client sends JSON and no bearer token.

## Data stores

| Store | Local stand-in |
| --- | --- |
| Document lake | MinIO buckets `red-rover-local-foundation` and `red-rover-local-products` |
| Graph and harness records | ClickHouse in namespace `data` |
| Logs and traces | Loki and Tempo on `red-rover-local-telemetry`, plus ClickHouse `telemetry` and `audit` |
| Model gateway | LiteLLM image `ghcr.io/berriai/litellm:main-latest` |
