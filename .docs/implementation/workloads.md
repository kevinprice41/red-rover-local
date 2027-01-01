# Workloads

Graph and harness local profiles live in sibling repositories. `up.sh` runs those `scripts/local-build.sh` files after LiteLLM is up.

ConfigMaps `knowledge-storage` and `harness` are applied by `cluster/kustomization.yaml`. The sibling local Deployments hardcode the same laptop values and do not mount those ConfigMaps.

## Graph local-build

From `red-rover-graph/scripts/local-build.sh`:

1. Build `red-rover/graph:local`
2. Import with `docker save | ctr images import`
3. `kubectl apply -k deploy/local`
4. Restart projector, semantic-runtime, and semantic-gateway
5. Wait for each rollout

Kustomization namespace is `foundations`.

## Graph processes

| Process | Service | NodePort | Host | ClickHouse user |
| --- | --- | --- | --- | --- |
| projector | `projector` | 30082 | 8082 | `loom_writer` |
| runtime | `semantic-runtime` | 30083 | 8083 | `knowledge_writer` |
| gateway | `semantic-gateway` | 30081 | 8081 | `knowledge_reader` |

All three set `STORE_BACKEND=clickhouse`, `REQUIRE_AUTH=false`, `ENVIRONMENT_ID=local`, `CLIENT_ID=local`, buckets `red-rover-local-foundation` and `red-rover-local-products`, ClickHouse host `clickhouse-data.data.svc.cluster.local`, MinIO endpoint `http://host.k3d.internal:9000`, OTLP `http://collector-gateway.observability.svc:4317`.

Projector also sets `PROJECTIONS_PREFIX=documentation/projections/`.

Runtime also sets `OBSERVE_CLUSTER=false`, `SCRATCH_DIR=/tmp/oxigraph`, `HYDRATION_MAX_TRIPLES=200000`, `RECONCILE_INTERVAL=1m`.

Gateway also sets `RUNTIME_URL=http://semantic-runtime.foundations.svc:8080`.

PodMonitor `knowledge` scrapes `/metrics` on pods labeled `app.kubernetes.io/part-of: knowledge`.

## Harness local-build

From `red-rover-agent-harness/scripts/local-build.sh`:

1. Build `red-rover/harness:local` with build context `hub-registry` from hub corpus registry
2. Import the image
3. `kubectl apply -k deploy/local`
4. Restart harness, registry, session, orchestrator, and worker
5. Wait for each rollout

Kustomization namespace is `foundations`. There is no `eval` Deployment in this profile.

## Harness processes

| Process | Args | Service type | Host |
| --- | --- | --- | --- |
| harness | `control` | NodePort 30080 | 8080 |
| registry | `registry` | ClusterIP | none |
| session | `session` | ClusterIP | none |
| orchestrator | `orchestrator` | ClusterIP | none |
| worker | `worker` | ClusterIP | none |

Control sets `STORE_BACKEND=clickhouse`, `REQUIRE_AUTH=false`, `GATEWAY_URL=http://semantic-gateway.foundations.svc:8080`, `DOCUMENT_HUB_URL=http://document-hub.foundations.svc:4177`, `LITELLM_URL=http://litellm.foundations.svc:4000`, `LITELLM_API_KEY` from Secret `litellm`, `REGISTRY_URL=http://registry.foundations.svc:8080`, `SESSION_URL=http://session.foundations.svc:8080`, ClickHouse user `agents_writer`, `ENVIRONMENT_ID=local`.

Registry, session, and orchestrator set `STORE_BACKEND=clickhouse` and ClickHouse user `agents_writer`. Orchestrator also sets `SESSION_URL=http://session.foundations.svc:8080`.

Worker sets gateway, hub, LiteLLM, and session URLs. It does not set `STORE_BACKEND` or ClickHouse.

PodMonitor `harness` scrapes `/metrics` on pods labeled `app.kubernetes.io/part-of: harness`.

## Auth

Graph projector, runtime, and gateway set `REQUIRE_AUTH=false`. Harness control sets `REQUIRE_AUTH=false`. Registry, session, orchestrator, and worker do not set `REQUIRE_AUTH`. Admin sends no bearer token.
