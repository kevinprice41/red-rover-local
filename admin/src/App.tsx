import { useEffect, useState } from "react";
import { AuditPage } from "./pages/AuditPage";
import { ChatPage } from "./pages/ChatPage";
import { DesignPage } from "./pages/DesignPage";
import { EvaluationsPage } from "./pages/EvaluationsPage";
import { KnowledgePage } from "./pages/KnowledgePage";
import { ObservabilityPage } from "./pages/ObservabilityPage";
import { OntologyPage } from "./pages/OntologyPage";
import { RegistryPage } from "./pages/RegistryPage";
import { useStore } from "./store";

function routeName() {
  const hash = location.hash.replace(/^#/, "") || "/";
  const [, name] = hash.split("/");
  return name || "chat";
}

const NAV = [
  { id: "chat", href: "#/", label: "Chat" },
  { id: "registry", href: "#/registry", label: "Registry" },
  { id: "knowledge", href: "#/knowledge", label: "Knowledge" },
  { id: "ontology", href: "#/ontology", label: "Ontology" },
  { id: "evals", href: "#/evals", label: "Evaluations" },
  { id: "observability", href: "#/observability", label: "Observability" },
  { id: "audit", href: "#/audit", label: "Audit" },
];

const SERVICE_LABELS: Record<string, string> = {
  hub: "Hub",
  gateway: "Graph",
  harness: "Harness",
  litellm: "Models",
  grafana: "Grafana",
  clickhouse: "ClickHouse",
};

export function App() {
  const store = useStore();
  const [route, setRoute] = useState(routeName);

  useEffect(() => {
    if (!location.hash) location.hash = "#/";
    const onHash = () => setRoute(routeName());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return (
    <div className="shell">
      <header className="nav">
        <a className="brand" href="#/">
          <b>Red Rover</b>
          <small>Workbench</small>
        </a>
        <nav className="nav-links">
          {NAV.map((item) => (
            <a key={item.id} href={item.href} aria-current={route === item.id || (item.id === "chat" && route === "") ? "page" : undefined}>
              {item.label}
            </a>
          ))}
          <a href="#/design" aria-current={route === "design" ? "page" : undefined} className="nav-quiet">
            Design
          </a>
        </nav>
      </header>
      <div className="status-bar">
        {store.status
          ? Object.entries(SERVICE_LABELS).map(([name, label]) => {
              const service = store.status?.services[name];
              return (
                <span key={name} className={service?.ok ? "ok" : "bad"}>
                  {label} · {service?.ok ? "up" : "down"}
                </span>
              );
            })
          : "Checking services…"}
      </div>
      <main className="page">
        {store.error ? <p className="bad">{store.error}</p> : null}
        {!store.ready ? <p className="muted">Loading the local platform…</p> : null}
        {store.ready && (route === "chat" || route === "") ? <ChatPage /> : null}
        {store.ready && route === "registry" ? <RegistryPage /> : null}
        {store.ready && route === "knowledge" ? <KnowledgePage /> : null}
        {route === "ontology" ? <OntologyPage /> : null}
        {store.ready && route === "evals" ? <EvaluationsPage /> : null}
        {store.ready && route === "observability" ? <ObservabilityPage /> : null}
        {store.ready && route === "audit" ? <AuditPage /> : null}
        {store.ready && route === "design" ? <DesignPage /> : null}
      </main>
    </div>
  );
}
