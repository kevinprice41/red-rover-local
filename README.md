# Red Rover local

Laptop environment for local development and verification of the Red Rover applications.

Host Compose runs MinIO and the admin workbench. The Rancher Desktop Kubernetes cluster runs ClickHouse, Keycloak, RBAC, LiteLLM, the document hub, graph processes, harness processes, foundation, and observability. Chart names and versions come from the sibling GitOps catalog. Enable Kubernetes in Rancher Desktop before `./scripts/up.sh`.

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
| [`scripts/`](scripts/) | Start, stop, status, seed, GitOps chart install, LiteLLM secret |
| [`cluster/`](cluster/) | Namespaces, ClickHouse, identity database, hub, foundation, RBAC, chart overlays, observability values |
| [`admin/`](admin/) | Workbench UI and Node proxy |
| [`docker-compose.yml`](docker-compose.yml) | MinIO, seed, admin |

Sibling checkouts expected next to this repository: `red-rover-hub`, `red-rover-graph`, `red-rover-agent-harness`, `red-rover-rbac`, `red-rover-foundation`, `red-rover-gitops`.

## Start

```sh
./scripts/up.sh
```

Copy `.env.example` to `.env` and add Bedrock, Anthropic, or OpenAI credentials before you expect model steps to succeed.

Open the foundation admin UI at http://127.0.0.1:8085 and the workbench at http://127.0.0.1:4180. Create Keycloak credentials from [`.docs/setup/keycloak-admin.md`](.docs/setup/keycloak-admin.md).

## Stop

```sh
./scripts/down.sh
```

`./scripts/down.sh --volumes` also deletes the MinIO volume.
