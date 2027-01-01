# Architecture

The local environment has two planes: host Compose and a k3d cluster named `red-rover`.

| Plane | Pieces |
| --- | --- |
| Host Compose | MinIO, one-shot lake seed, admin workbench |
| k3d | Namespaces, ClickHouse, LiteLLM, document hub, graph processes, harness processes, observability |
| k3d when `AUTH=true` | Keycloak in `identity`, RBAC in `foundations` |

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
  KC["keycloak.identity.svc:8080"]
  RBAC["rbac.foundations.svc:8080"]

  Admin --> Hub
  Admin --> Harness
  Admin --> KC
  Admin --> RBAC
  Hub --> S3
  Hub --> GW
  Harness --> Hub
  Harness --> GW
  Harness --> LLM
  Harness --> CH
  GW --> CH
  RBAC --> CH
  Hub --> RBAC
  GW --> RBAC
  Harness --> RBAC
  Hub --> KC
  GW --> KC
  Harness --> KC
  RBAC --> KC
```

Keycloak and RBAC run only on the `AUTH=true` profile.

## Ownership

| Repository | Owns |
| --- | --- |
| `red-rover-local` | Compose, k3d profile, local ClickHouse, local LiteLLM, local hub manifests, local Keycloak, local RBAC manifests, observability values, admin workbench, bootstrap scripts |
| `red-rover-hub` | Document service image, seed corpus, executable registry |
| `red-rover-graph` | Graph image and `deploy/local/` for projector, runtime, and gateway |
| `red-rover-agent-harness` | Harness image and `deploy/local/` for five harness processes |
| `red-rover-rbac` | RBAC image used when `AUTH=true` |
| `red-rover-gitops` | Tenant cluster desired state. This local profile copies names and ports from that contract and does not apply GitOps |

## Cluster DNS used by local workloads

| Name | Use |
| --- | --- |
| `document-hub.foundations.svc:4177` | Harness and `up.sh` recompute |
| `semantic-gateway.foundations.svc:8080` | Hub and harness |
| `projector.foundations.svc:8080` | Hub projection requests |
| `litellm.foundations.svc:4000` | Harness model calls |
| `clickhouse-data.data.svc.cluster.local` | Graph, harness, RBAC, Grafana, collectors, migrate Job |
| `host.k3d.internal:9000` | S3 API on host MinIO |
| `collector-gateway.observability.svc:4317` | OTLP from hub, graph, harness, LiteLLM |
| `keycloak.identity.svc:8080` | Issuer and JWKS when `AUTH=true` |
| `rbac.foundations.svc:8080` | Grant resolution when `AUTH=true` |

Local hub Service port is `4177`. Tenant GitOps also points harness at `document-hub.foundations.svc:4177`. Local hub NodePort is `30477`, published on host `4177`. Keycloak NodePort is `30808`, published on host `8088`. RBAC NodePort is `30884`, published on host `8084`.

## Auth

Default `up.sh` keeps `REQUIRE_AUTH=false` on hub, graph, harness control, and the split harness processes. RBAC manifests also default to `REQUIRE_AUTH=false`. The admin client sends JSON. The admin server adds no bearer token on the default profile.

`AUTH=true` starts Keycloak `26.8.4` and RBAC, then sets `REQUIRE_AUTH=true` on hub, gateway, harness control, registry, session, orchestrator, worker, and rbac. Projector and runtime stay `REQUIRE_AUTH=false`. Admin then password-grants `AUTH_USER` and `AUTH_PASSWORD` against client `document-hub` and attaches the access token on hub, gateway, harness, projector, and RBAC proxies. Until those two variables are set, the admin server sends no bearer token.

## Data stores

| Store | Local stand-in |
| --- | --- |
| Document lake | MinIO buckets `red-rover-local-foundation` and `red-rover-local-products` |
| Graph and harness records | ClickHouse in namespace `data` |
| RBAC groups, roles, and grants | ClickHouse database `rbac` |
| Logs and traces | Loki and Tempo on `red-rover-local-telemetry`, plus ClickHouse `telemetry` and `audit` |
| Model gateway | LiteLLM image `ghcr.io/berriai/litellm:main-latest` |
| Identity when `AUTH=true` | Keycloak realm `red-rover` |
