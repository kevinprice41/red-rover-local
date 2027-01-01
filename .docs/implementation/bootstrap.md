# Bootstrap

## require.sh

Fails if `docker`, `kubectl`, `k3d`, or `helm` is missing, or if the Docker daemon is not running.

## up.sh

1. Run `require.sh`.
2. `docker compose up -d --build minio admin`.
3. `docker compose run --rm minio-seed`.
4. If cluster `CLUSTER_NAME` exists and the k3d load balancer does not publish host port 3000, delete and recreate the cluster from `cluster/k3d.yaml`. If it exists and port 3000 is published, start the cluster and merge kubeconfig. Otherwise create the cluster.
5. Wait up to 120 seconds for `/readyz`.
6. Wait for CoreDNS. If NodeHosts lacks `host.k3d.internal`, patch CoreDNS with the Docker gateway, load balancer IP, and server node IP.
7. `kubectl apply -k cluster`.
8. `apply-inference-secret.sh`.
9. Restart StatefulSet `clickhouse-data` and wait up to 180 seconds. The comment in the script: `users.xml` is mounted with subPath, so a ConfigMap change needs a restart.
10. Delete Job `clickhouse-migrate` if present, apply `cluster/clickhouse`, wait for Job complete.
11. `install-observability.sh`.
12. Pull `ghcr.io/berriai/litellm:main-latest`, import it, apply `cluster/inference`, restart LiteLLM, wait.
13. Run sibling `red-rover-graph/scripts/local-build.sh`.
14. Run sibling `red-rover-agent-harness/scripts/local-build.sh`.
15. Build `red-rover/document-hub:local` from the hub Dockerfile, import it, apply `cluster/hub`, restart, wait.
16. Wait for projector, runtime, and gateway. Exec into projector and POST `http://127.0.0.1:8080/project`. Exec into runtime, read hub `/v1/status` products, POST `/recompute` for each product.
17. Run `scripts/check-namespaces.sh`.

The finish banner prints admin, hub, harness, gateway, LiteLLM, MinIO console, ClickHouse, Grafana, and Prometheus URLs.

## down.sh

Deletes the k3d cluster if `k3d` is on PATH. Then `docker compose down`. `--volumes` also deletes the MinIO volume.

## status.sh

Prints `docker compose ps`, namespaces, and pods. Then probes:

- admin, hub, harness, gateway, projector, runtime `/healthz`
- ClickHouse `/ping`
- MinIO `/minio/health/live`
- Grafana `/api/health`
- Prometheus `/-/ready`

It does not probe LiteLLM.

## import-image.sh

Requires one image name. Saves the image and imports it into `k3d-${CLUSTER_NAME}-server-0` with `ctr --namespace k8s.io images import`. The comment: k3d 5.9.0 `ctr --all-platforms` fails on Docker's containerd store when the saved index lists platforms that were never pulled.

## install-observability.sh

Adds Helm repos, applies `cluster/observability`, then installs pinned charts:

| Release | Chart | Version | Namespace |
| --- | --- | --- | --- |
| monitoring | kube-prometheus-stack | 96.9.5 | observability |
| loki | loki | 22.6.1 | observability |
| tempo | tempo | 3.2.2 | observability |
| collector-gateway | opentelemetry-collector | 0.185.0 | observability |
| collector-agent | opentelemetry-collector | 0.185.0 | observability-node |
| node-exporter | prometheus-node-exporter | 6.0.1 | observability-node |

Then applies `cluster/observability` again.

## Makefile

| Target | Command |
| --- | --- |
| `up` | `scripts/up.sh` |
| `down` | `scripts/down.sh` |
| `status` | `scripts/status.sh` |
| `seed` | Compose `minio-seed` only |
| `logs` | Compose logs follow |
