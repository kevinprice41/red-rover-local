# Architecture

The local environment has two planes: host Compose and the Rancher Desktop Kubernetes cluster. Charts come from the sibling GitOps catalog. Application manifests live in this repository and in sibling `deploy/local` trees.

| Plane | Pieces |
| --- | --- |
| Host Compose | MinIO, one-shot lake seed, admin workbench |
| Rancher Desktop Kubernetes | Namespaces `acme` and `acme-primary` identity, ClickHouse, Keycloak, RBAC, LiteLLM, document hub, graph processes, harness processes, foundation, observability |

Sibling repositories supply images and seed data. This repository supplies the laptop wiring. GitOps supplies chart names, versions, and vendored chart directories. This repository does not install Flux.

```mermaid
flowchart LR
  Admin["Admin :4180"]
  Found["foundation :8085"]
  Hub["document-hub.foundations.svc:4177"]
  GW["semantic-gateway.foundations.svc:8080"]
  Harness["harness.foundations.svc:8080"]
  LLM["litellm.foundations.svc:4000"]
  CH["clickhouse-data.data.svc"]
  S3["MinIO host.rancher-desktop.internal:9000"]
  KC["keycloak.identity.svc:8080"]
  RBAC["rbac.foundations.svc:8080"]

  Admin --> Hub
  Admin --> Harness
  Admin --> KC
  Admin --> RBAC
  Found --> KC
  Found --> RBAC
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
  Found --> KC
```

## Ownership

| Repository | Owns |
| --- | --- |
| `red-rover-local` | Compose, Rancher Desktop profile, local ClickHouse, local namespaces, local hub, foundation, and RBAC manifests, chart value overlays, observability values, admin workbench, bootstrap scripts |
| `red-rover-gitops` | Tenant cluster desired state and the vendored chart catalog. This local profile reads that catalog and does not apply GitOps waves |
| `red-rover-hub` | Document service image, seed corpus, executable registry |
| `red-rover-graph` | Graph image and `deploy/local/` for projector, runtime, and gateway |
| `red-rover-agent-harness` | Harness image and `deploy/local/` for five harness processes |
| `red-rover-rbac` | RBAC image |
| `red-rover-foundation` | Foundation admin image |

## Cluster DNS used by local workloads

| Name | Use |
| --- | --- |
| `document-hub.foundations.svc:4177` | Harness and `up.sh` recompute |
| `semantic-gateway.foundations.svc:8080` | Hub and harness |
| `projector.foundations.svc:8080` | Hub projection requests |
| `litellm.foundations.svc:4000` | Harness model calls |
| `clickhouse-data.data.svc.cluster.local` | Graph, harness, RBAC, Grafana, collectors, migrate Job |
| `host.rancher-desktop.internal:9000` | S3 API on host MinIO |
| `collector-gateway.observability.svc:4317` | OTLP from hub, graph, harness, LiteLLM |
| `keycloak.identity.svc:8080` | Issuer, JWKS, and Keycloak admin URL |
| `rbac.foundations.svc:8080` | Grant resolution |
| `foundation.foundations.svc:8080` | Foundation admin process. Host LoadBalancer `foundation-host` on `8085` |

Host LoadBalancer Services publish hub `4177`, harness `8080`, gateway `8081`, projector `8082`, runtime `8083`, ClickHouse `8123`, LiteLLM `4000`, Grafana `3000`, Prometheus `9090`, Keycloak `8088`, RBAC `8084`, and foundation `8085`.

## Auth

Foundation and RBAC manifests set `REQUIRE_AUTH=true`. Hub, gateway, and harness manifests still set `REQUIRE_AUTH=false` so `up.sh` can project the lake. After project and recompute, `up.sh` sets `REQUIRE_AUTH=true` plus issuer, JWKS, RBAC URL, and the matching audience on hub, gateway, harness, registry, session, orchestrator, and worker.

Projector and runtime stay `REQUIRE_AUTH=false`.

The workbench Compose default `AUTH` is `false`. When `AUTH=true`, the admin server password-grants `AUTH_USER` and `AUTH_PASSWORD` against client `document-hub` and attaches the access token on hub, gateway, harness, projector, and RBAC proxies. Until those two variables are set, the admin server sends no bearer token.

## Data stores

| Store | Local stand-in |
| --- | --- |
| Document lake | MinIO buckets `red-rover-local-foundation` and `red-rover-local-products` |
| Graph and harness records | ClickHouse in namespace `data` |
| RBAC groups, roles, and grants | ClickHouse database `rbac` |
| Logs and traces | Loki and Tempo on `red-rover-local-telemetry`, plus ClickHouse `telemetry` and `audit` |
| Model gateway | GitOps chart `litellm-helm` `1.110.4` |
| Identity | Keycloak chart `keycloakx` `7.4.1`, image `26.8.4`, realm `red-rover` |
| Keycloak database | CloudNativePG Cluster `keycloak-db` |
