# Cluster

## k3d

`cluster/k3d.yaml` creates cluster `red-rover` with one server and no agents. Kubernetes API host port is `6550`. Wait timeout is 120 seconds. Kubeconfig is updated and the context is switched.

| Host port | NodePort | Service |
| --- | --- | --- |
| 4177 | 30477 | document-hub |
| 8080 | 30080 | harness control |
| 8081 | 30081 | semantic-gateway |
| 8082 | 30082 | projector |
| 8083 | 30083 | semantic-runtime |
| 8123 | 30123 | ClickHouse HTTP |
| 4000 | 30400 | LiteLLM |
| 3000 | 30300 | Grafana |
| 9090 | 30090 | Prometheus |

## Namespaces

| Namespace | Pod security |
| --- | --- |
| `apps` | restricted |
| `agents` | restricted |
| `inference` | restricted |
| `knowledge` | restricted |
| `data` | baseline |
| `identity` | baseline |
| `observability` | baseline |
| `observability-node` | privileged |

Every namespace has label `red-rover.io/metrics: "true"`. `identity` has no local workloads.

## Cluster kustomization

`kubectl apply -k cluster` applies:

- namespaces
- ConfigMap `knowledge-storage` in `knowledge`
- ConfigMap `harness` in `agents`
- ClickHouse kustomization, including the migrate Job
- LiteLLM kustomization

It does not apply hub, graph, harness, or observability Helm releases. Those are applied later by `up.sh`.

## CoreDNS

Pods reach host MinIO as `host.k3d.internal`. `up.sh` patches CoreDNS NodeHosts when that name is missing.
