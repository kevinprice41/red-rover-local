import type { AgentId } from "../types";

export const COLLECTION_LABELS: Record<string, string> = {
  clients: "Clients",
  industries: "Industries",
  policies: "Policies",
  organizations: "Organizations",
  groups: "Groups",
  users: "Users",
  roles: "Roles",
  permissions: "Permissions",
  features: "Features",
  objectives: "Objectives",
  journeys: "Journeys",
  interactions: "Interactions",
  preferences: "Preferences",
  outcomes: "Outcomes",
  discovery: "Discovery",
  evidence: "Evidence",
  requirements: "Requirements",
  "product-design": "Design",
  components: "Components",
  domain: "Operations",
  services: "Services",
  architecture: "Architecture",
  specifications: "Specifications",
  interfaces: "Interfaces",
  work: "Work",
  implementations: "Implementations",
  verifications: "Verifications",
  changes: "Changes",
  releases: "Releases",
  observations: "Observations",
  product: "Overview",
  decisions: "Decisions",
  stack: "Capabilities",
  sdlc: "Workflows",
  "design-system": "Design system",
  contracts: "Contracts",
  "registry/agents": "Agents",
  "registry/skills": "Skills",
  "registry/tools": "Tools",
  "registry/workflows": "Workflows",
  "registry/scripts": "Scripts",
  "registry/components": "Components",
};

export const COLLECTION_CLASS: Record<string, string> = {
  clients: "Client",
  industries: "Industry",
  policies: "Policy",
  organizations: "Organization",
  groups: "Group",
  users: "User",
  roles: "Role",
  permissions: "Permission",
  features: "Feature",
  objectives: "Objective",
  journeys: "Journey",
  interactions: "Interaction",
  preferences: "Preference",
  outcomes: "Outcome",
  discovery: "DiscoveryRun",
  evidence: "SourceEvidence",
  requirements: "Requirement",
  "product-design": "DesignFlow",
  components: "Component",
  domain: "DomainOperation",
  services: "Service",
  architecture: "Decision",
  specifications: "Specification",
  interfaces: "Interface",
  work: "BuildTask",
  implementations: "Implementation",
  verifications: "Verification",
  changes: "Change",
  releases: "Release",
  observations: "Observation",
};

export const COLLECTION_PREFIX: Record<string, string> = {
  clients: "CLI",
  industries: "IND",
  policies: "WLD",
  organizations: "ORG",
  groups: "GRP",
  users: "USR",
  roles: "ROL",
  permissions: "PRM",
  features: "FEAT",
  objectives: "OBJ",
  journeys: "JRN",
  interactions: "INT",
  preferences: "PREF",
  outcomes: "OUT",
  discovery: "RUN",
  evidence: "SRC",
  requirements: "REQ",
  "product-design": "FLOW",
  components: "CMP",
  domain: "OP",
  services: "SVC",
  architecture: "ADR",
  specifications: "SPEC",
  interfaces: "IF",
  work: "TASK",
  implementations: "SYM",
  verifications: "TEST",
  changes: "CHG",
  releases: "REL",
  observations: "SIG",
};

export const PRODUCT_COLLECTIONS = Object.keys(COLLECTION_CLASS);

export type StageContract = {
  id: Exclude<AgentId, "planner">;
  name: string;
  workflow: string;
  defaultCollection: string;
  reads: string[];
  writes: string[];
  foundation: string[];
};

export const STAGES: Record<Exclude<AgentId, "planner">, StageContract> = {
  discovery: {
    id: "discovery",
    name: "Product discovery",
    workflow: "factory.discovery@1",
    defaultCollection: "clients",
    reads: ["product", "clients", "industries", "policies", "organizations", "groups", "users", "roles", "permissions", "features", "objectives", "journeys", "interactions", "preferences", "outcomes", "discovery", "evidence", "requirements", "observations", "implementations"],
    writes: ["clients", "industries", "policies", "organizations", "groups", "users", "roles", "permissions", "features", "objectives", "journeys", "interactions", "preferences", "outcomes", "discovery", "evidence", "requirements"],
    foundation: [],
  },
  design: {
    id: "design",
    name: "Design",
    workflow: "factory.design@2",
    defaultCollection: "product-design",
    reads: ["product", "clients", "industries", "policies", "organizations", "groups", "users", "roles", "permissions", "features", "objectives", "journeys", "interactions", "preferences", "outcomes", "requirements", "product-design", "components", "registry/components"],
    writes: ["product-design", "components"],
    foundation: ["design-system"],
  },
  architecture: {
    id: "architecture",
    name: "Architecture",
    workflow: "factory.architecture@1",
    defaultCollection: "architecture",
    reads: [
      "product",
      "clients",
      "industries",
      "policies",
      "organizations",
      "groups",
      "users",
      "roles",
      "permissions",
      "features",
      "objectives",
      "journeys",
      "interactions",
      "preferences",
      "outcomes",
      "requirements",
      "product-design",
      "components",
      "architecture",
      "specifications",
      "interfaces",
      "domain",
      "services",
    ],
    writes: ["architecture", "specifications", "interfaces", "domain", "services"],
    foundation: ["decisions", "stack", "contracts"],
  },
};

export const AGENT_CHIPS: { id: AgentId; label: string; workflow?: string }[] = [
  { id: "discovery", label: "Product discovery", workflow: "factory.discovery@1" },
  { id: "design", label: "Design", workflow: "factory.design@2" },
  { id: "architecture", label: "Architecture", workflow: "factory.architecture@1" },
  { id: "planner", label: "Planner" },
];

export function stageForAgent(agent: AgentId): StageContract | null {
  if (agent === "planner") return null;
  return STAGES[agent];
}

export function collectionsForAgent(agent: AgentId): string[] {
  const stage = stageForAgent(agent);
  if (!stage) return PRODUCT_COLLECTIONS;
  return [...new Set([...stage.writes, ...stage.reads.filter((item) => item !== "product" && !item.startsWith("registry/"))])];
}

export function defaultCollectionForAgent(agent: AgentId): string {
  return stageForAgent(agent)?.defaultCollection || "evidence";
}

export function writeStageFor(agent: AgentId, collection: string): string | undefined {
  const stage = stageForAgent(agent);
  if (stage?.writes.includes(collection)) return stage.id;
  for (const item of Object.values(STAGES)) {
    if (item.writes.includes(collection)) return item.id;
  }
  return undefined;
}

export function labelFor(collection: string) {
  return COLLECTION_LABELS[collection] || collection;
}

export const FOUNDATION_COLLECTIONS = new Set([
  "decisions",
  "stack",
  "sdlc",
  "design-system",
  "contracts",
  "registry/agents",
  "registry/skills",
  "registry/tools",
  "registry/workflows",
  "registry/scripts",
  "registry/components",
]);

export const WORLD_COLLECTIONS = new Set([
  "clients",
  "industries",
  "policies",
  "organizations",
  "groups",
  "users",
  "roles",
  "permissions",
]);

export const WORLD_CLASSES = new Set([
  "Client",
  "Industry",
  "Policy",
  "Actor",
  "Organization",
  "Group",
  "User",
  "Role",
  "Permission",
]);

export const FOUNDATION_CLASSES = new Set([
  "Decision",
  "Capability",
  "Workflow",
  "Component",
  "Agent",
  "Skill",
  "Tool",
  "Script",
  "RegistryWorkflow",
]);

export const PRODUCT_CLASSES = new Set([
  "Product",
  "DiscoveryRun",
  "SourceEvidence",
  "Requirement",
  "DesignFlow",
  "Feature",
  "Objective",
  "Journey",
  "Interaction",
  "Preference",
  "Outcome",
]);

export const RUNTIME_TYPES = new Set([
  "Implementation",
  "Verification",
  "Change",
  "Release",
  "Observation",
  "BuildTask",
]);

export const PRODUCT_VIEW_COLLECTIONS = [
  "product",
  "discovery",
  "evidence",
  "requirements",
  "product-design",
  "features",
  "objectives",
  "journeys",
  "interactions",
  "preferences",
  "outcomes",
];

export const DESIGN_COLLECTIONS = [
  "components",
  "architecture",
  "specifications",
  "interfaces",
  "domain",
  "services",
];

export const RUNTIME_COLLECTIONS = ["work", "implementations", "verifications", "changes", "releases", "observations"];

export type KnowledgeLayer = "foundation" | "world" | "product" | "design" | "runtime";

export function viewForClass(name: string, view?: string, corpus?: string): KnowledgeLayer {
  if (WORLD_CLASSES.has(name)) return "world";
  if (RUNTIME_TYPES.has(name)) return "runtime";
  if (PRODUCT_CLASSES.has(name)) return "product";
  if (FOUNDATION_CLASSES.has(name)) return corpus === "product" ? "design" : "foundation";
  if (view === "world" || view === "product" || view === "runtime" || view === "foundation") return view;
  return "design";
}

export function layerForDocument(options: {
  type?: string;
  collection?: string;
  corpus?: string;
}): KnowledgeLayer {
  const collection = options.collection || "";
  const type = options.type || "";
  if (WORLD_COLLECTIONS.has(collection) || WORLD_CLASSES.has(type)) return "world";
  if (options.corpus === "foundation" || (FOUNDATION_COLLECTIONS.has(collection) && options.corpus !== "product")) return "foundation";
  if (RUNTIME_TYPES.has(type) || RUNTIME_COLLECTIONS.includes(collection)) return "runtime";
  if (PRODUCT_CLASSES.has(type) || PRODUCT_VIEW_COLLECTIONS.includes(collection)) return "product";
  return "design";
}
