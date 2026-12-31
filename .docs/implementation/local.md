# Local

## Prerequisites

Docker, kubectl, k3d, and Helm. Sibling checkouts `red-rover-hub`, `red-rover-graph`, and `red-rover-agent-harness` next to this repository.

Copy `.env.example` to `.env` before expecting model steps to succeed. `up.sh` itself does not source `.env`. Compose loads `.env` for MinIO and admin. `apply-inference-secret.sh` sources `.env` for LiteLLM.

## Start

```sh
./scripts/up.sh
```

or `make up`.

The finish banner prints admin, hub, harness, gateway, LiteLLM, MinIO console, ClickHouse, Grafana, and Prometheus.

## Addresses

| Piece | Address |
| --- | --- |
| Admin | http://127.0.0.1:4180 |
| Document hub | http://127.0.0.1:4177 |
| Harness | http://127.0.0.1:8080 |
| Gateway | http://127.0.0.1:8081 |
| Projector | http://127.0.0.1:8082 |
| Runtime | http://127.0.0.1:8083 |
| LiteLLM | http://127.0.0.1:4000 |
| ClickHouse | http://127.0.0.1:8123 |
| MinIO API | http://127.0.0.1:9000 |
| MinIO console | http://127.0.0.1:9001 |
| Grafana | http://127.0.0.1:3000 |
| Prometheus | http://127.0.0.1:9090 |
| Kubernetes API | host port 6550 |

## Rebuild

```sh
../red-rover-graph/scripts/local-build.sh
../red-rover-agent-harness/scripts/local-build.sh
docker compose up -d --build admin
```

Hub rebuild is the image build, import, apply, and restart sequence in `up.sh`. There is no separate hub local-build script in this repository.

## Seed and logs

```sh
make seed
make logs
```

`make seed` requires MinIO already running.

## Status

```sh
./scripts/status.sh
```

Admin status is `GET http://127.0.0.1:4180/api/status`.

## Stop

```sh
./scripts/down.sh
./scripts/down.sh --volumes
```

## Admin UI without the container

From `admin/`:

```sh
npm ci
npm run build
node server.mjs
```

Dev:

```sh
npm run dev
```

Vite listens on 4181 and proxies `/api` to 4180. The Node server must already be running for that proxy.

## Credentials

Laptop-only values committed in manifests and `.env.example`:

| Store | User | Password |
| --- | --- | --- |
| MinIO | `local-access` | `local-secret` |
| ClickHouse default | `default` | `local-default` |
| ClickHouse `schema_migrator` | `schema_migrator` | `local-schema-migrator` |
| ClickHouse `loom_writer` | `loom_writer` | `local-loom-writer` |
| ClickHouse `knowledge_writer` | `knowledge_writer` | `local-knowledge-writer` |
| ClickHouse `knowledge_reader` | `knowledge_reader` | `local-knowledge-reader` |
| ClickHouse `agents_writer` | `agents_writer` | `local-agents-writer` |
| ClickHouse `grafana` | `grafana` | `local-grafana` |
| Grafana | `admin` | `local-grafana-admin` |
| LiteLLM master key | | `local-litellm` |

Auth is off on the local hub, gateway, and harness.

## Checks

See [tests.md](tests.md).
