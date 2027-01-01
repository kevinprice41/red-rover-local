# Flows

## Bootstrap

```mermaid
flowchart TB
  Require[require.sh]
  Catalog[sibling GitOps versions.yaml]
  Compose[Compose minio and admin]
  Seed[minio-seed]
  Cluster[k3d cluster]
  DNS[CoreDNS host.k3d.internal]
  Apply[kubectl apply -k cluster]
  Secret[LiteLLM secrets]
  CH[ClickHouse restart and migrate]
  Charts[install-charts.sh]
  RBAC[rbac image]
  Graph[graph local-build]
  Harness[harness local-build]
  Hub[document-hub image]
  Found[foundation image]
  Project[projector /project]
  Recompute[runtime /recompute per product]
  Ready[foundation /readyz]
  Enable[REQUIRE_AUTH=true on hub gateway harness]
  Check[check-namespaces.sh]
  Require --> Catalog --> Compose --> Seed --> Cluster --> DNS --> Apply --> Secret --> CH --> Charts
  Charts --> RBAC --> Graph --> Harness --> Hub --> Found --> Project --> Recompute --> Ready --> Enable --> Check
```

If the cluster exists and host ports 8085, 8088, 8084, or 3000 are unpublished, `up.sh` deletes and recreates the cluster.

Project and recompute run before `REQUIRE_AUTH` is turned on for hub, gateway, and harness.

## Teardown

```mermaid
flowchart TD
  Down[scripts/down.sh]
  Cluster[k3d cluster delete]
  Compose[docker compose down]
  Vol{--volumes?}
  Keep[Keep minio-data]
  Drop[Delete minio-data]
  Down --> Cluster --> Compose --> Vol
  Vol -->|no| Keep
  Vol -->|yes| Drop
```

ClickHouse data lives on the cluster PVC and is deleted with the cluster.

## Seed

```mermaid
flowchart LR
  Corpus[hub corpus]
  Seed[seed-lake.sh]
  F[foundation bucket]
  P[products bucket]
  T[telemetry bucket]
  E[environment bucket]
  Corpus --> Seed
  Seed --> F
  Seed --> P
  Seed --> T
  Seed --> E
```

Foundation, products, and projections sync with `--delete`. Clients and industries sync without `--delete`. Product projection prefixes whose product directory is gone are removed.

## Chat run

```mermaid
sequenceDiagram
  participant UI as Chat page
  participant BFF as admin server
  participant KC as Keycloak
  participant H as harness
  participant Hub as document-hub
  participant GW as semantic-gateway
  participant LLM as LiteLLM
  UI->>BFF: POST /api/harness/v1/runs
  alt Compose AUTH=true and AUTH_USER set
    BFF->>KC: password grant document-hub
    KC-->>BFF: access token
    BFF->>H: proxy with Bearer
  else Compose AUTH=false
    BFF->>H: proxy with no bearer
  end
  H->>Hub: DOCUMENT_HUB_URL
  H->>GW: GATEWAY_URL
  H->>LLM: LITELLM_URL
  UI->>BFF: GET run and events
```

Waiting runs POST `/input` and poll again.

After `up.sh`, harness requires a bearer token. The workbench default Compose `AUTH` is `false`, so a default workbench start sends no token unless the operator sets `AUTH=true`.

## Attach

```mermaid
sequenceDiagram
  participant UI as Chat page
  participant BFF as admin server
  participant Hub as document-hub
  UI->>BFF: PUT /api/hub/v1/documents
  BFF->>Hub: proxy
  UI->>BFF: POST /api/hub/v1/products/namespace/project
  BFF->>Hub: proxy
  UI->>BFF: GET neighborhood
  BFF->>Hub: proxy
```

The admin proxy path is `/api/hub/...`. Project failures are ignored by the attach path. When Compose `AUTH=true` and credentials are set, the proxy adds the bearer token.

## Workbench grant

```mermaid
sequenceDiagram
  participant Admin as admin server
  participant KC as Keycloak
  participant API as hub gateway harness rbac
  Admin->>Admin: Compose AUTH
  alt AUTH=true and AUTH_USER and AUTH_PASSWORD set
    Admin->>KC: grant_type=password client_id=document-hub
    KC-->>Admin: access_token
    Admin->>API: Authorization Bearer
  else AUTH is not true or credentials empty
    Admin->>API: no bearer token
  end
```

Realm import has no users. The operator creates the Keycloak user, then sets `AUTH_USER` and `AUTH_PASSWORD`.

## Foundation sign-in

The foundation UI on host port 8085 uses PKCE against Keycloak public client `foundation`. After sign-in it calls `/v1/me` and the users routes. Add-user needs Secret `foundation-admin` and the service-account roles from the hand-setup manual.

## Save evaluation

A completed run is turned into a definition, one case, and an optional fixture, then POSTed to `/api/harness/v1/evals`.

## Telemetry and audit

```mermaid
flowchart LR
  Pods[Workload OTLP]
  CG[collector-gateway]
  Loki[Loki]
  Tempo[Tempo]
  CHT[ClickHouse telemetry]
  CHA[ClickHouse audit]
  Logs[Pod stdout]
  CA[collector-agent]
  Pods --> CG
  CG --> Loki
  CG --> Tempo
  CG --> CHT
  CG --> CHA
  Logs --> CA --> CG
```

Loki and Tempo store objects in `red-rover-local-telemetry` on host MinIO. Analytics logs and traces are sampled at 10 percent. Audit logs are unsampled. The live LiteLLM Helm install does not mount the leftover `cluster/inference/audit_callback.py`.
