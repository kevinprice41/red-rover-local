# Flows

## Bootstrap

```mermaid
flowchart TB
  Require[require.sh]
  Compose[Compose minio and admin]
  Seed[minio-seed]
  Cluster[k3d cluster]
  DNS[CoreDNS host.k3d.internal]
  Apply[kubectl apply -k cluster]
  Secret[LiteLLM secrets]
  CH[ClickHouse restart and migrate]
  AuthOn{AUTH=true?}
  KC[Keycloak 26.8.4 and RBAC]
  Scale[scale Keycloak and RBAC to 0]
  OBS[Helm observability]
  LLM[LiteLLM image]
  Graph[graph local-build]
  Harness[harness local-build]
  Hub[document-hub image]
  Project[projector /project]
  Recompute[runtime /recompute per product]
  Enable[REQUIRE_AUTH=true on hub gateway harness rbac]
  Disable[REQUIRE_AUTH=false on hub gateway harness]
  Check[check-namespaces.sh]
  Require --> Compose --> Seed --> Cluster --> DNS --> Apply --> Secret --> CH --> AuthOn
  AuthOn -->|yes| KC --> OBS
  AuthOn -->|no| Scale --> OBS
  OBS --> LLM --> Graph --> Harness --> Hub --> Project --> Recompute --> AuthOn2{AUTH=true?}
  AuthOn2 -->|yes| Enable --> Check
  AuthOn2 -->|no| Disable --> Check
```

If the cluster exists and host port 3000 is unpublished, `up.sh` deletes and recreates the cluster. If `AUTH=true` and host ports 8088 or 8084 are unpublished, it recreates as well.

Project and recompute run before `REQUIRE_AUTH` is turned on.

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
  alt AUTH=true and AUTH_USER set
    BFF->>KC: password grant document-hub
    KC-->>BFF: access token
    BFF->>H: proxy with Bearer
  else default AUTH=false
    BFF->>H: proxy with no bearer
  end
  H->>Hub: DOCUMENT_HUB_URL
  H->>GW: GATEWAY_URL
  H->>LLM: LITELLM_URL
  UI->>BFF: GET run and events
```

Waiting runs POST `/input` and poll again.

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

The admin proxy path is `/api/hub/...`. Project failures are ignored by the attach path. When `AUTH=true` and credentials are set, the proxy adds the bearer token.

## Auth-on grant

```mermaid
sequenceDiagram
  participant Admin as admin server
  participant KC as Keycloak
  participant API as hub gateway harness rbac
  Admin->>Admin: AUTH=true
  alt AUTH_USER and AUTH_PASSWORD set
    Admin->>KC: grant_type=password client_id=document-hub
    KC-->>Admin: access_token
    Admin->>API: Authorization Bearer
  else credentials empty
    Admin->>API: no bearer token
  end
```

Realm import has no users. The operator creates the Keycloak user, then sets `AUTH_USER` and `AUTH_PASSWORD`.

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

Loki and Tempo store objects in `red-rover-local-telemetry` on host MinIO. LiteLLM writes audit JSON to stdout. The collector agent tails those logs. Analytics logs and traces are sampled at 10 percent. Audit logs are unsampled.
