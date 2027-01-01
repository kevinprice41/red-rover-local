# Observability

`install-charts.sh` applies Grafana admin Secret and the audit dashboard, then installs GitOps charts whose versions come from sibling `versions.yaml`. MinIO stands in for the telemetry bucket. Local overlays set `nodeSelector: null` on Grafana, Prometheus, kube-state-metrics, Loki single binary and gateway, Tempo, and the collector gateway so Helm drops the GitOps `workload` selectors. Local overlays set PVC storage class `local-path` on Grafana, Prometheus, Loki, and Tempo.

`install-observability.sh` execs `install-charts.sh`.

## Charts

| Release | Catalog name | Version | Namespace |
| --- | --- | --- | --- |
| monitoring | monitoring | 97.3.1 | observability |
| loki | loki | 22.8.4 | observability |
| tempo | tempo | 3.2.2 | observability |
| collector-gateway | collector | 0.185.2 | observability |
| collector-agent | collector | 0.185.2 | observability-node |
| node-exporter | node-exporter | 6.0.1 | observability-node |

## Prometheus and Grafana

kube-prometheus-stack fullname `monitoring`. Node exporter inside that chart is disabled. Alertmanager is disabled. Prometheus chart Service is ClusterIP. Host LoadBalancer `prometheus-host` publishes `9090`. Retention 2d / 4GB, PVC 5Gi on `local-path`. ServiceMonitor and PodMonitor selectors use namespace label `red-rover.io/metrics: "true"`.

Grafana is LoadBalancer `3000`. Admin Secret `grafana-admin` is `admin` / `local-grafana-admin`. Persistence 1Gi on `local-path`. Plugin `grafana-clickhouse-datasource`. Anonymous auth and generic OAuth are off. Local overlay sets `grafana.extraSecretMounts` to `[]` so Grafana does not mount Secret `grafana-oauth`, and sets `grafana.ini.auth.generic_oauth.client_secret` to `$__env{GF_AUTH_GENERIC_OAUTH_CLIENT_SECRET}` so Grafana does not expand the GitOps `$__file` secret path. Ingress is off. The Keycloak realm includes client `grafana`, and this local Grafana profile keeps generic OAuth off.

Datasources:

| Name | UID | Target |
| --- | --- | --- |
| Loki | `loki` | `http://loki-gateway.observability.svc.cluster.local` |
| Tempo | `tempo` | `http://tempo.observability.svc.cluster.local:3200` |
| ClickHouse | `clickhouse` | native `clickhouse-data.data.svc.cluster.local:9000`, user `grafana`, database `telemetry` |
| ClickHouse audit | `clickhouse-audit` | same host, database `audit` |

Grafana password for ClickHouse comes from Secret `clickhouse-users` key `grafana`.

Sidecars load ConfigMaps labeled `red-rover.io/dashboard` and `red-rover.io/datasource` in `observability`.

Dashboard `dashboard-audit` is titled Authorization decisions. It queries `otel_logs` on datasource `clickhouse-audit` for today's rows.

## Loki

Monolithic, auth off, replication 1. Object store S3 bucket `red-rover-local-telemetry` at `host.rancher-desktop.internal:9000` with `local-access` / `local-secret`. Retention 744h. Single binary PVC 2Gi on `local-path`. Gateway enabled. Canary and caches off. Local overlay sets Loki probe `timeoutSeconds: 5` and a `/ready` startup probe.

## Tempo

Retention 168h. OTLP 4317 and 4318. Trace backend S3 bucket `red-rover-local-telemetry` on the same MinIO endpoint. Metrics generator remote-writes to `monitoring-prometheus.observability.svc.cluster.local:9090`. PVC 2Gi on `local-path`.

## Collector gateway

Image `otel/opentelemetry-collector-contrib`. OTLP 4317 and 4318. Passwords from Secret `clickhouse-users`. Chart defaults already disable unused receivers, processors, exporters, and the metrics pipeline. The local overlay does not set those components to `null`, because Helm keeps overlay nulls in the rendered collector config and collector chart `0.185.2` rejects them.

Pipelines:

| Pipeline | Path |
| --- | --- |
| logs | OTLP, redact, Loki |
| traces | OTLP, redact, Tempo |
| logs/analytics | drop audit, sample 10 percent, ClickHouse `telemetry` |
| traces/analytics | sample 10 percent, ClickHouse `telemetry` |
| logs/audit | keep `red-rover.record=audit`, ClickHouse `audit` |

Redact deletes `http.request.header.authorization` and `url.query`. Telemetry TTL 720h. Audit TTL 2160h. Both ClickHouse exporters set `create_schema: true`. Local overlays set collector startup, liveness, and readiness probes to `timeoutSeconds: 5`. The startup probe waits up to 180s on health port 13133 so Helm `--wait` does not sit on CrashLoopBackOff while ClickHouse schema init is still running.

## Collector agent

DaemonSet in `observability-node`. Tails `/var/log/pods/*/*/*.log`, excludes `observability-node_*`. Starts at end. Parses container logs. JSON bodies that start with `{` become attributes. Adds namespace, pod, and deployment names. Forwards to `collector-gateway.observability.svc.cluster.local:4317`. Chart defaults already disable unused receivers, processors, exporters, traces, and metrics. The local overlay does not set those components to `null`. Local overlay uses the same startup, liveness, and readiness probe timeouts as the gateway.

## Node exporter

Separate chart in `observability-node`. Tolerates every taint. ServiceMonitor labeled `red-rover.io/metrics: "true"`.

## Workload OTLP

Hub, graph, harness, and LiteLLM export to `http://collector-gateway.observability.svc:4317`. The local RBAC Deployment does not set an OTLP endpoint. The local foundation Deployment does not set an OTLP endpoint.

## Admin views

`GET /api/observability` probes Grafana and Prometheus and counts `audit.otel_logs`, `telemetry.otel_logs`, and `telemetry.otel_traces` when those tables exist.

`GET /api/observability/telemetry` returns the latest 200 sampled logs and traces.

`GET /api/observability/audit` returns the latest 200 audit rows, with optional `runId`, `evalRunId`, and `action` filters.
