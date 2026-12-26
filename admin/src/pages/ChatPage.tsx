import { useMemo, useState } from "react";
import { request, scopePayload } from "../api";
import roverAgent from "../assets/rover-agent.png";
import { DocumentCard } from "../components/DocumentCard";
import { ScopeDial } from "../components/ScopeDial";
import { hubIdFor, lakeKey, nextLocalId, wrapHubDocument } from "../lib/documents";
import { applyEvalVersion, evaluationFromRun } from "../lib/evals";
import { assistantText, runCitations, stepState, waitingText, writtenDocuments } from "../lib/runs";
import {
  AGENT_CHIPS,
  collectionsForAgent,
  labelFor,
  stageForAgent,
  writeStageFor,
} from "../lib/stages";
import { useStore } from "../store";
import type { AttachedDocument, HubListDoc, RunRecord } from "../types";

const SETTLED = new Set(["waiting", "completed", "failed", "cancelled"]);

type RunEvent = { type?: string; stepId?: string; capability?: string; text?: string };

async function loadRun(runId: string) {
  const run = await request<RunRecord>(`/api/harness/v1/runs/${encodeURIComponent(runId)}`);
  let events: RunEvent[] = [];
  try {
    const response = await fetch(`/api/harness/v1/runs/${encodeURIComponent(runId)}/events?follow=false`);
    const text = await response.text();
    events = text
      .split("\n")
      .filter((line) => line.startsWith("data: "))
      .map((line) => JSON.parse(line.slice(6)));
  } catch {
    events = [];
  }
  return { run, events };
}

async function waitForRun(runId: string, onUpdate: (loaded: { run: RunRecord; events: RunEvent[] }) => void) {
  for (;;) {
    const loaded = await loadRun(runId);
    onUpdate(loaded);
    if (SETTLED.has(loaded.run.status)) return loaded;
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
}

async function neighborhood(namespace: string, hubId: string) {
  try {
    const payload = await request<{ edges?: { relation: string; object: string; subject: string }[] }>(
      `/api/hub/v1/products/${encodeURIComponent(namespace)}/graph/neighborhood/${encodeURIComponent(hubId)}`,
    );
    return (payload.edges || []).map((edge) => ({
      relation: edge.relation,
      object: edge.subject === hubId ? edge.object : edge.subject,
    }));
  } catch {
    return [];
  }
}

export function ChatPage() {
  const store = useStore();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [answer, setAnswer] = useState("");
  const [evalNotice, setEvalNotice] = useState("");
  const collections = collectionsForAgent(store.agent);
  const stage = stageForAgent(store.agent);
  const tree = store.trees.find((item) => item.id === store.namespace);
  const written = writtenDocuments(store.currentRun);
  const citations = runCitations(store.currentRun);
  const productCitations = citations.filter((item) => item.includes(`doc:product:${store.namespace}:`));
  const otherCitations = citations.filter((item) => !item.includes(`doc:product:${store.namespace}:`));

  const goalWithContext = useMemo(() => {
    return (text: string) => {
      if (!store.attached.length) return text;
      const cites = store.attached.map((doc) => doc.hubId).join(", ");
      return `${text}\n\nUse these hub documents already stored in ${store.namespace}: ${cites}`;
    };
  }, [store.attached, store.namespace]);

  async function send(text: string) {
    const goal = text.trim();
    if (!goal || !store.namespace) return;
    setBusy(true);
    setError("");
    setEvalNotice("");
    store.setMessages((current) => [...current, { id: `u_${Date.now()}`, role: "user", text: goal }]);
    setDraft("");
    const body: Record<string, unknown> = {
      scope: scopePayload(store.namespace, store.generation),
      goal: goalWithContext(goal),
      input: {
        hubIds: store.attached.map((doc) => doc.hubId),
        documents: store.attached.map((doc) => doc.key),
        collection: store.collection,
        stage: stage?.id || "",
      },
    };
    if (store.sessionId) body.sessionId = store.sessionId;
    if (store.workflow) body.workflow = store.workflow;
    try {
      const started = await request<RunRecord>("/api/harness/v1/runs", {
        method: "POST",
        body: JSON.stringify(body),
      });
      store.setCurrentRun(started);
      if (started.session_id) store.setSessionId(started.session_id);
      const loaded = started.run_id
        ? await waitForRun(started.run_id, ({ run, events }) => {
            store.setCurrentRun(run);
            store.setRunEvents(events);
          })
        : { run: started, events: [] };
      store.setCurrentRun(loaded.run);
      store.setRunEvents(loaded.events);
      if (loaded.run.session_id) store.setSessionId(loaded.run.session_id);
      store.setMessages((current) => [
        ...current,
        { id: `a_${loaded.run.run_id}`, role: "assistant", text: assistantText(loaded.run), runId: loaded.run.run_id },
      ]);
      await store.refreshTrees();
      await store.refreshScope();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function resume() {
    if (!store.currentRun?.run_id || !answer.trim()) return;
    setBusy(true);
    setError("");
    try {
      store.setMessages((current) => [...current, { id: `u_${Date.now()}`, role: "user", text: answer.trim() }]);
      const resumed = await request<RunRecord>(`/api/harness/v1/runs/${store.currentRun.run_id}/input`, {
        method: "POST",
        body: JSON.stringify({ answer: answer.trim(), answers: { answer: answer.trim() }, choice: answer.trim() }),
      });
      store.setCurrentRun(resumed);
      const loaded = resumed.run_id
        ? await waitForRun(resumed.run_id, ({ run, events }) => {
            store.setCurrentRun(run);
            store.setRunEvents(events);
          })
        : { run: resumed, events: [] };
      store.setCurrentRun(loaded.run);
      store.setRunEvents(loaded.events);
      store.setMessages((current) => [
        ...current,
        { id: `a_${loaded.run.run_id}_${Date.now()}`, role: "assistant", text: assistantText(loaded.run), runId: loaded.run.run_id },
      ]);
      setAnswer("");
      await store.refreshTrees();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function attachFiles(files: FileList | null) {
    if (!files?.length || !store.namespace) return;
    setBusy(true);
    setError("");
    try {
      const existing = (tree?.collections[store.collection] || []) as HubListDoc[];
      for (const file of [...files]) {
        const source = await file.text();
        const localId = nextLocalId(store.collection, existing);
        existing.push({ key: "", id: "", localId, type: "", name: file.name });
        const wrapped = wrapHubDocument({
          collection: store.collection,
          localId,
          filename: file.name,
          source,
        });
        const key = lakeKey(store.namespace, store.collection, localId);
        const writeStage = writeStageFor(store.agent, store.collection);
        await request("/api/hub/v1/documents", {
          method: "PUT",
          body: JSON.stringify({
            key,
            raw: wrapped.raw,
            ...(writeStage ? { stage: writeStage } : {}),
          }),
        });
        await request(`/api/hub/v1/products/${encodeURIComponent(store.namespace)}/project`, { method: "POST" }).catch(
          () => undefined,
        );
        const hubId = hubIdFor(store.namespace, localId);
        const links = await neighborhood(store.namespace, hubId);
        const attached: AttachedDocument = {
          key,
          hubId,
          localId,
          name: wrapped.name,
          collection: store.collection,
          namespace: store.namespace,
          generation: store.generation,
          links,
        };
        store.attachDocument(attached);
        store.setMessages((current) => [
          ...current,
          {
            id: `d_${hubId}`,
            role: "system",
            text: `Stored ${wrapped.name} at ${key} as ${hubId}.`,
          },
        ]);
      }
      await store.refreshTrees();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function saveEvaluation() {
    if (!store.currentRun || store.currentRun.status !== "completed") return;
    setBusy(true);
    setError("");
    try {
      const body = evaluationFromRun(store.currentRun, store.runEvents);
      let version = "1";
      try {
        const existing = await request<{ definition?: { version?: string } }>(
          `/api/harness/v1/evals/${encodeURIComponent(body.definition.id)}`,
        );
        version = String(Number(existing.definition?.version || 0) + 1);
      } catch {
        version = "1";
      }
      applyEvalVersion(body, version);
      const published = await request<{ definition: { id: string; version: string } }>("/api/harness/v1/evals", {
        method: "POST",
        body: JSON.stringify(body),
      });
      setEvalNotice(`Saved ${published.definition.id}@${published.definition.version}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-head">
        <p className="kicker">Chat</p>
        <h1>Agent chat</h1>
        <p className="lede">
          Choose a namespace and an agent to start a run. Attach source documents or save a completed run as an evaluation.
        </p>
      </div>
      <ScopeDial />
      <div className="agent-picker" role="group" aria-label="Agent">
        {AGENT_CHIPS.map((chip) => (
          <button
            key={chip.id}
            className="chip"
            aria-current={store.agent === chip.id ? "true" : undefined}
            onClick={() => store.setAgent(chip.id)}
          >
            {chip.label}
          </button>
        ))}
      </div>
      <div className="chat-layout">
        <section className="pane">
          <header className="conversation-head">
            <h2>Conversation</h2>
            <button className="ghost" type="button" onClick={() => store.resetConversation()}>New conversation</button>
          </header>
          <div className="thread">
            {store.messages.length ? (
              store.messages.map((message) => (
                <div key={message.id} className={`bubble ${message.role}`}>
                  {message.text}
                </div>
              ))
            ) : (
              <div className="chat-empty">
                <img src={roverAgent} width="64" height="64" alt="" />
                <strong>What would you like to work on?</strong>
                <p>Describe a goal for the selected agent.</p>
              </div>
            )}
            {busy && store.runEvents.at(-1)?.text ? (
              <div className="bubble system">{store.runEvents.at(-1)?.text}</div>
            ) : null}
          </div>
          {store.currentRun?.status === "waiting" ? (
            <form
              className="composer"
              onSubmit={(event) => {
                event.preventDefault();
                void resume();
              }}
            >
              <label className="muted" htmlFor="run-answer">{waitingText(store.currentRun)}</label>
              {(store.currentRun.waiting?.choices || []).length ? (
                <div className="chip-row">
                  {(store.currentRun.waiting?.choices || []).map((choice) => (
                    <button key={choice} className="chip" type="button" onClick={() => setAnswer(choice)}>
                      {choice}
                    </button>
                  ))}
                </div>
              ) : null}
              <div className="composer-row">
                <textarea id="run-answer" value={answer} onChange={(event) => setAnswer(event.target.value)} rows={3} />
                <button className="primary" type="submit" disabled={busy}>
                  Continue
                </button>
              </div>
            </form>
          ) : (
            <form
              className="composer"
              onSubmit={(event) => {
                event.preventDefault();
                void send(draft);
              }}
            >
              <div className="toolbar">
                <label className="muted">
                  Store attachments in{" "}
                  <select value={store.collection} onChange={(event) => store.setCollection(event.target.value)}>
                    {collections.map((item) => (
                      <option key={item} value={item}>
                        {labelFor(item)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="attachment-control">
                  Attach Markdown or text
                  <input
                    type="file"
                    accept=".md,.txt,text/markdown,text/plain"
                    multiple
                    className="visually-hidden"
                    onChange={(event) => {
                      void attachFiles(event.target.files);
                      event.target.value = "";
                    }}
                  />
                </label>
              </div>
              <div className="composer-row">
                <textarea
                  aria-label="Run goal"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder="Describe the goal for this scoped run"
                  rows={3}
                />
                <button className="primary" type="submit" disabled={busy || !draft.trim()}>
                  {busy ? "Running…" : "Send"}
                </button>
              </div>
            </form>
          )}
          {error ? <p className="bad">{error}</p> : null}
        </section>
        <aside className="pane">
          <p className="kicker">This run</p>
          <h2>{store.currentRun?.workflow || store.currentRun?.plan?.workflow || store.workflow || "Planner selects from the goal"}</h2>
          <p className="muted">
            {store.namespace}
            {store.generation != null ? ` · generation ${store.generation}` : ""}
            {store.currentRun?.run_id ? ` · ${store.currentRun.run_id}` : ""}
          </p>
          {store.currentRun ? (
            <>
              <p className="kind">Plan</p>
              <ol className="flow">
                {(store.currentRun.plan?.steps || []).map((step) => (
                  <li key={step.id}>
                    <span>
                      {step.id}
                      <small>
                        {" "}
                        · {step.capability}
                      </small>
                    </span>
                    <small>{stepState(store.currentRun, step)}</small>
                  </li>
                ))}
              </ol>
              {citations.length ? (
                <>
                  <p className="kind">Citations</p>
                  <div className="pills">
                    {[...productCitations, ...otherCitations].slice(0, 16).map((item) => (
                      <button
                        key={item}
                        className="pill"
                        type="button"
                        onClick={() => {
                          location.hash = `#/knowledge/${encodeURIComponent(item)}`;
                        }}
                      >
                        {item.split(":").at(-1)}
                      </button>
                    ))}
                    {citations.length > 16 ? <span>{citations.length - 16} more</span> : null}
                  </div>
                </>
              ) : null}
              {store.currentRun.status === "completed" ? (
                <p>
                  <button className="primary" type="button" onClick={() => void saveEvaluation()} disabled={busy}>
                    Save as evaluation
                  </button>
                </p>
              ) : null}
              {evalNotice ? <p className="ok">{evalNotice}</p> : null}
            </>
          ) : (
            <p className="muted">Start a conversation to see the produced workflow.</p>
          )}
          <p className="kind">Attached documents</p>
          <div className="attach-list">
            {store.attached.map((doc) => (
              <DocumentCard
                key={doc.hubId}
                doc={doc}
                onOpen={() => {
                  location.hash = `#/knowledge/${encodeURIComponent(doc.hubId)}`;
                }}
                onRemove={() => store.detachDocument(doc.hubId)}
              />
            ))}
            {!store.attached.length ? <p className="muted">Attach a document to store it in the hub for this scope.</p> : null}
          </div>
          {written.length ? (
            <>
              <p className="kind">Written by this run</p>
              <div className="attach-list">
                {written.map((doc) => (
                  <DocumentCard
                    key={doc.key || doc.id || doc.localId}
                    doc={doc}
                    onOpen={() => {
                      if (doc.id) location.hash = `#/knowledge/${encodeURIComponent(doc.id)}`;
                    }}
                  />
                ))}
              </div>
            </>
          ) : null}
        </aside>
      </div>
    </>
  );
}
