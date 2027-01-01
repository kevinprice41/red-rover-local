export type AgentId = "planner" | "discovery" | "design" | "architecture";

export type ProductTree = {
  id: string;
  name: string;
  generation: number | null;
  documentCount: number;
  foundationCount: number;
  collections: Record<string, HubListDoc[]>;
  pin: Record<string, unknown>;
};

export type HubListDoc = {
  key: string;
  id: string;
  localId: string;
  type: string;
  name: string;
  status?: string;
  collection?: string;
};

export type Capability = {
  id: string;
  version: string;
  kind: string;
  name?: string;
  description?: string;
  scope?: string;
  productScope?: string;
  stage?: string;
  steps?: { id: string; type?: string; capability: string }[];
  tools?: string[];
  skills?: string[];
  codeMode?: string[];
  libraries?: string[];
  contracts?: string[];
  apis?: { library: string; contract: string }[];
  text?: string;
  importName?: string;
  contract?: string;
};

export type DialResult = {
  scope?: Record<string, unknown>;
  ref?: string | null;
  collections?: { read?: string[]; write?: string[]; foundation?: string[] };
  visible?: Capability[];
  aligned?: AlignResult | null;
  queries?: unknown[];
};

export type AlignResult = {
  workflow?: Capability;
  pinned?: Capability[];
  tools?: (string | Capability)[];
  agents?: (string | Capability)[];
  libraries?: (string | Capability)[];
  contracts?: (string | Capability)[];
  scripts?: (string | Capability)[];
  codeMode?: (string | Capability)[];
  skills?: (string | Capability)[];
};

export type RunRecord = {
  run_id: string;
  status: string;
  goal?: string;
  workflow?: string;
  codeMode?: string;
  namespace?: string;
  generation?: number;
  session_id?: string;
  sessionId?: string;
  error?: string;
  input?: Record<string, unknown>;
  output?: {
    statement?: string;
    result?: unknown;
    selection?: unknown;
    documents?: WrittenDoc[];
    citations?: string[];
    steps?: Record<string, { written?: WrittenDoc[]; skipped?: boolean }>;
  };
  plan?: {
    workflow?: string;
    produced?: boolean;
    recipe?: string;
    revision?: number;
    citations?: string[];
    steps?: { id: string; type?: string; capability?: string }[];
    gates?: { id: string; after?: string; prompt?: string }[];
  };
  waiting?: {
    prompt?: string;
    stepId?: string;
    gate?: string;
    choices?: string[];
    questions?: { id: string; prompt: string }[];
  };
  checkpoints?: { step_id: string; status: string; result?: unknown }[];
  facts?: { source?: string; statement?: string; run_id?: string; runId?: string }[];
  citations?: string[];
  scope?: { namespace?: string; generation?: number };
  product_id?: string;
};

export type WrittenDoc = {
  id?: string;
  localId?: string;
  name?: string;
  collection?: string;
  key?: string;
  accepted?: boolean;
  reason?: string;
};

export type GraphNode = {
  id: string;
  localId: string;
  type: string;
  name: string;
  key?: string;
  corpus?: string;
};

export type GraphEdge = {
  subject: string;
  relation: string;
  object: string;
  resolved?: boolean;
  targetNamespace?: string;
};

export type ProductGraph = {
  source?: string;
  productId?: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
};

export type HubDocument = {
  id: string;
  key?: string;
  body?: string;
  raw?: string;
  address?: { collection?: string; localId?: string; scope?: string; className?: string; corpus?: string };
  envelope?: Record<string, unknown> & { name?: string; status?: string };
  edges?: GraphEdge[];
};

export type AttachedDocument = {
  key: string;
  hubId: string;
  localId: string;
  name: string;
  collection: string;
  namespace: string;
  generation: number | null;
  links: { relation: string; object: string }[];
};

export type ChatMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
  runId?: string;
};

export type Evaluation = {
  id: string;
  version: string;
  name?: string;
  scope?: string;
  target?: { kind?: string; ref?: string };
  pass?: { minPassRate?: number };
  digest?: string;
};

export type EvalDetail = {
  definition?: Evaluation & { cases?: string[]; modelAlias?: string };
  cases?: {
    id: string;
    version: string;
    run?: { workflow?: string; codeMode?: string; goal?: string };
    assertions?: { kind: string; capability?: string; hubId?: string }[];
  }[];
};

export type EvalRun = {
  evalRunId: string;
  evaluation?: string;
  status: string;
  namespace?: string;
  generation?: number;
  scope?: { namespace?: string; generation?: number };
  pins?: Record<string, unknown>;
  metrics?: { passRate?: number; passed?: number; total?: number };
  cases?: {
    case?: string;
    caseId?: string;
    passed?: boolean;
    runId?: string;
    assertions?: { kind: string; passed?: boolean }[];
    output?: unknown;
  }[];
};

export type AuthPayload = {
  enabled: boolean;
  user: string;
};

export type StatusPayload = {
  auth?: AuthPayload;
  services: Record<string, { ok: boolean; error?: string }>;
};

export type OntologyRef = {
  id: string;
  ontologyVersion?: number;
  layer?: string;
};

export type OntologyClass = {
  name: string;
  collection: string;
  view: string;
  envelope: string[];
  headings: string[];
  tables: Record<string, string[]>;
  subclassOf?: string;
  layer?: "foundation" | "product";
  ontologyVersion?: number;
  cites?: { subclassOf?: OntologyRef };
};

export type OntologyPredicate = {
  name: string;
  domain: string[];
  range: string[];
  transitive?: boolean;
  layer?: "foundation" | "product";
  ontologyVersion?: number;
  cites?: { domain?: OntologyRef[]; range?: OntologyRef[] };
};

export type OntologyConcept = {
  name: string;
  definition?: string;
  stage?: string;
  layer?: "product";
  ontologyVersion?: number;
};

export type ProductOntology = {
  productId?: string;
  key?: string;
  factoryRelease?: string;
  objects?: {
    concepts?: Record<string, number>;
    classes?: Record<string, number>;
    predicates?: Record<string, number>;
    shapes?: Record<string, number>;
  };
  objectBodies?: Record<string, Record<string, Record<string, unknown>>>;
  foundation?: { objectPins?: Record<string, Record<string, number>> };
  extension?: {
    concepts?: Record<string, Record<string, unknown>>;
    classes?: Record<string, Record<string, unknown>>;
    predicates?: Record<string, { domain?: string | string[]; range?: string | string[]; transitive?: boolean; ontologyVersion?: number; cites?: { domain?: OntologyRef[]; range?: OntologyRef[] } }>;
    shapes?: Record<string, Record<string, unknown>>;
  };
};

export type GenerationOntologyPin = {
  factoryRelease?: string;
  foundationVersion?: string;
  foundationObjectPins?: Record<string, Record<string, number>>;
  productObjects?: Record<string, Record<string, number>>;
  productKey?: string;
};

export type ProductGeneration = {
  productId?: string;
  generation?: number | null;
  ontology?: GenerationOntologyPin | null;
};

export type OntologyShape = {
  id: string;
  name: string;
  targetClass: string;
  path: string;
  severity: string;
  message: string;
  hasValue: string;
  layer?: "foundation" | "product";
  ontologyVersion?: number;
  cites?: { targetClass?: OntologyRef };
};

export type OntologyPolicy = {
  id: string;
  uid: string;
  action: string;
  constraint: string;
  value: string;
};

export type OntologyModel = {
  source?: string;
  release?: string;
  ontologyVersion?: string;
  manifest?: Record<string, unknown>;
  vocabulary?: {
    label?: string;
    classes?: string[];
    subclasses?: { name: string; parent: string }[];
    objectProperties?: { name: string; transitive?: boolean }[];
    datatypeProperties?: string[];
    annotationProperties?: string[];
  };
  classes: OntologyClass[];
  predicates: OntologyPredicate[];
  derived: { name: string; meaning: string }[];
  shapes: OntologyShape[];
  policies: OntologyPolicy[];
  files?: Record<string, string>;
  productId?: string;
  concepts?: OntologyConcept[];
  objectPins?: Record<string, Record<string, number>>;
  objects?: Record<string, Record<string, Record<string, unknown>>>;
};
