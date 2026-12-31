# Red Rover local

Laptop environment for the Red Rover pieces that document, graph, and harness work depend on.

Host Compose runs MinIO and the admin workbench. A k3d cluster named `red-rover` runs ClickHouse, LiteLLM, the document hub, graph processes, harness processes, and observability.

## Start here

| If you need to… | Open |
| --- | --- |
| Understand the current local environment | [.docs/implementation/README.md](.docs/implementation/README.md) |
| Start, rebuild, or stop | [.docs/implementation/local.md](.docs/implementation/local.md) |
| See bootstrap order | [.docs/implementation/bootstrap.md](.docs/implementation/bootstrap.md) |
| See workbench pages | [.docs/implementation/admin-ui.md](.docs/implementation/admin-ui.md) |

## What lives here

| Path | Contents |
| --- | --- |
| [`.docs/`](.docs/) | Current-state implementation documentation |
| [`scripts/`](scripts/) | Start, stop, status, seed, image import, observability, LiteLLM secret |
| [`cluster/`](cluster/) | k3d, namespaces, ClickHouse, LiteLLM, hub, observability values |
| [`admin/`](admin/) | Workbench UI and Node proxy |
| [`docker-compose.yml`](docker-compose.yml) | MinIO, seed, admin |

Sibling checkouts expected next to this repository: `red-rover-hub`, `red-rover-graph`, `red-rover-agent-harness`.

## Start

```sh
./scripts/up.sh
```

Copy `.env.example` to `.env` and add Bedrock, Anthropic, or OpenAI credentials before you expect model steps to succeed.

Open the admin console at http://127.0.0.1:4180.

## Stop

```sh
./scripts/down.sh
```

`./scripts/down.sh --volumes` also deletes the MinIO volume.
