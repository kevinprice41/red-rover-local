import { useEffect, useMemo, useState } from "react";
import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import { request, scopePayload } from "../api";
import { ScopeDial } from "../components/ScopeDial";
import { capabilityRef, capabilityScope } from "../lib/runs";
import { useStore } from "../store";
import type { AlignResult, Capability } from "../types";

const LAYERS = ["workflow", "codeMode", "agent", "skill", "tool", "script", "library", "contract"];

function nodeId(item: Capability) {
  return capabilityRef(item);
}

function refOf(value: string | Capability) {
  return typeof value === "string" ? value : capabilityRef(value);
}

function CapabilityNode({ data }: { data: { label: string; kind: string; scope: string } }) {
  return (
    <div className="cap-node">
      <Handle type="target" position={Position.Top} />
      <strong>{data.label}</strong>
      <small>
        {data.kind} · {data.scope || "platform"}
      </small>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}

const nodeTypes = { capability: CapabilityNode };

export function RegistryPage() {
  const store = useStore();
  const [kind, setKind] = useState("");
  const [scopeFilter, setScopeFilter] = useState("");
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<string>("");
  const [alignments, setAlignments] = useState<Record<string, AlignResult>>({});
  const [queryMode, setQueryMode] = useState<"search" | "dial" | "list">("search");
  const [query, setQuery] = useState("design");
  const [queryRef, setQueryRef] = useState("factory.design@2");
  const [queryKind, setQueryKind] = useState("workflow");
  const [queryResult, setQueryResult] = useState<unknown>(null);
  const [queryError, setQueryError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const runnable = store.registry.filter((item) => item.kind === "workflow" || item.kind === "agent" || item.kind === "codeMode");
      const next: Record<string, AlignResult> = {};
      await Promise.all(
        runnable.map(async (item) => {
          try {
            const aligned = await request<AlignResult>("/api/harness/v1/registry/resolve", {
              method: "POST",
              body: JSON.stringify({ ref: capabilityRef(item), align: true, scope: scopePayload(store.namespace, store.generation) }),
            });
            next[capabilityRef(item)] = aligned;
          } catch {
            /* keep the node even if alignment fails */
          }
        }),
      );
      if (!cancelled) setAlignments(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [store.registry, store.namespace, store.generation]);

  const visible = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return store.registry.filter((item) => {
      if (kind && item.kind !== kind) return false;
      const scope = capabilityScope(item);
      if (scopeFilter === "platform" && scope) return false;
      if (scopeFilter === "namespace" && scope !== store.namespace) return false;
      if (!needle) return true;
      return `${item.name} ${item.id} ${item.description} ${item.kind}`.toLowerCase().includes(needle);
    });
  }, [store.registry, kind, scopeFilter, filter, store.namespace]);

  const { nodes, edges } = useMemo(() => {
    const byLayer = new Map<string, Capability[]>();
    for (const item of visible) {
      const layer = LAYERS.includes(item.kind) ? item.kind : "tool";
      const list = byLayer.get(layer) || [];
      list.push(item);
      byLayer.set(layer, list);
    }
    const nodes: Node[] = [];
    let y = 24;
    LAYERS.forEach((layer) => {
      const items = (byLayer.get(layer) || []).slice().sort((a, b) => a.id.localeCompare(b.id));
      items.forEach((item, index) => {
        const column = index % 5;
        const row = Math.floor(index / 5);
        nodes.push({
          id: nodeId(item),
          type: "capability",
          position: { x: 24 + column * 200, y: y + row * 92 },
          data: { label: item.name || item.id, kind: item.kind, scope: capabilityScope(item) },
          className: selected === nodeId(item) ? "is-selected" : "",
        });
      });
      if (items.length) y += Math.ceil(items.length / 5) * 92 + 36;
    });
    const visibleIds = new Set(nodes.map((node) => node.id));
    const edges: Edge[] = [];
    const resolveId = (ref: string) => {
      const exact = [...visibleIds].find((id) => id === ref);
      if (exact) return exact;
      const prefix = `${ref.split("@")[0]}@`;
      return [...visibleIds].find((id) => id.startsWith(prefix));
    };
    const addEdge = (source: string, target: string, label: string) => {
      const sourceId = resolveId(source);
      const targetId = resolveId(target);
      if (!sourceId || !targetId || sourceId === targetId) return;
      const id = `${sourceId}->${targetId}:${label}`;
      if (edges.some((edge) => edge.id === id)) return;
      if (selected && sourceId !== selected && targetId !== selected) return;
      edges.push({
        id,
        source: sourceId,
        target: targetId,
        label: selected ? label : undefined,
        animated: Boolean(selected),
      });
    };
    for (const item of visible) {
      if (item.kind === "workflow") {
        for (const step of item.steps || []) addEdge(capabilityRef(item), step.capability, step.id);
      }
      if (!selected) continue;
      const aligned = alignments[capabilityRef(item)];
      for (const tool of aligned?.tools || item.tools || []) {
        addEdge(capabilityRef(item), refOf(tool as string | Capability), "tool");
      }
      for (const skill of aligned?.skills || item.skills || []) {
        addEdge(capabilityRef(item), refOf(skill as string | Capability), "skill");
      }
      for (const agent of aligned?.agents || []) addEdge(capabilityRef(item), refOf(agent as string | Capability), "agent");
      for (const script of aligned?.scripts || []) addEdge(capabilityRef(item), refOf(script as string | Capability), "script");
      for (const library of aligned?.libraries || []) addEdge(capabilityRef(item), refOf(library as string | Capability), "library");
    }
    return { nodes, edges };
  }, [visible, alignments, selected, store.registry]);

  const selectedItem = store.registry.find((item) => capabilityRef(item) === selected) || null;

  async function runQuery() {
    setQueryError("");
    try {
      if (queryMode === "search") {
        setQueryResult(
          await request("/api/harness/v1/registry/search", {
            method: "POST",
            body: JSON.stringify({ scope: scopePayload(store.namespace, store.generation), query }),
          }),
        );
      } else if (queryMode === "dial") {
        setQueryResult(
          await request("/api/harness/v1/registry/dial", {
            method: "POST",
            body: JSON.stringify({
              scope: scopePayload(store.namespace, store.generation),
              ...(queryRef ? { ref: queryRef } : {}),
            }),
          }),
        );
      } else {
        setQueryResult(
          await request("/api/harness/v1/registry", {
            method: "POST",
            body: JSON.stringify({
              scope: scopePayload(store.namespace, store.generation),
              ...(queryKind ? { kind: queryKind } : {}),
            }),
          }),
        );
      }
    } catch (err) {
      setQueryError(err instanceof Error ? err.message : String(err));
    }
  }

  const hits = useMemo(() => {
    const payload = queryResult as { hits?: Capability[]; capabilities?: Capability[]; visible?: Capability[] } | null;
    return payload?.hits || payload?.visible || payload?.capabilities || [];
  }, [queryResult]);

  return (
    <>
      <div className="page-head">
        <p className="kicker">Registry</p>
        <h1>Capability graph</h1>
        <p className="lede">Workflows sit at the top and link to the agents, skills, tools, and libraries they pin. Query the same registry contracts a run uses.</p>
      </div>
      <ScopeDial />
      <div className="toolbar" style={{ marginBottom: 14 }}>
        <select value={kind} onChange={(event) => setKind(event.target.value)}>
          <option value="">All kinds</option>
          {LAYERS.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <select value={scopeFilter} onChange={(event) => setScopeFilter(event.target.value)}>
          <option value="">All scopes</option>
          <option value="platform">Platform</option>
          <option value="namespace">{store.namespace}</option>
        </select>
        <input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Filter the graph" />
      </div>
      <div className="graph-workspace">
        <div className="graph-canvas">
          <ReactFlow
            key={`${nodes.length}-${edges.length}-${kind}-${scopeFilter}-${filter}`}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            fitView
            minZoom={0.35}
            onNodeClick={(_event, node) => setSelected(node.id)}
            proOptions={{ hideAttribution: true }}
          >
            <Background />
            <Controls />
          </ReactFlow>
        </div>
        <aside className="pane">
          {selectedItem ? (
            <>
              <p className="kicker">{selectedItem.kind}</p>
              <h2>{selectedItem.name || selectedItem.id}</h2>
              <p className="muted">
                {capabilityRef(selectedItem)} · {capabilityScope(selectedItem) || "platform"}
              </p>
              <p>{selectedItem.description}</p>
              {selectedItem.kind === "workflow" || selectedItem.kind === "agent" || selectedItem.kind === "codeMode" ? (
                <p>
                  <button
                    className="primary"
                    type="button"
                    onClick={() => {
                      if (selectedItem.id.includes("discovery")) store.setAgent("discovery");
                      else if (selectedItem.id.includes("architecture")) store.setAgent("architecture");
                      else if (selectedItem.id.includes("design")) store.setAgent("design");
                      else store.setAgent("planner");
                      store.setWorkflow(capabilityRef(selectedItem));
                      location.hash = "#/";
                    }}
                  >
                    Run in chat
                  </button>
                </p>
              ) : null}
            </>
          ) : (
            <p className="muted">Select a capability to inspect it.</p>
          )}
          <div className="query-panel">
            <p className="kind">Query the registry</p>
            <div className="tabs">
              {(["search", "dial", "list"] as const).map((mode) => (
                <button key={mode} className="chip" aria-current={queryMode === mode ? "true" : undefined} onClick={() => setQueryMode(mode)}>
                  {mode}
                </button>
              ))}
            </div>
            {queryMode === "search" ? <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search query" /> : null}
            {queryMode === "dial" ? <input value={queryRef} onChange={(event) => setQueryRef(event.target.value)} placeholder="Optional ref" /> : null}
            {queryMode === "list" ? (
              <select value={queryKind} onChange={(event) => setQueryKind(event.target.value)}>
                <option value="">All kinds</option>
                {LAYERS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            ) : null}
            <button className="primary" type="button" onClick={() => void runQuery()}>
              Run query
            </button>
            {queryError ? <p className="bad">{queryError}</p> : null}
            <ul className="hit-list">
              {hits.map((item) => (
                <li key={capabilityRef(item)}>
                  <button type="button" onClick={() => setSelected(capabilityRef(item))}>
                    <span>{item.name || item.id}</span>
                    <small>
                      {item.kind} · {capabilityRef(item)}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
            {queryResult ? <pre>{JSON.stringify(queryResult, null, 2)}</pre> : null}
          </div>
        </aside>
      </div>
    </>
  );
}
