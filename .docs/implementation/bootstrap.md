# Bootstrap

## require.sh

Fails if `docker`, `kubectl`, `k3d`, `helm`, `git`, or `curl` is missing, or if the Docker daemon is not running.

## up.sh

`up.sh` does not read `AUTH`. Cluster auth is always enabled after lake projection.

1. Run `require.sh`.
2. Fail if sibling `red-rover-gitops/versions.yaml` is missing.
3. `docker compose up -d --build minio admin`.
4. `docker compose run --rm minio-seed`.
5. If cluster `CLUSTER_NAME` exists and the k3d load balancer does not publish host ports 8085, 8088, 8084, or 3000, delete and recreate the cluster from `cluster/k3d.yaml`. If the cluster exists and those ports are published, start the cluster and merge kubeconfig. Otherwise create the cluster.
6. Wait up to 120 seconds for `/readyz`.
7. Wait for CoreDNS. If NodeHosts lacks `host.k3d.internal`, patch CoreDNS with the Docker gateway, load balancer IP, and server node IP.
8. `kubectl apply -k cluster`.
9. `apply-inference-secret.sh`.
10. Restart StatefulSet `clickhouse-data` and wait up to 180 seconds.
11. Delete Job `clickhouse-migrate` if present, apply `cluster/clickhouse`, wait for Job complete.
12. `install-charts.sh`.
13. Build `red-rover/rbac:local` from sibling `red-rover-rbac`, import it, apply `cluster/rbac`, restart, wait.
14. Run sibling `red-rover-graph/scripts/local-build.sh`.
15. Run sibling `red-rover-agent-harness/scripts/local-build.sh`.
16. Build `red-rover/document-hub:local`, import it, apply `cluster/hub`, restart, wait.
17. Build `red-rover/foundation:local`, import it, apply `cluster/foundation`, restart, wait.
18. Wait for projector, runtime, and gateway. Exec into projector and POST `http://127.0.0.1:8080/project`. Exec into runtime, read hub `/v1/status` products, POST `/recompute` for each product.
19. Wait for `http://127.0.0.1:8085/readyz`.
20. Set `REQUIRE_AUTH=true`, `ISSUER_URL`, `JWKS_URL`, `RBAC_URL`, and `TOKEN_AUDIENCE` on hub, gateway, harness, registry, session, orchestrator, and worker. Wait for those rollouts.
21. Run `scripts/check-namespaces.sh`.

Issuer is `http://keycloak.identity.svc:8080/realms/red-rover`. JWKS is that issuer plus `/protocol/openid-connect/certs`. RBAC URL is `http://rbac.foundations.svc:8080`. Token audiences are `document-hub`, `semantic-gateway`, and `agent-harness`.

The finish banner prints foundation, admin, hub, harness, gateway, Keycloak, RBAC, LiteLLM, MinIO console, Grafana, and Prometheus. It also prints the Keycloak hand-setup path `.docs/setup/keycloak-admin.md`.

## down.sh

Deletes the k3d cluster if `k3d` is on PATH. Then `docker compose down`. `--volumes` also deletes the MinIO volume.

## status.sh

Prints `docker compose ps`, namespaces, and pods. Then probes:

- admin, hub, harness, gateway, projector, runtime `/healthz`
- RBAC `/readyz` on 8084
- foundation `/readyz` on 8085
- Keycloak certs on 8088
- ClickHouse `/ping`
- MinIO `/minio/health/live`
- Grafana `/api/health`
- Prometheus `/-/ready`

It does not probe LiteLLM. A failed probe on foundation, Keycloak, RBAC, hub, gateway, or harness exits 1 with `local environment is not ready`.

## import-image.sh

Requires one image name. Saves the image and imports it into `k3d-${CLUSTER_NAME}-server-0` with `ctr --namespace k8s.io images import`.

## install-charts.sh

Reads sibling GitOps `versions.yaml` and vendored `charts/<name>`. Verifies each chart `Chart.yaml` version matches the catalog. Install order:

| Release | Chart | Namespace | Values |
| --- | --- | --- | --- |
| cloudnative-pg | cloudnative-pg | cnpg-system | `cluster/charts/values/cloudnative-pg.yaml` |
| metrics-server | metrics-server | kube-system | `cluster/charts/values/metrics-server.yaml`, skipped when the Deployment already exists |
| keda | keda | keda | `cluster/charts/values/keda.yaml` |

Then apply `cluster/identity`, wait for CNPG Cluster `keycloak-db` Ready up to 300 seconds, install Keycloak, apply GitOps `platform/identity/keycloak-service.yaml`, wait for StatefulSet `keycloak`. Then `apply-inference-secret.sh` and LiteLLM. Then observability charts with `cluster/observability/values`. Collector gateway and collector agent use catalog name `collector`.

Skipped locally: `aws-load-balancer-controller`, `external-dns`, `external-secrets`, `velero`, `cert-manager`, `aws-privateca-issuer`, `nats`, `clickhouse-operator`.

## install-observability.sh

Execs `install-charts.sh`. Calling this script installs the full laptop chart subset, including Keycloak and LiteLLM.

## Makefile

| Target | Command |
| --- | --- |
| `up` | `scripts/up.sh` |
| `down` | `scripts/down.sh` |
| `status` | `scripts/status.sh` |
| `seed` | Compose `minio-seed` only |
| `logs` | Compose logs follow |
