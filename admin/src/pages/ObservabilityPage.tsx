import { useEffect, useState } from "react";
import { request } from "../api";

type TelemetryPayload = {
  logsReady: boolean;
  tracesReady: boolean;
  logs: Record<string, unknown>[];
  traces: Record<string, unknown>[];
};

type ObservabilityStatus = {
  grafana?: { ok: boolean };
  prometheus?: { ok: boolean };
  counts?: Record<string, number | null>;
};

export function ObservabilityPage() {
  const [status, setStatus] = useState<ObservabilityStatus | null>(null);
  const [payload, setPayload] = useState<TelemetryPayload | null>(null);
  const [error, setError] = useState("");

  async function load() {
    setError("");
    const [nextStatus, nextPayload] = await Promise.all([
      request<ObservabilityStatus>("/api/observability"),
      request<TelemetryPayload>("/api/observability/telemetry"),
    ]);
    setStatus(nextStatus);
    setPayload(nextPayload);
  }

  useEffect(() => {
    load().catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  const empty = payload && !payload.logsReady && !payload.tracesReady;

  return (
    <>
      <div className="page-head">
        <p className="kicker">Observability</p>
        <h1>Sampled telemetry</h1>
        <p className="lede">
          ClickHouse database telemetry holds a 10 percent sample of logs and traces. Audit rows stay on the Audit page.
          Grafana is at <a href="http://127.0.0.1:3000">127.0.0.1:3000</a>.
        </p>
      </div>
      <div className="toolbar" style={{ marginBottom: 14 }}>
        <button className="ghost" onClick={() => load().catch((err) => setError(err instanceof Error ? err.message : String(err)))}>
          Refresh
        </button>
        {status?.counts
          ? Object.entries(status.counts).map(([name, count]) => (
              <span key={name} className="pill">
                {name}: {count == null ? "absent" : count}
              </span>
            ))
          : null}
      </div>
      {error ? <p className="bad">{error}</p> : null}
      {empty ? <p className="muted">Collector schema is not in ClickHouse yet. Wait for collector-gateway, then refresh.</p> : null}
      <div className="obs-layout">
        <section className="pane">
          <p className="kind">Sampled logs</p>
          <TelemetryTable rows={payload?.logs || []} columns={["timestamp", "serviceName", "severity", "traceId", "body"]} />
        </section>
        <section className="pane">
          <p className="kind">Sampled traces</p>
          <TelemetryTable rows={payload?.traces || []} columns={["timestamp", "serviceName", "spanName", "traceId", "duration"]} />
        </section>
      </div>
    </>
  );
}

function TelemetryTable({ rows, columns }: { rows: Record<string, unknown>[]; columns: string[] }) {
  if (!rows.length) return <p className="muted">No rows yet.</p>;
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {columns.map((column) => (
                <td key={column}>{String(row[column] ?? "")}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
