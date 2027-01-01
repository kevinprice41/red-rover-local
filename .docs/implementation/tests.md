# Tests

This repository has no CI workflow and no automated test suite.

## What can be checked here

| Check | Command | Current result |
| --- | --- | --- |
| Admin TypeScript and Vite build | `cd admin && npm run build` | passed |
| Shell syntax | `sh -n` on `scripts/*.sh` and `cluster/clickhouse/migrate.sh` | passed |
| Cluster kustomize | `kubectl kustomize cluster` and `kubectl kustomize cluster/hub` | passed |

`npm run build` runs `tsc --noEmit` and `vite build`.

## Runtime checks

These require a running environment and were not executed as part of this documentation pass:

- `scripts/status.sh`
- `scripts/check-namespaces.sh`
- `GET http://127.0.0.1:4180/healthz`
- `GET http://127.0.0.1:4180/api/status`
- ClickHouse Job `clickhouse-migrate`
- Helm releases installed by `install-observability.sh`

## Sibling checks

Hub, graph, and harness checks live in those repositories. Local bootstrap depends on their images and local profiles.
