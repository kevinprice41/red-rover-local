import { useEffect, useState } from "react";
import { request } from "../api";

type AuditPayload = {
  ready: boolean;
  rows: Record<string, unknown>[];
};

export function AuditPage() {
  const [runId, setRunId] = useState("");
  const [evalRunId, setEvalRunId] = useState("");
  const [action, setAction] = useState("");
  const [payload, setPayload] = useState<AuditPayload | null>(null);
  const [error, setError] = useState("");

  async function load() {
    setError("");
    const params = new URLSearchParams();
    if (runId) params.set("runId", runId);
    if (evalRunId) params.set("evalRunId", evalRunId);
    if (action) params.set("action", action);
    const query = params.toString();
    setPayload(await request<AuditPayload>(`/api/observability/audit${query ? `?${query}` : ""}`));
  }

  useEffect(() => {
    load().catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  return (
    <>
      <div className="page-head">
        <p className="kicker">Audit</p>
        <h1>Application decisions</h1>
        <p className="lede">
          Every log with <code>red-rover.record=audit</code> lands in ClickHouse database audit. Tokens, prompts, and completions stay out of these rows.
        </p>
      </div>
      <div className="toolbar" style={{ marginBottom: 14 }}>
        <label>
          Run id
          <input value={runId} onChange={(event) => setRunId(event.target.value)} />
        </label>
        <label>
          Eval run id
          <input value={evalRunId} onChange={(event) => setEvalRunId(event.target.value)} />
        </label>
        <label>
          Action
          <input value={action} onChange={(event) => setAction(event.target.value)} placeholder="run.accept" />
        </label>
        <button className="primary" onClick={() => load().catch((err) => setError(err instanceof Error ? err.message : String(err)))}>
          Filter
        </button>
      </div>
      {error ? <p className="bad">{error}</p> : null}
      {payload && !payload.ready ? <p className="muted">audit.otel_logs is not created yet. Start a harness run after the collector is Ready.</p> : null}
      {payload?.ready && !payload.rows.length ? <p className="muted">No audit rows match this filter.</p> : null}
      {payload?.rows.length ? (
        <div className="table-wrap pane">
          <table className="data-table">
            <thead>
              <tr>
                <th>timestamp</th>
                <th>action</th>
                <th>decision</th>
                <th>runId</th>
                <th>evalRunId</th>
                <th>resource</th>
                <th>traceId</th>
              </tr>
            </thead>
            <tbody>
              {payload.rows.map((row, index) => (
                <tr key={index}>
                  <td>{String(row.timestamp ?? "")}</td>
                  <td>{String(row.action ?? "")}</td>
                  <td>{String(row.decision ?? "")}</td>
                  <td>{String(row.runId ?? "")}</td>
                  <td>{String(row.evalRunId ?? "")}</td>
                  <td>{String(row.resource ?? "")}</td>
                  <td>{String(row.traceId ?? "")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </>
  );
}
