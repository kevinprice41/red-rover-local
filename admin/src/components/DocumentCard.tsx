import { labelFor } from "../lib/stages";
import type { AttachedDocument, WrittenDoc } from "../types";

export function DocumentCard({
  doc,
  onOpen,
  onRemove,
}: {
  doc: AttachedDocument | WrittenDoc;
  onOpen?: () => void;
  onRemove?: () => void;
}) {
  const attached = "hubId" in doc;
  const title = doc.name || doc.localId || ("id" in doc ? doc.id : "") || "Document";
  const collection = "collection" in doc ? doc.collection : "";
  const key = doc.key || "";
  const hubId = attached ? doc.hubId : "id" in doc ? doc.id : "";
  const links = attached ? doc.links : [];
  return (
    <article className="doc-card">
      <strong>{title}</strong>
      <small>
        {hubId || "hub id pending"}
        {collection ? ` · ${labelFor(collection)}` : ""}
        {"accepted" in doc && doc.accepted === false ? " · not stored" : ""}
      </small>
      {key ? <small>{key}</small> : null}
      {attached ? (
        <small>
          {doc.namespace}
          {doc.generation != null ? ` · generation ${doc.generation}` : ""}
        </small>
      ) : null}
      {links.length ? (
        <div className="pills">
          {links.slice(0, 6).map((link) => (
            <span key={`${link.relation}-${link.object}`}>
              {link.relation} · {link.object.split(":").at(-1)}
            </span>
          ))}
        </div>
      ) : (
        <small>No projected links yet.</small>
      )}
      <div className="chip-row" style={{ marginTop: 8 }}>
        {onOpen ? (
          <button className="ghost" type="button" onClick={onOpen}>
            Open
          </button>
        ) : null}
        {onRemove ? (
          <button className="ghost" type="button" onClick={onRemove}>
            Remove
          </button>
        ) : null}
      </div>
    </article>
  );
}
