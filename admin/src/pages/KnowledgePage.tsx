import { useEffect, useMemo, useState } from "react";
import { Background, Controls, Handle, Position, ReactFlow, type Edge, type Node } from "@xyflow/react";
import { request } from "../api";
import { ScopeDial } from "../components/ScopeDial";
import { renderMarkdown } from "../lib/documents";
import {
  DESIGN_COLLECTIONS,
  RUNTIME_COLLECTIONS,
  STAGES,
  WORLD_COLLECTIONS,
  labelFor,
  layerForDocument,
  type KnowledgeLayer,
} from "../lib/stages";
import { useStore } from "../store";
import type { GraphNode, HubDocument, ProductGraph } from "../types";

type Layer = KnowledgeLayer;

function collectionOf(node: GraphNode) {
  if (node.key?.includes("/products/")) return node.key.split("/")[4] === "registry" ? `registry/${node.key.split("/")[5]}` : node.key.split("/")[4];
  if (node.key?.includes("/foundation/")) {
    const parts = node.key.split("/");
    if (parts.includes("registry")) return `registry/${parts[parts.indexOf("registry") + 1]}`;
    return parts[3] === "platform" ? parts[5] : parts[3];
  }
  return "";
}

function layerOf(node: GraphNode): Layer {
  return layerForDocument({ type: node.type, collection: collectionOf(node), corpus: node.corpus });
}

function KnowledgeNode({ data }: { data: { label: string; localId: string; layer: Layer } }) {
  return (
    <div className={`know-node ${data.layer}`}>
      <Handle type="target" position={Position.Left} />
      <strong>{data.localId}</strong>
      <small>{data.label}</small>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

function BandNode({ data }: { data: { label: string; layer: Layer } }) {
  return <div className={`onto-band ${data.layer}`}>{data.label}</div>;
}

const nodeTypes = { knowledge: KnowledgeNode, band: BandNode };

export function KnowledgePage() {
  const store = useStore();
  const [graph, setGraph] = useState<ProductGraph>({ nodes: [], edges: [] });
  const [layer, setLayer] = useState<Layer | "">("");
  const [stage, setStage] = useState("");
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState(() => decodeURIComponent(location.hash.split("/")[2] || ""));
  const [document, setDocument] = useState<HubDocument | null>(null);
  const [foundation, setFoundation] = useState<{ relation: string; id: string; name: string }[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const fromHash = decodeURIComponent(location.hash.split("/")[2] || "");
    if (fromHash) setSelected(fromHash);
  }, []);

  useEffect(() => {
    if (!store.namespace) return;
    request<ProductGraph>(`/api/hub/v1/products/${encodeURIComponent(store.namespace)}/graph`)
      .then(setGraph)
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [store.namespace, store.generation]);

  const visibleNodes = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    const stageCollections = stage && stage in STAGES ? new Set([...STAGES[stage as keyof typeof STAGES].reads, ...STAGES[stage as keyof typeof STAGES].writes, ...STAGES[stage as keyof typeof STAGES].foundation]) : null;
    return graph.nodes.filter((node) => {
      const nodeLayer = layerOf(node);
      if (layer && nodeLayer !== layer) return false;
      const collection = collectionOf(node);
      if (stageCollections && collection && !stageCollections.has(collection) && node.corpus !== "foundation") return false;
      if (stage && nodeLayer === "runtime") return false;
      if (!needle) return true;
      return `${node.localId} ${node.name} ${node.type}`.toLowerCase().includes(needle);
    });
  }, [graph.nodes, layer, stage, filter]);

  const { nodes, edges } = useMemo(() => {
    const bands: Record<Layer, GraphNode[]> = { foundation: [], world: [], product: [], design: [], runtime: [] };
    for (const node of visibleNodes) bands[layerOf(node)].push(node);
    const placed: Node[] = [];
    (["foundation", "world", "product", "design", "runtime"] as Layer[]).forEach((band, row) => {
      const items = bands[band].slice().sort((a, b) => a.localId.localeCompare(b.localId));
      if (!items.length) return;
      placed.push({
        id: `band-${band}`,
        type: "band",
        position: { x: 30, y: 8 + row * 280 },
        data: { label: band, layer: band },
        draggable: false,
        selectable: false,
      });
      items.forEach((node, column) => {
        placed.push({
          id: node.id,
          type: "knowledge",
          position: { x: 30 + (column % 6) * 190, y: 36 + row * 280 + Math.floor(column / 6) * 90 },
          data: { label: node.name || node.type, localId: node.localId, layer: band },
        });
      });
    });
    const ids = new Set(placed.map((node) => node.id));
    const edges: Edge[] = graph.edges
      .filter((edge) => ids.has(edge.subject) && ids.has(edge.object) && edge.relation !== "partOf")
      .map((edge) => ({
        id: `${edge.subject}-${edge.relation}-${edge.object}`,
        source: edge.subject,
        target: edge.object,
        label: selected && (edge.subject === selected || edge.object === selected) ? edge.relation : undefined,
        animated: Boolean(selected && (edge.subject === selected || edge.object === selected)),
        hidden: Boolean(selected && edge.subject !== selected && edge.object !== selected),
      }));
    return { nodes: placed, edges };
  }, [visibleNodes, graph.edges, selected]);

  useEffect(() => {
    if (!selected || !store.namespace) {
      setDocument(null);
      return;
    }
    const node = graph.nodes.find((item) => item.id === selected);
    const key = node?.key;
    const path = key
      ? `/api/hub/v1/documents?key=${encodeURIComponent(key)}&productId=${encodeURIComponent(store.namespace)}`
      : `/api/hub/v1/products/${encodeURIComponent(store.namespace)}/graph/documents/${encodeURIComponent(selected)}`;
    request<{ document?: HubDocument } | HubDocument>(path)
      .then((payload) => {
        const doc = "document" in payload && payload.document ? payload.document : (payload as HubDocument);
        setDocument(doc);
      })
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [selected, store.namespace, graph.nodes]);

  const links = (graph.edges || []).filter((edge) => edge.subject === selected || edge.object === selected);

  useEffect(() => {
    if (!selected || !store.namespace) {
      setFoundation([]);
      return;
    }
    const predicates = [
      ...new Set(
        links
          .filter((edge) => edge.subject === selected && (edge.object.includes(":foundation:") || edge.targetNamespace?.startsWith("foundation")))
          .map((edge) => edge.relation),
      ),
    ];
    if (!predicates.length) {
      setFoundation([]);
      return;
    }
    let cancelled = false;
    Promise.all(
      predicates.map(async (predicate) => {
        const payload = await request<{ targets?: { edge?: { relation?: string; object?: string }; record?: { id?: string; name?: string } }[] }>(
          `/api/hub/v1/products/${encodeURIComponent(store.namespace)}/graph/foundation/${encodeURIComponent(selected)}?predicate=${encodeURIComponent(predicate)}`,
        );
        return (payload.targets || []).map((target) => ({
          relation: target.edge?.relation || predicate,
          id: target.record?.id || target.edge?.object || "",
          name: target.record?.name || target.record?.id || target.edge?.object || "",
        }));
      }),
    )
      .then((groups) => {
        if (!cancelled) setFoundation(groups.flat().filter((item) => item.id));
      })
      .catch(() => {
        if (!cancelled) setFoundation([]);
      });
    return () => {
      cancelled = true;
    };
  }, [selected, store.namespace, graph.edges]);

  return (
    <>
      <div className="page-head">
        <p className="kicker">Knowledge</p>
        <h1>Foundation, world, product, design, and runtime</h1>
        <p className="lede">Navigate the published graph by view. Foundation is the factory and installed contracts. World is client and industry knowledge. Product is intended behavior. Design is how that behavior is realized. Runtime is what was recorded and observed.</p>
      </div>
      <ScopeDial />
      <div className="toolbar" style={{ marginBottom: 14 }}>
        <div className="tabs">
          {[
            ["", "All layers"],
            ["foundation", "Foundation"],
            ["world", "World"],
            ["product", "Product"],
            ["design", "Design"],
            ["runtime", "Runtime"],
          ].map(([id, label]) => (
            <button key={id} className="chip" aria-current={layer === id ? "true" : undefined} onClick={() => setLayer(id as Layer | "")}>
              {label}
            </button>
          ))}
        </div>
        <div className="tabs">
          {[
            ["", "All stages"],
            ["discovery", "Discovery"],
            ["design", "Design"],
            ["architecture", "Architecture"],
          ].map(([id, label]) => (
            <button key={id} className="chip" aria-current={stage === id ? "true" : undefined} onClick={() => setStage(id)}>
              {label}
            </button>
          ))}
        </div>
        <input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Find a document" />
        <button
          className="ghost"
          type="button"
          onClick={async () => {
            if (!filter.trim()) return;
            const result = await request<{ hits?: { id: string }[] }>(
              `/api/hub/v1/products/${encodeURIComponent(store.namespace)}/search?q=${encodeURIComponent(filter)}`,
            );
            if (result.hits?.[0]?.id) setSelected(result.hits[0].id);
          }}
        >
          Search hub
        </button>
      </div>
      {error ? <p className="bad">{error}</p> : null}
      <div className="knowledge-layout">
        <div className="graph-canvas">
          <ReactFlow
            key={`${nodes.length}-${edges.length}-${layer}-${stage}-${filter}`}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            fitView
            minZoom={0.2}
            onNodeClick={(_event, node) => {
              if (node.type !== "knowledge") return;
              setSelected(node.id);
              location.hash = `#/knowledge/${encodeURIComponent(node.id)}`;
            }}
            proOptions={{ hideAttribution: true }}
          >
            <Background />
            <Controls />
          </ReactFlow>
        </div>
        <aside className="pane">
          {document ? (
            <>
              <p className="kicker">
                {layerForDocument({
                  type: document.address?.className,
                  collection: document.address?.collection,
                  corpus: document.address?.corpus,
                })}{" "}
                · {document.address?.className || document.envelope?.name || "Document"}
              </p>
              <h2>{String(document.envelope?.name || document.id)}</h2>
              <p className="muted">
                {document.address?.localId} · {labelFor(document.address?.collection || "")}
                {document.envelope?.status ? ` · ${String(document.envelope.status)}` : ""}
              </p>
              <div className="related">
                {links.map((edge) => {
                  const other = edge.subject === selected ? edge.object : edge.subject;
                  const otherNode = graph.nodes.find((item) => item.id === other);
                  return (
                    <button key={`${edge.relation}-${other}`} type="button" onClick={() => setSelected(other)}>
                      {edge.relation} · {otherNode?.localId || other.split(":").at(-1)}
                    </button>
                  );
                })}
              </div>
              {foundation.length ? (
                <>
                  <p className="kind">Foundation</p>
                  <div className="related">
                    {foundation.map((item) => (
                      <button key={`${item.relation}-${item.id}`} type="button" onClick={() => setSelected(item.id)}>
                        {item.relation} · {item.name}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}
              <p>
                <button
                  className="primary"
                  type="button"
                  onClick={() => {
                    const node = graph.nodes.find((item) => item.id === selected);
                    if (!node) return;
                    store.attachDocument({
                      key: node.key || "",
                      hubId: node.id,
                      localId: node.localId,
                      name: node.name,
                      collection: collectionOf(node),
                      namespace: store.namespace,
                      generation: store.generation,
                      links: links.map((edge) => ({
                        relation: edge.relation,
                        object: edge.subject === selected ? edge.object : edge.subject,
                      })),
                    });
                    location.hash = "#/";
                  }}
                >
                  Use in chat
                </button>
              </p>
              <article className="prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(document.body || document.raw || "") }} />
            </>
          ) : (
            <p className="muted">Select a node to read the hub document and follow its links.</p>
          )}
          <p className="kind">Platform collections</p>
          <div className="pills">
            {["decisions", "stack", "contracts", "sdlc", "design-system"].map((item) => (
              <span key={item}>{labelFor(item)}</span>
            ))}
          </div>
          <p className="kind">World collections</p>
          <div className="pills">
            {[...WORLD_COLLECTIONS].map((item) => (
              <span key={item}>{labelFor(item)}</span>
            ))}
          </div>
          <p className="kind">Design collections</p>
          <div className="pills">
            {DESIGN_COLLECTIONS.map((item) => (
              <span key={item}>{labelFor(item)}</span>
            ))}
          </div>
          <p className="kind">Runtime collections</p>
          <div className="pills">
            {RUNTIME_COLLECTIONS.map((item) => (
              <span key={item}>{labelFor(item)}</span>
            ))}
          </div>
        </aside>
      </div>
    </>
  );
}
