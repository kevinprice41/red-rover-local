# Config

## Bootstrap env

`up.sh` reads these process variables. It does not source `.env`.

| Variable | Default |
| --- | --- |
| `RED_ROVER_ROOT` | parent of this repository |
| `CLUSTER_NAME` | `red-rover` |
| `HUB_DIR` | `$RED_ROVER_ROOT/red-rover-hub` |
| `GRAPH_DIR` | `$RED_ROVER_ROOT/red-rover-graph` |
| `HARNESS_DIR` | `$RED_ROVER_ROOT/red-rover-agent-harness` |
| `HUB_CORPUS` | `$HUB_DIR/corpus` |

`down.sh`, `status.sh`, and `import-image.sh` read `CLUSTER_NAME`, default `red-rover`.

## `.env.example`

| Variable | Example |
| --- | --- |
| `MINIO_ROOT_USER` | `local-access` |
| `MINIO_ROOT_PASSWORD` | `local-secret` |
| `CLICKHOUSE_DEFAULT_PASSWORD` | `local-default` |
| `CLUSTER_NAME` | `red-rover` |
| `LITELLM_MASTER_KEY` | `local-litellm` |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `AWS_DEFAULT_REGION` | optional Bedrock |
| `BEDROCK_MODEL_ID` | optional |
| `ANTHROPIC_API_KEY` | optional |
| `OPENAI_API_KEY` | optional |
| `LITELLM_UPSTREAM_MODEL` | optional explicit upstream |

Compose interpolates MinIO credentials and `CLICKHOUSE_DEFAULT_PASSWORD` from the environment and from `.env` in the Compose project directory.

`cluster/clickhouse/clickhouse.yaml` hardcodes ClickHouse user `default` password `local-default`. The StatefulSet does not read `CLICKHOUSE_DEFAULT_PASSWORD`.

## Seed env

`seed-lake.sh` defaults:

| Variable | Default |
| --- | --- |
| `FOUNDATION_BUCKET` | `red-rover-local-foundation` |
| `PRODUCT_BUCKET` | `red-rover-local-products` |
| `TELEMETRY_BUCKET` | `red-rover-local-telemetry` |
| `ENVIRONMENT_BUCKET` | `red-rover-local-environment` |
| `MINIO_ROOT_USER` | `local-access` |
| `MINIO_ROOT_PASSWORD` | `local-secret` |
| `MINIO_ENDPOINT` | `http://minio:9000` |

Compose sets the four bucket names and mounts `${HUB_CORPUS:-../red-rover-hub/corpus}` at `/corpus`.

## LiteLLM secret selection

`apply-inference-secret.sh` sources `.env` when present.

1. If `LITELLM_UPSTREAM_MODEL` is set, use it.
2. Else if both AWS keys are set, use `bedrock/${BEDROCK_MODEL_ID:-anthropic.claude-3-5-sonnet-20241022-v2:0}`.
3. Else if `ANTHROPIC_API_KEY` is set, use `anthropic/${ANTHROPIC_MODEL_ID:-claude-3-5-sonnet-20241022}`.
4. Else if `OPENAI_API_KEY` is set, use `openai/${OPENAI_MODEL_ID:-gpt-4o-mini}`.
5. Else use `openai/gpt-4o-mini`.

Master key default is `local-litellm`. The same value is written to Secret `litellm` in `foundations` as `LITELLM_API_KEY`.

## Admin container env

Compose sets:

| Variable | Default |
| --- | --- |
| `PORT` | `4180` |
| `HUB_URL` | `http://host.docker.internal:4177` |
| `GATEWAY_URL` | `http://host.docker.internal:8081` |
| `PROJECTOR_URL` | `http://host.docker.internal:8082` |
| `RUNTIME_URL` | `http://host.docker.internal:8083` |
| `HARNESS_URL` | `http://host.docker.internal:8080` |
| `LITELLM_URL` | `http://host.docker.internal:4000` |
| `CLICKHOUSE_URL` | `http://host.docker.internal:8123` |
| `GRAFANA_URL` | `http://host.docker.internal:3000` |
| `PROMETHEUS_URL` | `http://host.docker.internal:9090` |
| `CLICKHOUSE_USER` | `default` |
| `CLICKHOUSE_PASSWORD` | `CLICKHOUSE_DEFAULT_PASSWORD` or `local-default` |
| `MINIO_URL` | `http://minio:9000` |
| `HUB_DOCS` / `GRAPH_DOCS` / `HARNESS_DOCS` | `/docs/hub`, `/docs/graph`, `/docs/harness` |

`server.mjs` defaults, when those env vars are unset, use `127.0.0.1` instead of `host.docker.internal`. Docs roots default to `/docs/hub`, `/docs/graph`, `/docs/harness`.

## Local ConfigMaps

`knowledge-storage` in `foundations`: clientId `local`, environmentId `local`, foundation and product buckets, projections prefix `documentation/projections/`, empty `queueUrl`, ClickHouse host `clickhouse-data.data.svc.cluster.local`, empty `issuerUrl`, embedding model `lexical-v1`.

`harness` in `foundations`: clientId `local`, environmentId `local`, empty `issuerUrl`.

Hub ConfigMap: environmentId `local`, buckets `red-rover-local-foundation` and `red-rover-local-products`.

## Sibling local profiles

Graph local processes set `STORE_BACKEND=clickhouse`, `REQUIRE_AUTH=false`, MinIO endpoint `http://host.k3d.internal:9000`.

Harness control sets `STORE_BACKEND=clickhouse`, `REQUIRE_AUTH=false`, `DOCUMENT_HUB_URL=http://document-hub.foundations.svc:4177`, `GATEWAY_URL=http://semantic-gateway.foundations.svc:8080`, `LITELLM_URL=http://litellm.foundations.svc:4000`.
