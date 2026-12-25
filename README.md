# Red Rover local

Local development environment for the Red Rover cluster pieces that document, graph, and harness work depend on.

This repository starts:

- a k3d Kubernetes cluster with the primary namespaces
- ClickHouse in namespace `data`, with the same databases and users as GitOps
- a local S3 document store, served by the Chainguard MinIO image
- LiteLLM in namespace `inference`, the same model gateway the harness uses on the tenant cluster
- the document hub, graph processes, and harness on that cluster
- the GitOps observability stack: collectors, Prometheus, Grafana, Loki, and Tempo
- an admin workbench for scoped harness chat, the capability registry, the knowledge graph, the factory ontology and product extensions, evaluations, and ClickHouse telemetry and audit

## What runs where

| Piece | Where | Address |
| --- | --- | --- |
| Admin console | Compose | http://127.0.0.1:4180 |
| MinIO S3 API | Compose | http://127.0.0.1:9000 |
| MinIO console | Compose | http://127.0.0.1:9001 |
| Document hub | `apps` | http://127.0.0.1:4177 |
| Harness control plane | `agents` | http://127.0.0.1:8080 |
| Semantic gateway | `knowledge` | http://127.0.0.1:8081 |
| Projector | `knowledge` | http://127.0.0.1:8082 |
| Semantic runtime | `knowledge` | http://127.0.0.1:8083 |
| LiteLLM | `inference` | http://127.0.0.1:4000 |
| ClickHouse | `data` | http://127.0.0.1:8123 |
| Grafana | `observability` | http://127.0.0.1:3000 |
| Prometheus | `observability` | http://127.0.0.1:9090 |

Namespaces created on the cluster: `apps`, `agents`, `knowledge`, `data`, `inference`, `identity`, `observability`, `observability-node`.

ClickHouse stays one installation in `data`. Service DNS is `clickhouse-data.data.svc.cluster.local`, matching GitOps. Databases are `telemetry`, `audit`, `product`, `loom`, `loom_telemetry`, `knowledge`, `agents`, and `evals`.

The document lake uses two buckets:

- `red-rover-local-foundation`
- `red-rover-local-products`

Loki and Tempo write to `red-rover-local-telemetry`. The optional analyst bucket is `red-rover-local-environment`.

The seed corpus comes from `../red-rover-hub/corpus`.

## Before you start

Install and start:

- Docker
- kubectl
- k3d
- Helm

Sibling checkouts expected next to this repository:

- `red-rover-hub`
- `red-rover-graph`
- `red-rover-agent-harness`

## Start

```bash
./scripts/up.sh
```

That command starts MinIO, seeds the lake, creates the k3d cluster, applies ClickHouse, migrations, and the observability stack, then builds and deploys LiteLLM, graph, harness, and the document hub.

Copy `.env.example` to `.env` and add Bedrock, Anthropic, or OpenAI credentials before you expect model steps to succeed. The harness calls `http://litellm.inference.svc:4000`, matching the deployed cluster.

Open the admin console at http://127.0.0.1:4180. The landing page is a chat with the harness. Dial a namespace and generation, pin Product discovery, Design, Architecture, or the planner, and attach Markdown so it is stored in the hub for that scope. Registry shows the capability graph and the same search and dial queries a run uses. Knowledge combines hub documents with the published graph, layered as Foundation, World, Product, Design, and Runtime. World is client, industry, and policy knowledge layered on the product. Ontology draws the factory data model from the hub lake: classes, envelope fields, predicates, shapes, object versions, citations, current product pins, the selected generation pins, and the Turtle source for the pinned factory release, plus the selected product ontology objects. The contract is in `red-rover-hub/.docs/ontology.md`. A completed chat run can be saved as an evaluation. Evaluations lists definitions, starts executions, and shows scores. Observability shows the ClickHouse telemetry sample. Audit lists `audit.otel_logs` rows from harness, graph, and LiteLLM.

Grafana is http://127.0.0.1:3000 with user `admin` and password `local-grafana-admin`. The ClickHouse and ClickHouse audit datasources read the same hot rows.

## Rebuild one service

```bash
../red-rover-graph/scripts/local-build.sh
../red-rover-agent-harness/scripts/local-build.sh
docker compose up -d --build admin
```

The admin image builds the Vite React console and serves it from the same process that proxies the hub, gateway, and harness.

## Stop

```bash
./scripts/down.sh
```

`./scripts/down.sh --volumes` also deletes the MinIO volume.

## Local credentials

These values are for the laptop only.

| Store | User | Password |
| --- | --- | --- |
| MinIO | `local-access` | `local-secret` |
| ClickHouse default | `default` | `local-default` |
| ClickHouse `loom_writer` | `loom_writer` | `local-loom-writer` |
| ClickHouse `knowledge_reader` | `knowledge_reader` | `local-knowledge-reader` |
| ClickHouse `agents_writer` | `agents_writer` | `local-agents-writer` |
| ClickHouse `grafana` | `grafana` | `local-grafana` |
| Grafana | `admin` | `local-grafana-admin` |

Auth is off on the local hub, gateway, and harness. Product MCP stays unset until a domain MCP server is on the cluster. Model steps call LiteLLM.
