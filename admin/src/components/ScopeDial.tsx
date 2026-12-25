import { capabilityScope } from "../lib/runs";
import { useStore } from "../store";

export function ScopeDial() {
  const store = useStore();
  const visible = store.dial?.visible || store.registry;
  const platformCount = visible.filter((item) => !capabilityScope(item)).length;
  const namespaceCount = visible.filter((item) => capabilityScope(item) === store.namespace).length;
  const collections = [
    ...(store.dial?.collections?.read || []),
    ...(store.dial?.collections?.write || []),
    ...(store.dial?.collections?.foundation || []),
  ];

  return (
    <section className="scope-bar">
      <label>
        Namespace
        <select value={store.namespace} onChange={(event) => store.setNamespace(event.target.value)}>
          {store.trees.map((tree) => (
            <option key={tree.id} value={tree.id}>
              {tree.name} · {tree.id}
            </option>
          ))}
        </select>
      </label>
      <label>
        Generation
        <select
          value={store.generation ?? ""}
          onChange={(event) => store.setGeneration(event.target.value === "" ? null : Number(event.target.value))}
        >
          <option value="">Current</option>
          {store.generation != null ? <option value={store.generation}>{store.generation}</option> : null}
        </select>
      </label>
      <div className="pills">
        <span>{visible.length} registry items</span>
        <span>{platformCount} platform</span>
        <span>
          {namespaceCount} {store.namespace}
        </span>
        {collections.slice(0, 8).map((item) => (
          <span key={item}>{item}</span>
        ))}
      </div>
    </section>
  );
}
