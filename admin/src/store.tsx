import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { request, scopePayload } from "./api";
import { defaultCollectionForAgent } from "./lib/stages";
import type {
  AgentId,
  AttachedDocument,
  Capability,
  ChatMessage,
  DialResult,
  ProductTree,
  RunRecord,
  StatusPayload,
} from "./types";

type Store = {
  ready: boolean;
  error: string;
  status: StatusPayload | null;
  trees: ProductTree[];
  namespace: string;
  generation: number | null;
  agent: AgentId;
  workflow: string;
  collection: string;
  dial: DialResult | null;
  registry: Capability[];
  attached: AttachedDocument[];
  sessionId: string;
  setSessionId: (sessionId: string) => void;
  messages: ChatMessage[];
  currentRun: RunRecord | null;
  runEvents: { type?: string; stepId?: string; capability?: string; text?: string }[];
  setNamespace: (namespace: string) => void;
  setGeneration: (generation: number | null) => void;
  setAgent: (agent: AgentId) => void;
  setWorkflow: (workflow: string) => void;
  setCollection: (collection: string) => void;
  attachDocument: (doc: AttachedDocument) => void;
  detachDocument: (hubId: string) => void;
  setMessages: (messages: ChatMessage[] | ((current: ChatMessage[]) => ChatMessage[])) => void;
  setCurrentRun: (run: RunRecord | null) => void;
  setRunEvents: (events: { type?: string; stepId?: string; capability?: string; text?: string }[]) => void;
  resetConversation: () => void;
  refreshScope: () => Promise<void>;
  refreshTrees: () => Promise<void>;
  authEnabled: boolean;
  authUser: string;
};

const StoreContext = createContext<Store | null>(null);

async function loadTrees(): Promise<ProductTree[]> {
  const products = await request<{ products?: { id: string; pin?: Record<string, unknown>; pointer?: { generation?: number } }[] }>(
    "/api/hub/v1/products",
  );
  const trees: ProductTree[] = [];
  for (const product of products.products || []) {
    const library = await request<{
      pin?: Record<string, unknown>;
      pointer?: { generation?: number };
      collections?: Record<string, ProductTree["collections"][string]>;
      foundation?: unknown[];
    }>(`/api/hub/v1/products/${product.id}`);
    const collections = library.collections || {};
    trees.push({
      id: product.id,
      name: String(library.pin?.name || product.pin?.name || product.id),
      collections,
      pin: library.pin || product.pin || {},
      generation: library.pointer?.generation ?? product.pointer?.generation ?? null,
      documentCount: Object.values(collections).reduce((sum, docs) => sum + docs.length, 0),
      foundationCount: (library.foundation || []).length,
    });
  }
  return trees;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [trees, setTrees] = useState<ProductTree[]>([]);
  const [namespace, setNamespaceState] = useState("");
  const [generation, setGeneration] = useState<number | null>(null);
  const [agent, setAgentState] = useState<AgentId>("discovery");
  const [workflow, setWorkflow] = useState("factory.discovery@1");
  const [collection, setCollection] = useState("clients");
  const [dial, setDial] = useState<DialResult | null>(null);
  const [registry, setRegistry] = useState<Capability[]>([]);
  const [attached, setAttached] = useState<AttachedDocument[]>([]);
  const [sessionId, setSessionId] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [currentRun, setCurrentRun] = useState<RunRecord | null>(null);
  const [runEvents, setRunEvents] = useState<{ type?: string; stepId?: string; capability?: string; text?: string }[]>([]);
  const [authUser, setAuthUser] = useState("");
  const authEnabled = Boolean(status?.auth?.enabled);

  const refreshTrees = useCallback(async () => {
    const next = await loadTrees();
    setTrees(next);
    setNamespaceState((current) => current || next[0]?.id || "");
    setGeneration((current) => current ?? next[0]?.generation ?? null);
  }, []);

  const refreshScope = useCallback(async () => {
    if (!namespace) return;
    const [registryPayload, dialPayload] = await Promise.all([
      request<{ capabilities?: Capability[] }>("/api/harness/v1/registry", {
        method: "POST",
        body: JSON.stringify({ scope: { namespace } }),
      }),
      request<DialResult>("/api/harness/v1/registry/dial", {
        method: "POST",
        body: JSON.stringify({ scope: scopePayload(namespace, generation) }),
      }),
    ]);
    setRegistry(registryPayload.capabilities || []);
    setDial(dialPayload);
  }, [namespace, generation]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [statusPayload] = await Promise.all([request<StatusPayload>("/api/status"), refreshTrees()]);
        if (!cancelled) {
          setStatus(statusPayload);
          setAuthUser(statusPayload.auth?.user || "");
          setReady(true);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      }
    })();
    const timer = window.setInterval(() => {
      request<StatusPayload>("/api/status")
        .then(setStatus)
        .catch(() => undefined);
    }, 8000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [refreshTrees]);

  useEffect(() => {
    if (!namespace) return;
    refreshScope().catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [namespace, generation, refreshScope]);

  const setNamespace = (next: string) => {
    const tree = trees.find((item) => item.id === next);
    setNamespaceState(next);
    setGeneration(tree?.generation ?? null);
    setAttached([]);
    setMessages([]);
    setCurrentRun(null);
    setSessionId("");
  };

  const setAgent = (next: AgentId) => {
    setAgentState(next);
    setCollection(defaultCollectionForAgent(next));
    if (next === "planner") setWorkflow("");
    else if (next === "discovery") setWorkflow("factory.discovery@1");
    else if (next === "design") setWorkflow("factory.design@2");
    else setWorkflow("factory.architecture@1");
  };

  const value = useMemo<Store>(
    () => ({
      ready,
      error,
      status,
      trees,
      namespace,
      generation,
      agent,
      workflow,
      collection,
      dial,
      registry,
      attached,
      sessionId,
      setSessionId,
      messages,
      currentRun,
      runEvents,
      setNamespace,
      setGeneration,
      setAgent,
      setWorkflow,
      setCollection,
      attachDocument: (doc) => setAttached((current) => [...current.filter((item) => item.hubId !== doc.hubId), doc]),
      detachDocument: (hubId) => setAttached((current) => current.filter((item) => item.hubId !== hubId)),
      setMessages,
      setCurrentRun,
      setRunEvents,
      resetConversation: () => {
        setMessages([]);
        setCurrentRun(null);
        setRunEvents([]);
        setSessionId("");
      },
      refreshScope,
      refreshTrees,
      authEnabled,
      authUser,
    }),
    [
      ready,
      error,
      status,
      trees,
      namespace,
      generation,
      agent,
      workflow,
      collection,
      dial,
      registry,
      attached,
      sessionId,
      messages,
      currentRun,
      runEvents,
      refreshScope,
      refreshTrees,
      authEnabled,
      authUser,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error("store missing");
  return store;
}
