import { useEffect, useState } from "react";
import wordmark from "./assets/red-rover.png";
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
  {
    group: "Workspace",
    links: [
      { id: "chat", href: "#/", label: "Chat", icon: "M4 4h16v12H9l-5 4z" },
      { id: "registry", href: "#/registry", label: "Registry", icon: "M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v6H3z M14 15h7v6h-7z" },
      { id: "knowledge", href: "#/knowledge", label: "Knowledge", icon: "M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zm0 0v14" },
      { id: "ontology", href: "#/ontology", label: "Ontology", icon: "M9 3h6v5H9z M3 16h6v5H3z M15 16h6v5h-6z M12 8v4 M6 16v-4h12v4" },
      { id: "design", href: "#/design", label: "Design", icon: "M5 3h10l4 4v14H5z M14 3v5h5 M8 12h8 M8 16h6" },
    ],
  },
  {
    group: "Operations",
    links: [
      { id: "evals", href: "#/evals", label: "Evaluations", icon: "M5 3h14v18H5z M8 12l3 3 5-6" },
      { id: "observability", href: "#/observability", label: "Observability", icon: "M2 12h5l3-8 4 16 3-8h5" },
      { id: "audit", href: "#/audit", label: "Audit", icon: "M5 3h14v18H5z M8 7h8 M8 12h8 M8 17h5" },
    ],
  },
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
      <aside className="rail">
        <a className="brand" href="#/" aria-label="Red Rover local workbench home">
          <img src={wordmark} alt="Crimson Rover" width="450" height="150" />
          <span>Local workbench</span>
        </a>
        <nav className="nav-links" aria-label="Workbench">
          {NAV.map(({ group, links }) => (
            <div className="nav-group" key={group}>
              <p className="rail-label">{group}</p>
              {links.map((item) => (
                <a key={item.id} href={item.href} aria-current={route === item.id ? "page" : undefined}>
                  <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                    <path d={item.icon} />
                  </svg>
                  {item.label}
                </a>
              ))}
            </div>
          ))}
        </nav>
        {store.authEnabled ? (
          <section className="review-user" aria-label="Auth user">
            <p className="rail-label">Auth user</p>
            <p>{store.authUser || "Set AUTH_USER and AUTH_PASSWORD"}</p>
          </section>
        ) : null}
        <section className="service-health" aria-label="Service health">
          <p className="rail-label">Service health</p>
          {store.status ? (
            <ul>
              {Object.entries(SERVICE_LABELS).map(([name, label]) => {
                const ok = store.status?.services[name]?.ok;
                return (
                  <li key={name}>
                    {label}<span className={ok ? "ok" : "bad"}>{ok ? "Up" : "Down"}</span>
                  </li>
                );
              })}
            </ul>
          ) : <small>{store.error ? "Status unavailable" : "Checking services…"}</small>}
        </section>
      </aside>
      <main className="page">
        {store.error ? <p className="bad">{store.error}</p> : null}
        {!store.ready && !store.error ? <p className="muted">Loading the local platform…</p> : null}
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
