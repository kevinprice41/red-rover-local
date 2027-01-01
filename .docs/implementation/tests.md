# Tests

This repository has no CI workflow and no automated test suite.

## What can be checked here

| Check | Command | Current result |
| --- | --- | --- |
| Cluster kustomize | `kubectl kustomize cluster`, `cluster/hub`, `cluster/identity`, `cluster/foundation`, `cluster/rbac`, `cluster/clickhouse`, and `cluster/observability` | passed |
| Shell syntax | `sh -n` on `scripts/up.sh`, `scripts/down.sh`, `scripts/status.sh`, `scripts/require.sh`, `scripts/install-charts.sh`, and `scripts/install-observability.sh` | passed |
| Chart catalog | `python3 scripts/chart-version.py` against sibling GitOps `versions.yaml` | keycloak `7.4.1`, collector `0.185.2` |
| Helm template | `helm template` of GitOps Keycloak, LiteLLM, and monitoring charts with local overlays | Keycloak Service `keycloak-http` ClusterIP `8080`, `KC_HTTP_RELATIVE_PATH` `/`. LiteLLM Service LoadBalancer `4000`. Grafana Service LoadBalancer `3000`. Prometheus chart Service ClusterIP |

## Runtime checks

These require a running environment and were not executed as part of this documentation pass:

- `./scripts/up.sh`
- `scripts/status.sh`
- `scripts/check-namespaces.sh`
- `GET http://127.0.0.1:4180/healthz`
- `GET http://127.0.0.1:4180/api/status`
- `GET http://127.0.0.1:8085/readyz`
- ClickHouse Job `clickhouse-migrate`
- Helm releases installed by `install-charts.sh`
- Keycloak StatefulSet
- RBAC Deployment
- Foundation Deployment
- Keycloak hand setup and foundation sign-in / add-user

## Sibling checks

Hub, graph, harness, RBAC, foundation, and GitOps checks live in those repositories. Local bootstrap depends on their images, local profiles, and the GitOps chart catalog.
