# Workloads

Graph and harness local profiles live in sibling repositories. `up.sh` runs those `scripts/local-build.sh` files after charts are installed. `up.sh` also builds and applies RBAC from sibling `red-rover-rbac` and `cluster/rbac`, and foundation from sibling `red-rover-foundation` and `cluster/foundation`.

ConfigMaps `knowledge-storage` and `harness` are applied by `cluster/kustomization.yaml`. The sibling local Deployments hardcode the same laptop values and do not mount those ConfigMaps.

## Graph local-build

From `red-rover-graph/scripts/local-build.sh`:

1. Build `red-rover/graph:local`
2. `kubectl apply -k deploy/local`
3. Restart projector, semantic-runtime, and semantic-gateway
4. Wait for each rollout

Local graph Deployments use `strategy: Recreate` so a restart does not run old and new projector, runtime, and gateway pods together. HTTP probes use `timeoutSeconds: 5`. Startup probes wait on `/healthz` before liveness starts.

Kustomization namespace is `foundations`.

## Graph processes

| Process | Cluster Service | Host Service | Host | ClickHouse user |
| --- | --- | --- | --- | --- |
| projector | `projector` ClusterIP 8080 | `projector-host` | 8082 | `loom_writer` |
| runtime | `semantic-runtime` ClusterIP 8080 | `semantic-runtime-host` | 8083 | `knowledge_writer` |
| gateway | `semantic-gateway` ClusterIP 8080 | `semantic-gateway-host` | 8081 | `knowledge_reader` |

All three set `STORE_BACKEND=clickhouse`, `REQUIRE_AUTH=false`, `ENVIRONMENT_ID=acme-primary`, `CLIENT_ID=acme`, buckets `red-rover-local-foundation` and `red-rover-local-products`, ClickHouse host `clickhouse-data.data.svc.cluster.local`, MinIO endpoint `http://host.rancher-desktop.internal:9000`, local AWS keys `local-access` / `local-secret`, OTLP `http://collector-gateway.observability.svc:4317`.

Projector also sets `PROJECTIONS_PREFIX=documentation/projections/`.

Runtime also sets `OBSERVE_CLUSTER=false`, `SCRATCH_DIR=/tmp/oxigraph`, `HYDRATION_MAX_TRIPLES=200000`, `RECONCILE_INTERVAL=1m`.

Gateway also sets `RUNTIME_URL=http://semantic-runtime.foundations.svc:8080`.

PodMonitor `knowledge` scrapes `/metrics` on pods labeled `app.kubernetes.io/part-of: knowledge`.

After lake projection, `up.sh` sets `REQUIRE_AUTH=true`, issuer, JWKS, RBAC URL, and audience `semantic-gateway` on the gateway Deployment. Projector and runtime stay `REQUIRE_AUTH=false`.

## Harness local-build

From `red-rover-agent-harness/scripts/local-build.sh`:

1. Build `red-rover/harness:local` with build context `hub-registry` from hub corpus registry
2. `kubectl apply -k deploy/local`
3. Restart harness, registry, session, orchestrator, and worker
4. Wait for each rollout

Kustomization namespace is `foundations`. There is no `eval` Deployment in this profile. Local harness Deployments use `strategy: Recreate` so a restart does not run old and new pods together. HTTP probes use `timeoutSeconds: 5`. Startup probes wait on `/healthz` before liveness starts.

## Harness processes

| Process | Args | Service type | Host |
| --- | --- | --- | --- |
| harness | `control` | LoadBalancer 8080 | 8080 |
| registry | `registry` | ClusterIP | none |
| session | `session` | ClusterIP | none |
| orchestrator | `orchestrator` | ClusterIP | none |
| worker | `worker` | ClusterIP | none |

Control sets `STORE_BACKEND=clickhouse`, `REQUIRE_AUTH=false`, `GATEWAY_URL=http://semantic-gateway.foundations.svc:8080`, `DOCUMENT_HUB_URL=http://document-hub.foundations.svc:4177`, `LITELLM_URL=http://litellm.foundations.svc:4000`, `LITELLM_API_KEY` from Secret `litellm`, `REGISTRY_URL=http://registry.foundations.svc:8080`, `SESSION_URL=http://session.foundations.svc:8080`, ClickHouse user `agents_writer`, `ENVIRONMENT_ID=acme-primary`.

Registry, session, orchestrator, and worker set `REQUIRE_AUTH=false`. Registry, session, and orchestrator also set `STORE_BACKEND=clickhouse` and ClickHouse user `agents_writer`. Orchestrator also sets `SESSION_URL=http://session.foundations.svc:8080`.

Worker sets gateway, hub, LiteLLM, and session URLs. It does not set `STORE_BACKEND` or ClickHouse.

PodMonitor `harness` scrapes `/metrics` on pods labeled `app.kubernetes.io/part-of: harness`.

After lake projection, `up.sh` sets `REQUIRE_AUTH=true`, issuer, JWKS, RBAC URL, and audience `agent-harness` on harness, registry, session, orchestrator, and worker.

Harness live reload is on only when `ENVIRONMENT_ID=local`. This profile sets `acme-primary`, so that path does not run.

## RBAC

`up.sh` builds `red-rover/rbac:local`, applies `cluster/rbac`, and restarts Deployment `rbac`. Env is `REQUIRE_AUTH=true`, `STORE_BACKEND=clickhouse`, ClickHouse user `rbac_writer`, issuer and JWKS from ConfigMap `rbac`. Host port is `8084`. Deployment uses `strategy: Recreate`. HTTP probes use `timeoutSeconds: 5`, and a startup probe waits on `/healthz`.

## Foundation

See [foundation.md](foundation.md).

## Auth

Sibling local manifests set `REQUIRE_AUTH=false` on projector, runtime, gateway, harness control, registry, session, orchestrator, and worker so lake projection can run without a token. After projection, `up.sh` turns auth on for gateway, hub, harness control, and the four split harness processes. RBAC and foundation start with `REQUIRE_AUTH=true`.

The workbench sends a bearer token only when Compose `AUTH=true` and `AUTH_USER` / `AUTH_PASSWORD` are set.
