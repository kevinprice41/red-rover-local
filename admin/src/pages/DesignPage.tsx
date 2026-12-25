import { useEffect, useState } from "react";
import { request } from "../api";
import { renderMarkdown } from "../lib/documents";

const GROUPS: Record<string, string> = { hub: "Hub", graph: "Graph", harness: "Harness" };

export function DesignPage() {
  const [catalog, setCatalog] = useState<{ groups?: { id: string; docs: string[] }[] }>({});
  const [group, setGroup] = useState("hub");
  const [docPath, setDocPath] = useState("README.md");
  const [source, setSource] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    request<{ groups?: { id: string; docs: string[] }[] }>("/api/design")
      .then(setCatalog)
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  useEffect(() => {
    fetch(`/api/design/${group}/${docPath}`)
      .then(async (response) => {
        if (!response.ok) throw new Error("design document missing");
        setSource(await response.text());
      })
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [group, docPath]);

  return (
    <>
      <div className="page-head">
        <p className="kicker">Design</p>
        <h1>Platform documents</h1>
        <p className="lede">Reference notes for the hub, graph, and harness. Experimentation stays on Chat, Registry, Knowledge, and Evaluations.</p>
      </div>
      {error ? <p className="bad">{error}</p> : null}
      <div className="design-layout">
        <aside className="pane design-docs">
          {(catalog.groups || []).map((item) => (
            <div key={item.id}>
              <p className="kind">{GROUPS[item.id] || item.id}</p>
              {item.docs
                .filter((doc) => !doc.startsWith("visuals/"))
                .map((doc) => (
                  <button
                    key={`${item.id}/${doc}`}
                    aria-current={item.id === group && doc === docPath ? "true" : undefined}
                    onClick={() => {
                      setGroup(item.id);
                      setDocPath(doc);
                    }}
                  >
                    {doc.replace(/\.md$/, "")}
                  </button>
                ))}
            </div>
          ))}
        </aside>
        <article className="pane prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(source) }} />
      </div>
    </>
  );
}
