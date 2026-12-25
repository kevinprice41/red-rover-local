import { useEffect, useMemo, useState } from "react";
import { Background, Controls, Handle, MiniMap, Position, ReactFlow, type Edge, type Node } from "@xyflow/react";
import { request } from "../api";
import { ScopeDial } from "../components/ScopeDial";
import { viewForClass } from "../lib/stages";
import { useStore } from "../store";
import type {
  GenerationOntologyPin,
  OntologyClass,
  OntologyConcept,
  OntologyModel,
  OntologyPredicate,
  OntologyRef,
  OntologyShape,
  ProductGeneration,
  ProductOntology,
} from "../types";

type ViewId = "foundation" | "world" | "product" | "design" | "runtime";
type PinGroup = Record<string, Record<string, number> | undefined>;

const VIEWS: { id: ViewId | ""; label: string }[] = [
  { id: "", label: "All views" },
  { id: "foundation", label: "Foundation" },
  { id: "world", label: "World" },
  { id: "product", label: "Product" },
  { id: "design", label: "Design" },
  { id: "runtime", label: "Runtime" },
];

const VIEW_ORDER: ViewId[] = ["foundation", "world", "product", "design", "runtime"];
const KIND_ORDER = ["concepts", "classes", "predicates", "shapes"] as const;
const NODE_WIDTH = 228;
const COLS = 4;
const GAP_X = 28;
const GAP_Y = 24;
const BAND_GAP = 56;

function viewOf(item: OntologyClass): ViewId {
  return viewForClass(item.name, item.view, item.layer === "product" ? "product" : "foundation");
}

function nodeHeight(item: OntologyClass) {
  const headingBlock = item.headings.length ? 20 + item.headings.length * 15 : 0;
  return 58 + item.envelope.length * 16 + headingBlock + 10;
}

function isOpenEnd(names: string[]) {
  return names.some((name) => name === "Any" || name === "Child");
}

function asList(value: unknown): string[] {
  if (value == null || value === "") return [];
  const items = Array.isArray(value) ? value : [value];
  return items.map((item) => (item && typeof item === "object" && "id" in item ? String((item as OntologyRef).id) : String(item)));
}

function asRef(value: unknown): OntologyRef | undefined {
  if (!value) return undefined;
  if (typeof value === "string") return { id: value };
  if (typeof value === "object" && "id" in value) {
    const ref = value as OntologyRef;
    return { id: String(ref.id), ontologyVersion: ref.ontologyVersion, layer: ref.layer };
  }
  return undefined;
}

function asRefs(value: unknown): OntologyRef[] {
  if (value == null || value === "") return [];
  return (Array.isArray(value) ? value : [value]).map(asRef).filter((item): item is OntologyRef => Boolean(item?.id));
}

function citeLabel(ref: OntologyRef | undefined, fallback: string) {
  if (!ref?.id) return fallback;
  return ref.ontologyVersion ? `${ref.id}@${ref.ontologyVersion}` : ref.id;
}

function citeList(refs: OntologyRef[] | undefined, fallback: string[]) {
  if (refs?.length) return refs.map((ref) => citeLabel(ref, ref.id)).join(" | ");
  return fallback.join(" | ");
}

function pinCount(objects: PinGroup | undefined) {
  if (!objects) return 0;
  return Object.values(objects).reduce((total, group) => total + Object.keys(group || {}).length, 0);
}

function extensionPins(product: ProductOntology | null): PinGroup {
  const extension = product?.extension;
  if (!extension) return {};
  return {
    concepts: Object.fromEntries(Object.entries(extension.concepts || {}).map(([name, spec]) => [name, Number(spec.ontologyVersion || 1)])),
    classes: Object.fromEntries(Object.entries(extension.classes || {}).map(([name, spec]) => [name, Number(spec.ontologyVersion || 1)])),
    predicates: Object.fromEntries(Object.entries(extension.predicates || {}).map(([name, spec]) => [name, Number(spec.ontologyVersion || 1)])),
    shapes: Object.fromEntries(Object.entries(extension.shapes || {}).map(([name, spec]) => [name, Number(spec.ontologyVersion || 1)])),
  };
}

function productPins(product: ProductOntology | null): PinGroup {
  return pinCount(product?.objects) ? product?.objects || {} : extensionPins(product);
}

function pinRows(pins: PinGroup | undefined) {
  const rows: { kind: string; name: string; version: number }[] = [];
  for (const kind of KIND_ORDER) {
    for (const [name, version] of Object.entries(pins?.[kind] || {})) {
      rows.push({ kind, name, version: Number(version) });
    }
  }
  return rows;
}

function yamlDump(value: unknown) {
  return JSON.stringify(value, null, 2);
}

function mergeProduct(foundation: OntologyModel, product: ProductOntology | null): OntologyModel {
  const foundationPins = product?.foundation?.objectPins || foundation.objectPins || {};
  const foundationObjects = foundation.objects || {};
  const classes: OntologyClass[] = foundation.classes.map((item) => {
    const body = foundationObjects.classes?.[item.name] || {};
    const parent = asRef(body.subclassOf) || item.cites?.subclassOf;
    return {
      ...item,
      layer: item.layer || "foundation",
      ontologyVersion: item.ontologyVersion || Number(body.ontologyVersion || foundationPins.classes?.[item.name] || 1),
      cites: item.cites || (parent ? { subclassOf: parent } : undefined),
    };
  });
  const byName = new Map(classes.map((item) => [item.name, item]));
  for (const [name, spec] of Object.entries(product?.extension?.classes || {})) {
    const parentName = asList(spec.subclassOf)[0] || "";
    const parent = byName.get(parentName);
    const cited = asRef((spec.cites as { subclassOf?: unknown } | undefined)?.subclassOf) || {
      id: parentName,
      ontologyVersion: Number(spec.subclassOfVersion || parent?.ontologyVersion || 1),
      layer: parent?.layer || "foundation",
    };
    const item: OntologyClass = {
      name,
      collection: parent?.collection || "",
      view: parent ? viewForClass(parent.name, parent.view, parent.layer === "product" ? "product" : "foundation") : "design",
      envelope: parent?.envelope || [],
      headings: parent?.headings || [],
      tables: parent?.tables || {},
      subclassOf: parentName,
      layer: "product",
      ontologyVersion: Number(spec.ontologyVersion || product?.objects?.classes?.[name] || 1),
      cites: { subclassOf: cited },
    };
    classes.push(item);
    byName.set(name, item);
  }
  const predicates = foundation.predicates.map((item) => {
    const body = foundationObjects.predicates?.[item.name] || {};
    return {
      ...item,
      layer: item.layer || "foundation",
      ontologyVersion: item.ontologyVersion || Number(body.ontologyVersion || foundationPins.predicates?.[item.name] || 1),
      cites: item.cites || {
        domain: asRefs(body.domain),
        range: asRefs(body.range),
      },
    };
  });
  for (const [name, spec] of Object.entries(product?.extension?.predicates || {})) {
    predicates.push({
      name,
      domain: asList(spec.domain),
      range: asList(spec.range),
      transitive: Boolean(spec.transitive),
      layer: "product",
      ontologyVersion: Number(spec.ontologyVersion || product?.objects?.predicates?.[name] || 1),
      cites: spec.cites || {
        domain: asRefs(spec.domain),
        range: asRefs(spec.range),
      },
    });
  }
  const concepts: OntologyConcept[] = Object.entries(product?.extension?.concepts || {}).map(([name, spec]) => ({
    name,
    definition: spec.definition ? String(spec.definition) : "",
    stage: spec.stage ? String(spec.stage) : "",
    layer: "product",
    ontologyVersion: Number(spec.ontologyVersion || product?.objects?.concepts?.[name] || 1),
  }));
  const shapes: OntologyShape[] = foundation.shapes.map((shape) => {
    const body = foundationObjects.shapes?.[shape.id] || {};
    return {
      ...shape,
      layer: shape.layer || "foundation",
      ontologyVersion: shape.ontologyVersion || Number(body.ontologyVersion || foundationPins.shapes?.[shape.id] || 1),
      cites: shape.cites || (asRef(body.targetClass) ? { targetClass: asRef(body.targetClass) } : undefined),
    };
  });
  for (const [name, spec] of Object.entries(product?.extension?.shapes || {})) {
    shapes.push({
      id: name,
      name: spec.name ? String(spec.name) : name,
      targetClass: asList(spec.targetClass)[0] || "",
      path: spec.path ? String(spec.path) : "",
      severity: spec.severity ? String(spec.severity) : "",
      message: spec.message ? String(spec.message) : "",
      hasValue: spec.hasValue ? String(spec.hasValue) : "",
      layer: "product",
      ontologyVersion: Number(spec.ontologyVersion || product?.objects?.shapes?.[name] || 1),
      cites: (spec.cites as OntologyShape["cites"]) || { targetClass: asRef(spec.targetClass) },
    });
  }
  return {
    ...foundation,
    classes,
    predicates,
    concepts,
    shapes,
    productId: product?.productId,
  };
}

function OntologyNode({
  data,
}: {
  data: { item: OntologyClass; predicates: Set<string>; selected: boolean };
}) {
  const item = data.item;
  return (
    <div className={`onto-node ${viewOf(item)}${item.layer === "product" ? " product" : ""}${data.selected ? " is-selected" : ""}`}>
      <Handle type="target" position={Position.Left} />
      <header>
        <strong>{item.name}</strong>
        <small>
          {item.layer === "product" ? "product · " : "foundation · "}
          {item.ontologyVersion ? `v${item.ontologyVersion} · ` : ""}
          {item.collection || "class"}
          {item.subclassOf ? ` · subclass of ${citeLabel(item.cites?.subclassOf, item.subclassOf)}` : ""}
        </small>
      </header>
      <ul>
        {item.envelope.map((field) => (
          <li key={field} className={data.predicates.has(field) ? "link" : undefined}>
            {field}
          </li>
        ))}
      </ul>
      {item.headings.length ? (
        <div className="onto-headings">
          {item.headings.map((heading) => (
            <span key={heading}>#{heading}</span>
          ))}
        </div>
      ) : null}
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

function BandNode({ data }: { data: { label: string; view: ViewId } }) {
  return <div className={`onto-band ${data.view}`}>{data.label}</div>;
}

const nodeTypes = { ontology: OntologyNode, band: BandNode };

function relationEnds(predicate: OntologyPredicate, classNames: Set<string>) {
  if (isOpenEnd(predicate.domain) || isOpenEnd(predicate.range)) return [];
  const pairs: { source: string; target: string }[] = [];
  for (const source of predicate.domain) {
    for (const target of predicate.range) {
      if (!classNames.has(source) || !classNames.has(target)) continue;
      pairs.push({ source, target });
    }
  }
  return pairs;
}

function PinTable({ title, pins }: { title: string; pins: PinGroup | undefined }) {
  const rows = pinRows(pins);
  if (!rows.length) return null;
  return (
    <>
      <p className="kind">{title}</p>
      <div className="table-wrap">
        <table className="data-table onto-pins">
          <thead>
            <tr>
              <th>Kind</th>
              <th>Object</th>
              <th>Version</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.kind}-${row.name}`}>
                <td>{row.kind}</td>
                <td>{row.name}</td>
                <td>{row.version}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function OntologyPage() {
  const store = useStore();
  const [foundation, setFoundation] = useState<OntologyModel | null>(null);
  const [product, setProduct] = useState<ProductOntology | null>(null);
  const [generationPin, setGenerationPin] = useState<GenerationOntologyPin | null>(null);
  const [productReady, setProductReady] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState<ViewId | "">("");
  const [filter, setFilter] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [selected, setSelected] = useState(() => decodeURIComponent(location.hash.split("/")[2] || ""));
  const [sourceFile, setSourceFile] = useState("types.yaml");

  useEffect(() => {
    request<OntologyModel>("/api/ontology")
      .then(setFoundation)
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  useEffect(() => {
    if (!store.ready) return;
    if (!store.namespace) {
      setProduct(null);
      setGenerationPin(null);
      setProductReady(true);
      return;
    }
    setProductReady(false);
    const generationQuery = store.generation != null ? `?generation=${encodeURIComponent(String(store.generation))}` : "";
    Promise.all([
      request<ProductOntology>(`/api/hub/v1/products/${encodeURIComponent(store.namespace)}/ontology`).catch(() => null),
      request<ProductGeneration>(`/api/hub/v1/products/${encodeURIComponent(store.namespace)}/generation${generationQuery}`).catch(() => null),
    ])
      .then(([ontology, generation]) => {
        setProduct(ontology);
        setGenerationPin(generation?.ontology || null);
      })
      .finally(() => setProductReady(true));
  }, [store.namespace, store.generation, store.ready]);

  const model = useMemo(() => (foundation ? mergeProduct(foundation, product) : null), [foundation, product]);
  const currentProductPins = productPins(product);
  const foundationPinCount = pinCount(foundation?.objectPins);
  const productPinCount = pinCount(currentProductPins);

  useEffect(() => {
    const onHash = () => setSelected(decodeURIComponent(location.hash.split("/")[2] || ""));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const predicateNames = useMemo(() => new Set((model?.predicates || []).map((item) => item.name)), [model]);

  useEffect(() => {
    if (!selected || !model || !productReady) return;
    const known = model.classes.some((item) => item.name === selected) || (model.concepts || []).some((item) => item.name === selected);
    if (!known) {
      setSelected("");
      location.hash = "#/ontology";
    }
  }, [model, productReady, selected]);

  const visibleClasses = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return (model?.classes || []).filter((item) => {
      if (view && viewOf(item) !== view) return false;
      if (!needle) return true;
      return `${item.name} ${item.collection} ${item.envelope.join(" ")} ${item.headings.join(" ")}`.toLowerCase().includes(needle);
    });
  }, [model, view, filter]);

  const { nodes, edges } = useMemo(() => {
    const placed: Node[] = [];
    let y = 16;
    for (const band of VIEW_ORDER) {
      const items = visibleClasses.filter((item) => viewOf(item) === band);
      if (!items.length) continue;
      placed.push({
        id: `band-${band}`,
        type: "band",
        position: { x: 16, y },
        data: { label: band, view: band },
        draggable: false,
        selectable: false,
      });
      y += 36;
      const heights: number[] = [];
      items.forEach((item, index) => {
        const column = index % COLS;
        const row = Math.floor(index / COLS);
        if (column === 0) heights[row] = 0;
        heights[row] = Math.max(heights[row] || 0, nodeHeight(item));
      });
      const rowY: number[] = [];
      let cursor = y;
      heights.forEach((height, row) => {
        rowY[row] = cursor;
        cursor += height + GAP_Y;
      });
      items.forEach((item, index) => {
        const column = index % COLS;
        const row = Math.floor(index / COLS);
        placed.push({
          id: item.name,
          type: "ontology",
          position: { x: 16 + column * (NODE_WIDTH + GAP_X), y: rowY[row] },
          data: { item, predicates: predicateNames, selected: selected === item.name },
        });
      });
      y = cursor + BAND_GAP;
    }

    const classNames = new Set(visibleClasses.map((item) => item.name));
    const edges: Edge[] = [];
    for (const predicate of model?.predicates || []) {
      for (const pair of relationEnds(predicate, classNames)) {
        const related = Boolean(selected && (pair.source === selected || pair.target === selected));
        if (!showAll && selected && !related) continue;
        if (!showAll && !selected) continue;
        edges.push({
          id: `${pair.source}-${predicate.name}-${pair.target}`,
          source: pair.source,
          target: pair.target,
          label: related || !selected ? `${predicate.name}${predicate.ontologyVersion ? `@${predicate.ontologyVersion}` : ""}` : undefined,
          animated: related,
          hidden: Boolean(selected && !related && !showAll),
          style: selected && !related ? { opacity: 0.18 } : undefined,
        });
      }
    }
    for (const item of visibleClasses) {
      if (!item.subclassOf || !classNames.has(item.subclassOf)) continue;
      const related = Boolean(selected && (item.name === selected || item.subclassOf === selected));
      if (!showAll && selected && !related) continue;
      edges.push({
        id: `${item.name}-subClassOf-${item.subclassOf}`,
        source: item.name,
        target: item.subclassOf,
        label: item.cites?.subclassOf?.ontologyVersion ? `subClassOf@${item.cites.subclassOf.ontologyVersion}` : "subClassOf",
        animated: related,
        style: { strokeDasharray: "4 4" },
      });
    }
    return { nodes: placed, edges };
  }, [visibleClasses, model, predicateNames, selected, showAll]);

  const selectedClass = model?.classes.find((item) => item.name === selected) || null;
  const selectedConcept = (model?.concepts || []).find((item) => item.name === selected) || null;
  const outgoing = (model?.predicates || []).filter((item) => selectedClass && (item.domain.includes(selectedClass.name) || item.domain.includes("Any")));
  const incoming = (model?.predicates || []).filter(
    (item) =>
      (selectedClass && (item.range.includes(selectedClass.name) || item.range.includes("Any"))) ||
      (selectedConcept && item.range.includes(selectedConcept.name)),
  );
  const shapes = (model?.shapes || []).filter((item) => item.targetClass === selectedClass?.name);
  const openPredicates = (model?.predicates || []).filter((item) => isOpenEnd(item.domain) || isOpenEnd(item.range));
  const selectedBody =
    (selectedClass && (product?.objectBodies?.classes?.[selectedClass.name] || foundation?.objects?.classes?.[selectedClass.name])) ||
    (selectedConcept && product?.objectBodies?.concepts?.[selectedConcept.name]) ||
    null;
  const sourceFiles: Record<string, string> = {
    ...(model?.files || {}),
    ...(product?.objects ? { "product-manifest-pins.json": yamlDump(product.objects) } : {}),
    ...(product?.extension ? { "extension.json": yamlDump(product.extension) } : {}),
    ...(generationPin ? { "generation-pins.json": yamlDump(generationPin) } : {}),
    ...(selectedBody ? { "selected-object.json": yamlDump(selectedBody) } : {}),
  };

  function selectName(name: string) {
    setSelected(name);
    location.hash = `#/ontology/${encodeURIComponent(name)}`;
  }

  return (
    <>
      <div className="page-head">
        <p className="kicker">Ontology</p>
        <h1>{model?.vocabulary?.label || "Factory data model"}</h1>
        <p className="lede">
          Foundation objects for factory release
          {model?.release ? ` ${model.release}` : ""}
          {foundationPinCount ? ` at ${foundationPinCount} pinned versions` : ""}
          {productPinCount ? `, plus ${productPinCount} product ontology objects` : ", plus the selected product objects"}.
          Each object version pins the versions it cites. A generation pins that resolved set. Views are Foundation, World, Product, Design, and Runtime. World classes are Client, Industry, Policy, Organization, Group, User, Role, and Permission. A client ontology may subclass User. Select a class or concept to read its version, citations, and contract. Foundation names stay immutable.
        </p>
      </div>
      {store.ready ? <ScopeDial /> : null}
      <div className="toolbar" style={{ marginBottom: 14 }}>
        <div className="tabs">
          {VIEWS.map((item) => (
            <button key={item.id || "all"} className="chip" aria-current={view === item.id ? "true" : undefined} onClick={() => setView(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        <input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Find a class or field" />
        <button className="chip" aria-current={showAll ? "true" : undefined} onClick={() => setShowAll((current) => !current)}>
          {showAll ? "All relations" : "Selected relations"}
        </button>
        {model?.manifest?.factoryRelease ? <span className="pill">release {String(model.manifest.factoryRelease)}</span> : null}
        {store.namespace ? <span className="pill">{store.namespace}</span> : null}
        {store.generation != null ? <span className="pill">generation {store.generation}</span> : null}
        {foundationPinCount ? <span className="pill">{foundationPinCount} foundation pins</span> : null}
        {productPinCount ? <span className="pill">{productPinCount} product pins</span> : null}
        {(model?.concepts || []).length ? <span className="pill">{(model?.concepts || []).length} product concepts</span> : null}
      </div>
      {error ? <p className="bad">{error}</p> : null}
      {!model && !error ? <p className="muted">Loading the ontology…</p> : null}
      {model ? (
        <div className="knowledge-layout ontology-layout">
          <div className="graph-canvas ontology-canvas">
            <ReactFlow
              key={`${nodes.length}-${edges.length}-${view}-${filter}-${showAll}-${selected}`}
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              fitView={Boolean(view || filter.trim())}
              fitViewOptions={{ padding: 0.16, minZoom: 0.7, maxZoom: 1 }}
              minZoom={0.35}
              defaultViewport={{ x: 8, y: 8, zoom: 0.82 }}
              onNodeClick={(_event, node) => {
                if (node.type !== "ontology") return;
                selectName(node.id);
              }}
              onPaneClick={() => {
                setSelected("");
                location.hash = "#/ontology";
              }}
              proOptions={{ hideAttribution: true }}
            >
              <Background />
              <MiniMap pannable zoomable />
              <Controls />
            </ReactFlow>
          </div>
          <aside className="pane">
            {selectedClass ? (
              <>
                <p className="kicker">{viewOf(selectedClass)}</p>
                <h2>{selectedClass.name}</h2>
                <p className="muted">
                  {selectedClass.layer === "product" ? "product object · " : "foundation · "}
                  {selectedClass.ontologyVersion ? `version ${selectedClass.ontologyVersion} · ` : ""}
                  {selectedClass.collection}
                  {selectedClass.subclassOf ? ` · subclass of ${citeLabel(selectedClass.cites?.subclassOf, selectedClass.subclassOf)}` : ""}
                </p>
                {selectedClass.cites?.subclassOf ? (
                  <>
                    <p className="kind">Citations</p>
                    <p className="muted">subclassOf {citeLabel(selectedClass.cites.subclassOf, selectedClass.subclassOf || "")}</p>
                  </>
                ) : null}
                <p className="kind">Envelope</p>
                <div className="pills">
                  {selectedClass.envelope.map((field) => (
                    <span key={field} className={predicateNames.has(field) ? "link" : undefined}>
                      {field}
                    </span>
                  ))}
                </div>
                {selectedClass.headings.length ? (
                  <>
                    <p className="kind">Headings</p>
                    <div className="pills">
                      {selectedClass.headings.map((heading) => (
                        <span key={heading}>{heading}</span>
                      ))}
                    </div>
                  </>
                ) : null}
                {Object.keys(selectedClass.tables || {}).length ? (
                  <>
                    <p className="kind">Tables</p>
                    {Object.entries(selectedClass.tables).map(([name, columns]) => (
                      <p key={name} className="muted">
                        {name}: {columns.join(", ")}
                      </p>
                    ))}
                  </>
                ) : null}
                <p className="kind">Outgoing</p>
                <div className="related">
                  {outgoing.length ? (
                    outgoing.map((item) => (
                      <button key={`out-${item.name}`} type="button" onClick={() => item.range[0] && item.range[0] !== "Any" && selectName(item.range[0])}>
                        {item.name}
                        {item.ontologyVersion ? `@${item.ontologyVersion}` : ""} → {citeList(item.cites?.range, item.range)}
                        {item.layer === "product" ? " · product" : ""}
                        {item.transitive ? " · transitive" : ""}
                      </button>
                    ))
                  ) : (
                    <span className="muted">None</span>
                  )}
                </div>
                <p className="kind">Incoming</p>
                <div className="related">
                  {incoming.length ? (
                    incoming.map((item) => (
                      <button key={`in-${item.name}`} type="button" onClick={() => item.domain[0] && item.domain[0] !== "Any" && selectName(item.domain[0])}>
                        {citeList(item.cites?.domain, item.domain)} → {item.name}
                        {item.ontologyVersion ? `@${item.ontologyVersion}` : ""}
                        {item.layer === "product" ? " · product" : ""}
                      </button>
                    ))
                  ) : (
                    <span className="muted">None</span>
                  )}
                </div>
                {shapes.length ? (
                  <>
                    <p className="kind">Shapes</p>
                    {shapes.map((shape) => (
                      <p key={shape.id} className="muted">
                        {shape.name}
                        {shape.ontologyVersion ? ` · v${shape.ontologyVersion}` : ""}
                        {shape.cites?.targetClass ? ` · cites ${citeLabel(shape.cites.targetClass, shape.targetClass)}` : ""}
                        {shape.severity ? ` · ${shape.severity}` : ""}
                        {shape.message ? ` · ${shape.message}` : ""}
                      </p>
                    ))}
                  </>
                ) : null}
              </>
            ) : selectedConcept ? (
              <>
                <p className="kicker">concept</p>
                <h2>{selectedConcept.name}</h2>
                <p className="muted">
                  product object
                  {selectedConcept.ontologyVersion ? ` · version ${selectedConcept.ontologyVersion}` : ""}
                  {selectedConcept.stage ? ` · ${selectedConcept.stage}` : ""}
                </p>
                {selectedConcept.definition ? <p className="muted">{selectedConcept.definition}</p> : null}
                <p className="kind">Cited by</p>
                <div className="related">
                  {incoming.length ? (
                    incoming.map((item) => (
                      <button key={`cite-${item.name}`} type="button" onClick={() => item.domain[0] && selectName(item.domain[0])}>
                        {citeList(item.cites?.domain, item.domain)} → {item.name}
                        {item.ontologyVersion ? `@${item.ontologyVersion}` : ""}
                        {" · "}
                        {citeList(item.cites?.range, item.range)}
                      </button>
                    ))
                  ) : (
                    <span className="muted">None</span>
                  )}
                </div>
              </>
            ) : (
              <>
                <p className="muted">Select a class or concept to inspect its version, citations, and the predicates that touch it. Turn on All relations to draw every asserted edge. Dashed cards are product subclasses.</p>
                <PinTable title="Current product pins" pins={currentProductPins} />
                <PinTable title="Generation product pins" pins={generationPin?.productObjects} />
                {generationPin?.foundationObjectPins ? (
                  <p className="muted">
                    Generation {store.generation ?? ""} pins {pinCount(generationPin.foundationObjectPins)} foundation objects
                    {generationPin.factoryRelease ? ` for release ${generationPin.factoryRelease}` : ""}.
                  </p>
                ) : null}
                {(model.concepts || []).length ? (
                  <>
                    <p className="kind">Product concepts</p>
                    <div className="related">
                      {(model.concepts || []).map((item) => (
                        <button key={item.name} type="button" onClick={() => selectName(item.name)}>
                          {item.name}
                          {item.ontologyVersion ? `@${item.ontologyVersion}` : ""}
                          {item.stage ? ` · ${item.stage}` : ""}
                        </button>
                      ))}
                    </div>
                  </>
                ) : null}
                <p className="kind">Open predicates</p>
                <div className="related">
                  {openPredicates.map((item) => (
                    <span key={item.name}>
                      {item.name}
                      {item.ontologyVersion ? `@${item.ontologyVersion}` : ""}: {citeList(item.cites?.domain, item.domain)} → {citeList(item.cites?.range, item.range)}
                    </span>
                  ))}
                </div>
                <p className="kind">Shapes</p>
                {(model.shapes || []).map((shape) => (
                  <p key={shape.id} className="muted">
                    {shape.name}
                    {shape.ontologyVersion ? ` · v${shape.ontologyVersion}` : ""}
                    {shape.targetClass ? ` · ${citeLabel(shape.cites?.targetClass, shape.targetClass)}` : ""}
                    {shape.severity ? ` · ${shape.severity}` : ""}
                  </p>
                ))}
                <p className="kind">Derived</p>
                {(model.derived || []).map((item) => (
                  <p key={item.name} className="muted">
                    {item.name}: {item.meaning}
                  </p>
                ))}
                {(model.vocabulary?.datatypeProperties || []).length ? (
                  <>
                    <p className="kind">Datatype properties</p>
                    <div className="pills">
                      {(model.vocabulary?.datatypeProperties || []).map((item) => (
                        <span key={item}>{item}</span>
                      ))}
                    </div>
                  </>
                ) : null}
                {(model.policies || []).length ? (
                  <>
                    <p className="kind">Policy</p>
                    {model.policies.map((policy) => (
                      <p key={policy.id} className="muted">
                        {policy.id}
                        {policy.uid ? ` · ${policy.uid}` : ""}
                        {policy.constraint ? ` · ${policy.constraint}=${policy.value}` : ""}
                      </p>
                    ))}
                  </>
                ) : null}
              </>
            )}
            <p className="kind">Source</p>
            <div className="tabs" style={{ marginBottom: 8 }}>
              {Object.keys(sourceFiles).map((name) => (
                <button key={name} className="chip" aria-current={sourceFile === name ? "true" : undefined} onClick={() => setSourceFile(name)}>
                  {name}
                </button>
              ))}
            </div>
            <pre>{sourceFiles[sourceFile] || sourceFiles["types.yaml"] || ""}</pre>
          </aside>
        </div>
      ) : null}
    </>
  );
}
