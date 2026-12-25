import { useEffect, useState } from "react";
import { request, scopePayload } from "../api";
import { ScopeDial } from "../components/ScopeDial";
import { runNamespaceOf } from "../lib/runs";
import { useStore } from "../store";
import type { EvalDetail, EvalRun, Evaluation, RunRecord } from "../types";

export function EvaluationsPage() {
  const store = useStore();
  const [tab, setTab] = useState<"definitions" | "executions">("definitions");
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [runs, setRuns] = useState<EvalRun[]>([]);
  const [harnessRuns, setHarnessRuns] = useState<RunRecord[]>([]);
  const [selected, setSelected] = useState("");
  const [selectedRun, setSelectedRun] = useState("");
  const [detail, setDetail] = useState<EvalDetail | null>(null);
  const [execution, setExecution] = useState<EvalRun | null>(null);
  const [compareA, setCompareA] = useState("");
  const [compareB, setCompareB] = useState("");
  const [compare, setCompare] = useState<unknown>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    const namespaces = store.trees.map((tree) => tree.id);
    const listed = await Promise.all(
      namespaces.map(async (namespace) => {
        const payload = await request<{ evaluations?: Evaluation[] }>(`/api/harness/v1/evals?namespace=${encodeURIComponent(namespace)}`);
        return payload.evaluations || [];
      }),
    );
    const seen = new Set<string>();
    const next: Evaluation[] = [];
    for (const item of listed.flat()) {
      const key = `${item.id}@${item.version}`;
      if (seen.has(key)) continue;
      seen.add(key);
      next.push(item);
    }
    setEvaluations(next);
    const executions = await request<{ runs?: EvalRun[] }>("/api/harness/v1/evals/runs");
    setRuns(executions.runs || []);
    const listedRuns = await request<{ runs?: RunRecord[] }>("/api/harness/v1/runs");
    setHarnessRuns((listedRuns.runs || []).filter((run) => run.status === "completed"));
  }

  useEffect(() => {
    load().catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [store.namespace]);

  useEffect(() => {
    if (!selected) {
      setDetail(null);
      return;
    }
    const [id, version] = selected.split("@");
    request<EvalDetail>(`/api/harness/v1/evals/${encodeURIComponent(id)}?version=${encodeURIComponent(version || "")}`)
      .then(setDetail)
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [selected]);

  useEffect(() => {
    if (!selectedRun) {
      setExecution(null);
      return;
    }
    request<EvalRun>(`/api/harness/v1/evals/runs/${encodeURIComponent(selectedRun)}`)
      .then(setExecution)
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [selectedRun]);

  async function startExecution() {
    if (!detail?.definition) return;
    setError("");
    try {
      const started = await request<EvalRun>(`/api/harness/v1/evals/${encodeURIComponent(detail.definition.id)}/runs`, {
        method: "POST",
        body: JSON.stringify({
          scope: scopePayload(detail.definition.scope || store.namespace, store.generation),
          version: detail.definition.version,
        }),
      });
      setSelectedRun(started.evalRunId);
      setTab("executions");
      setNotice(`Started ${started.evalRunId}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function runCompare() {
    setError("");
    try {
      setCompare(
        await request("/api/harness/v1/evals/compare", {
          method: "POST",
          body: JSON.stringify({ baseline: compareA, candidate: compareB }),
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <>
      <div className="page-head">
        <p className="kicker">Evaluations</p>
        <h1>Definitions and scores</h1>
        <p className="lede">Read published evaluations, start an execution against the current generation, and compare scored pin sets.</p>
      </div>
      <ScopeDial />
      <div className="toolbar" style={{ marginBottom: 14 }}>
        <div className="tabs">
          <button className="chip" aria-current={tab === "definitions" ? "true" : undefined} onClick={() => setTab("definitions")}>
            Definitions
          </button>
          <button className="chip" aria-current={tab === "executions" ? "true" : undefined} onClick={() => setTab("executions")}>
            Executions
          </button>
        </div>
      </div>
      {error ? <p className="bad">{error}</p> : null}
      {notice ? <p className="ok">{notice}</p> : null}
      <div className="eval-layout">
        <section className="pane">
          {tab === "definitions" ? (
            <>
              <p className="kind">Definitions</p>
              <ul className="hit-list">
                {evaluations.map((item) => (
                  <li key={`${item.id}@${item.version}`}>
                    <button type="button" onClick={() => setSelected(`${item.id}@${item.version}`)}>
                      <span>{item.name || item.id}</span>
                      <small>
                        {item.id}@{item.version} · {item.scope || "platform"}
                      </small>
                    </button>
                  </li>
                ))}
              </ul>
              {!evaluations.length ? <p className="muted">No evaluations yet. Save one from a completed chat run.</p> : null}
              <p className="kind">Completed runs</p>
              <ul className="hit-list">
                {harnessRuns.map((run) => (
                  <li key={run.run_id}>
                    <button
                      type="button"
                      onClick={async () => {
                        const full = await request<RunRecord>(`/api/harness/v1/runs/${encodeURIComponent(run.run_id)}`);
                        store.setCurrentRun(full);
                        if (full.workflow) store.setWorkflow(full.workflow);
                        location.hash = "#/";
                      }}
                    >
                      <span>{run.plan?.workflow || run.workflow || run.goal || run.run_id}</span>
                      <small>
                        {run.run_id} · {runNamespaceOf(run)}
                      </small>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <p className="kind">Executions</p>
              <ul className="hit-list">
                {runs.map((item) => (
                  <li key={item.evalRunId}>
                    <button type="button" onClick={() => setSelectedRun(item.evalRunId)}>
                      <span>{item.evaluation || item.evalRunId}</span>
                      <small>
                        {item.status}
                        {item.metrics?.passRate != null ? ` · ${Math.round(item.metrics.passRate * 100)}%` : ""}
                      </small>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="kind">Compare</p>
              <div className="form">
                <select value={compareA} onChange={(event) => setCompareA(event.target.value)}>
                  <option value="">Baseline execution</option>
                  {runs.map((item) => (
                    <option key={item.evalRunId} value={item.evalRunId}>
                      {item.evalRunId}
                    </option>
                  ))}
                </select>
                <select value={compareB} onChange={(event) => setCompareB(event.target.value)}>
                  <option value="">Candidate execution</option>
                  {runs.map((item) => (
                    <option key={`b-${item.evalRunId}`} value={item.evalRunId}>
                      {item.evalRunId}
                    </option>
                  ))}
                </select>
                <button className="primary" type="button" onClick={() => void runCompare()} disabled={!compareA || !compareB}>
                  Compare
                </button>
              </div>
            </>
          )}
        </section>
        <section className="pane">
          {tab === "definitions" && detail?.definition ? (
            <>
              <p className="kicker">evaluation</p>
              <h2>{detail.definition.name || detail.definition.id}</h2>
              <p className="muted">
                {detail.definition.id}@{detail.definition.version} · {detail.definition.scope || "platform"} · target{" "}
                {detail.definition.target?.ref} · pass {detail.definition.pass?.minPassRate ?? 1}
              </p>
              <p>
                <button className="primary" type="button" onClick={() => void startExecution()}>
                  Start execution
                </button>
              </p>
              {(detail.cases || []).map((item) => (
                <div key={item.id}>
                  <p className="kind">
                    {item.id}@{item.version}
                  </p>
                  <ul className="eval-assertions">
                    {(item.assertions || []).map((assertion) => (
                      <li key={`${item.id}-${assertion.kind}-${assertion.capability || assertion.hubId || ""}`}>
                        <span>{assertion.kind}</span>
                        <small>{assertion.capability || assertion.hubId || ""}</small>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </>
          ) : null}
          {tab === "executions" && execution ? (
            <>
              <p className="kicker">{execution.status}</p>
              <h2>{execution.evaluation || execution.evalRunId}</h2>
              <p className="muted">
                {execution.evalRunId} · {execution.namespace || execution.scope?.namespace || ""}
                {execution.generation != null ? ` · generation ${execution.generation}` : ""}
              </p>
              <div className="eval-score">
                <span>pass rate {execution.metrics?.passRate != null ? `${Math.round(execution.metrics.passRate * 100)}%` : "—"}</span>
                <span>
                  {execution.metrics?.passed ?? 0} / {execution.metrics?.total ?? 0} cases
                </span>
              </div>
              <p className="kind">Pin set</p>
              <pre>{JSON.stringify(execution.pins || {}, null, 2)}</pre>
              {(execution.cases || []).map((item) => (
                <div key={item.case || item.caseId}>
                  <p className="kind">
                    {item.case || item.caseId} · {item.passed ? "passed" : "failed"}
                  </p>
                  {item.runId ? (
                    <p>
                      <button
                        className="ghost"
                        type="button"
                        onClick={async () => {
                          const run = await request<RunRecord>(`/api/harness/v1/runs/${encodeURIComponent(item.runId || "")}`);
                          store.setCurrentRun(run);
                          if (run.workflow) store.setWorkflow(run.workflow);
                          location.hash = "#/";
                        }}
                      >
                        Open harness run {item.runId}
                      </button>
                    </p>
                  ) : null}
                  <ul className="eval-assertions">
                    {(item.assertions || []).map((assertion) => (
                      <li key={`${item.case}-${assertion.kind}`}>
                        <span className={assertion.passed ? "ok" : "bad"}>{assertion.kind}</span>
                        <small>{assertion.passed ? "passed" : "failed"}</small>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </>
          ) : null}
          {compare ? (
            <>
              <p className="kind">Comparison</p>
              <pre>{JSON.stringify(compare, null, 2)}</pre>
            </>
          ) : null}
          {tab === "definitions" && !detail ? <p className="muted">Select a definition to read its cases and start an execution.</p> : null}
          {tab === "executions" && !execution && !compare ? <p className="muted">Select an execution to read scores.</p> : null}
        </section>
      </div>
    </>
  );
}
