import { createServer } from "node:http";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(here, "dist");
const port = Number(process.env.PORT || 4180);

const targets = {
  hub: trim(process.env.HUB_URL || "http://127.0.0.1:4177"),
  gateway: trim(process.env.GATEWAY_URL || "http://127.0.0.1:8081"),
  projector: trim(process.env.PROJECTOR_URL || "http://127.0.0.1:8082"),
  runtime: trim(process.env.RUNTIME_URL || "http://127.0.0.1:8083"),
  harness: trim(process.env.HARNESS_URL || "http://127.0.0.1:8080"),
  litellm: trim(process.env.LITELLM_URL || "http://127.0.0.1:4000"),
  clickhouse: trim(process.env.CLICKHOUSE_URL || "http://127.0.0.1:8123"),
  minio: trim(process.env.MINIO_URL || "http://127.0.0.1:9000"),
  grafana: trim(process.env.GRAFANA_URL || "http://127.0.0.1:3000"),
  prometheus: trim(process.env.PROMETHEUS_URL || "http://127.0.0.1:9090"),
  keycloak: trim(process.env.KEYCLOAK_URL || "http://127.0.0.1:8088"),
  rbac: trim(process.env.RBAC_URL || "http://127.0.0.1:8084"),
};

const authEnabled = String(process.env.AUTH || "").toLowerCase() === "true";
const authUser = process.env.AUTH_USER || "";
const authPassword = process.env.AUTH_PASSWORD || "";
let cachedToken = { user: "", token: "", expiresAt: 0 };

const designRoots = {
  hub: process.env.HUB_DOCS || "/docs/hub",
  graph: process.env.GRAPH_DOCS || "/docs/graph",
  harness: process.env.HARNESS_DOCS || "/docs/harness",
};

const ontologyFiles = ["manifest.yaml", "types.yaml", "relations.yaml", "vocabulary.ttl", "shapes.ttl", "policy.ttl"];

const clickhouseUser = process.env.CLICKHOUSE_USER || "default";
const clickhousePassword = process.env.CLICKHOUSE_PASSWORD || "local-default";

function trim(value) {
  return value.replace(/\/$/, "");
}

const WORLD_CLASSES = new Set(["Client", "Industry", "Policy", "Actor", "Organization", "Group", "User", "Role", "Permission"]);
const PLATFORM_CLASSES = new Set([
  "PlatformDecision",
  "StackContract",
  "Workflow",
  "Primitive",
  "Agent",
  "Skill",
  "Tool",
  "Script",
  "RegistryWorkflow",
]);
const RUNTIME_CLASSES = new Set(["CodeSymbol", "TestEvidence", "Change", "Release", "ProductionSignal", "BuildTask"]);

function classifyView(name, view, corpus) {
  if (WORLD_CLASSES.has(name)) return "world";
  if (RUNTIME_CLASSES.has(name)) return "runtime";
  if (PLATFORM_CLASSES.has(name)) return corpus === "product" ? "design" : "platform";
  if (name === "Product") return "design";
  if (view === "world" && corpus === "product") return "world";
  if (view === "platform" || view === "runtime") return view;
  return view === "design" ? "design" : view || "";
}

async function probe(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(2500) });
    return { ok: response.ok, status: response.status };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

async function reviewToken() {
  if (!authEnabled) return "";
  if (!authUser || !authPassword) return "";
  if (cachedToken.user === authUser && cachedToken.token && cachedToken.expiresAt > Date.now() + 15000) {
    return cachedToken.token;
  }
  const body = new URLSearchParams({
    grant_type: "password",
    client_id: "document-hub",
    username: authUser,
    password: authPassword,
  });
  const response = await fetch(`${targets.keycloak}/realms/red-rover/protocol/openid-connect/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(8000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) {
    throw new Error(payload.error_description || payload.error || `token grant ${response.status}`);
  }
  cachedToken = {
    user: authUser,
    token: String(payload.access_token),
    expiresAt: Date.now() + Number(payload.expires_in || 300) * 1000,
  };
  return cachedToken.token;
}

async function authHeaders(extra = {}) {
  const headers = { ...extra };
  if (!authEnabled) return headers;
  const token = await reviewToken();
  if (token) headers.authorization = `Bearer ${token}`;
  return headers;
}

function authPayload() {
  return {
    enabled: authEnabled,
    user: authEnabled ? authUser : "",
  };
}

async function clickhouse(query) {
  const url = `${targets.clickhouse}/?query=${encodeURIComponent(query)}`;
  const response = await fetch(url, {
    headers: {
      "X-ClickHouse-User": clickhouseUser,
      "X-ClickHouse-Key": clickhousePassword,
    },
    signal: AbortSignal.timeout(8000),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(text || `${response.status} ClickHouse`);
  return text.trim();
}

function safeFilter(value) {
  if (!value) return "";
  if (!/^[A-Za-z0-9._:@+-]+$/.test(value)) throw new Error("invalid filter");
  return value;
}

async function clickhouseRows(query) {
  const payload = JSON.parse(await clickhouse(`${query} FORMAT JSON`));
  return payload.data || [];
}

async function tableReady(database, table) {
  const rows = await clickhouseRows(
    `SELECT name FROM system.tables WHERE database = '${database}' AND name = '${table}'`,
  );
  return rows.length > 0;
}

async function observabilityPayload() {
  const grafana = await probe(`${targets.grafana}/api/health`);
  const prometheus = await probe(`${targets.prometheus}/-/ready`);
  const counts = {};
  const tables = [
    ["audit", "otel_logs"],
    ["telemetry", "otel_logs"],
    ["telemetry", "otel_traces"],
  ];
  for (const [database, table] of tables) {
    const key = `${database}.${table}`;
    try {
      counts[key] = (await tableReady(database, table))
        ? Number(await clickhouse(`SELECT count() FROM ${key}`))
        : null;
    } catch {
      counts[key] = null;
    }
  }
  return { grafana, prometheus, counts };
}

async function auditRows(url) {
  if (!(await tableReady("audit", "otel_logs"))) return { ready: false, rows: [] };
  const runId = safeFilter(url.searchParams.get("runId") || "");
  const evalRunId = safeFilter(url.searchParams.get("evalRunId") || "");
  const action = safeFilter(url.searchParams.get("action") || "");
  const clauses = ["LogAttributes['red-rover.record'] = 'audit'"];
  if (runId) clauses.push(`LogAttributes['red-rover.run_id'] = '${runId}'`);
  if (evalRunId) clauses.push(`LogAttributes['red-rover.eval_run_id'] = '${evalRunId}'`);
  if (action) clauses.push(`LogAttributes['red-rover.action'] = '${action}'`);
  const rows = await clickhouseRows(`
    SELECT
      Timestamp AS timestamp,
      TraceId AS traceId,
      Body AS body,
      LogAttributes['red-rover.action'] AS action,
      LogAttributes['red-rover.decision'] AS decision,
      LogAttributes['red-rover.run_id'] AS runId,
      LogAttributes['red-rover.eval_run_id'] AS evalRunId,
      LogAttributes['red-rover.resource'] AS resource,
      LogAttributes['red-rover.subject'] AS subject
    FROM audit.otel_logs
    WHERE ${clauses.join(" AND ")}
    ORDER BY Timestamp DESC
    LIMIT 200
  `);
  return { ready: true, rows };
}

async function telemetryPayload() {
  const logsReady = await tableReady("telemetry", "otel_logs");
  const tracesReady = await tableReady("telemetry", "otel_traces");
  const logs = logsReady
    ? await clickhouseRows(`
        SELECT Timestamp AS timestamp, TraceId AS traceId, ServiceName AS serviceName, Body AS body, SeverityText AS severity
        FROM telemetry.otel_logs
        ORDER BY Timestamp DESC
        LIMIT 200
      `)
    : [];
  const traces = tracesReady
    ? await clickhouseRows(`
        SELECT Timestamp AS timestamp, TraceId AS traceId, SpanId AS spanId, SpanName AS spanName, ServiceName AS serviceName, Duration AS duration
        FROM telemetry.otel_traces
        ORDER BY Timestamp DESC
        LIMIT 200
      `)
    : [];
  return { logsReady, tracesReady, logs, traces };
}

async function proxy(target, req, res, prefix) {
  const url = new URL(req.url || "/", "http://admin.local");
  const dest = `${target}${url.pathname.slice(prefix.length) || "/"}${url.search}`;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const headers = { ...req.headers };
  delete headers.host;
  delete headers.connection;
  try {
    if (authEnabled) {
      const token = await reviewToken();
      if (token) headers.authorization = `Bearer ${token}`;
    }
    const response = await fetch(dest, {
      method: req.method,
      headers,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
    });
    const payload = Buffer.from(await response.arrayBuffer());
    res.writeHead(response.status, {
      "content-type": response.headers.get("content-type") || "application/json",
    });
    res.end(payload);
  } catch (error) {
    res.writeHead(502, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
  }
}

function json(res, status, body) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

function stripComment(line) {
  let out = "";
  let quote = "";
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quote) {
      out += ch;
      if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      continue;
    }
    if (ch === "#") break;
    out += ch;
  }
  return out.replace(/\s+$/, "");
}

function parseScalar(value) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1);
  }
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (trimmed === "null" || trimmed === "~") return null;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}

function splitFlow(inner) {
  const parts = [];
  let current = "";
  let depth = 0;
  let quote = "";
  for (const ch of inner) {
    if (quote) {
      current += ch;
      if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === "[" || ch === "{") depth += 1;
    if (ch === "]" || ch === "}") depth -= 1;
    if (ch === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function parseValue(value) {
  const trimmed = value.trim();
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    const inner = trimmed.slice(1, -1).trim();
    return inner ? splitFlow(inner).map(parseValue) : [];
  }
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    const inner = trimmed.slice(1, -1).trim();
    const obj = {};
    if (!inner) return obj;
    for (const part of splitFlow(inner)) {
      const split = splitKey(part);
      if (!split) continue;
      obj[split.key] = parseValue(split.value);
    }
    return obj;
  }
  return parseScalar(trimmed);
}

function splitKey(line) {
  const idx = line.indexOf(": ");
  if (idx !== -1) return { key: line.slice(0, idx).trim(), value: line.slice(idx + 2) };
  if (line.endsWith(":")) return { key: line.slice(0, -1).trim(), value: "" };
  const colon = line.indexOf(":");
  if (colon === -1) return null;
  return { key: line.slice(0, colon).trim(), value: line.slice(colon + 1) };
}

function parseYaml(text) {
  const rows = text
    .split(/\r?\n/)
    .map((raw) => {
      const line = stripComment(raw);
      if (!line.trim()) return null;
      return { indent: line.match(/^ */)[0].length, text: line.trim() };
    })
    .filter(Boolean);

  function parseBlock(start, indent) {
    if (start >= rows.length) return [{}, start];
    if (rows[start].text.startsWith("- ")) {
      const list = [];
      let i = start;
      while (i < rows.length && rows[i].indent === indent && rows[i].text.startsWith("- ")) {
        list.push(parseValue(rows[i].text.slice(2)));
        i += 1;
      }
      return [list, i];
    }
    const obj = {};
    let i = start;
    while (i < rows.length && rows[i].indent === indent) {
      const split = splitKey(rows[i].text);
      if (!split) throw new Error(`invalid yaml line: ${rows[i].text}`);
      i += 1;
      if (split.value.trim()) {
        obj[split.key] = parseValue(split.value);
      } else if (i < rows.length && rows[i].indent > indent) {
        const [child, next] = parseBlock(i, rows[i].indent);
        obj[split.key] = child;
        i = next;
      } else {
        obj[split.key] = {};
      }
    }
    return [obj, i];
  }

  if (!rows.length) return {};
  return parseBlock(0, rows[0].indent)[0];
}

function refOf(value) {
  if (!value) return null;
  if (typeof value === "string") return { id: value };
  if (typeof value === "object" && value.id) {
    return {
      id: String(value.id),
      ontologyVersion: value.ontologyVersion == null ? undefined : Number(value.ontologyVersion),
      layer: value.layer ? String(value.layer) : undefined,
    };
  }
  return null;
}

function refsOf(value) {
  if (value == null || value === "") return [];
  return (Array.isArray(value) ? value : [value]).map(refOf).filter(Boolean);
}

function asList(value) {
  if (value == null || value === "") return [];
  return Array.isArray(value) ? value.map(String) : [String(value)];
}

function parseVocabulary(ttl) {
  const label = ttl.match(/rdfs:label\s+"([^"]+)"/)?.[1] || "";
  const classes = [];
  const subclasses = [];
  const objectProperties = [];
  const datatypeProperties = [];
  const annotationProperties = [];
  const classBlocks = ttl.split(/(?=^rr:)/m);
  for (const block of classBlocks) {
    const name = block.match(/^rr:([A-Za-z][A-Za-z0-9]*)\s+a\s+owl:Class/)?.[1];
    if (name) {
      classes.push(name);
      const parent = block.match(/rdfs:subClassOf\s+rr:([A-Za-z][A-Za-z0-9]*)/)?.[1];
      if (parent) subclasses.push({ name, parent });
    }
    const object = block.match(/^rr:([A-Za-z][A-Za-z0-9]*)\s+a\s+owl:ObjectProperty/)?.[1];
    if (object) objectProperties.push({ name: object, transitive: /owl:TransitiveProperty/.test(block) });
    const datatype = block.match(/^rr:([A-Za-z][A-Za-z0-9]*)\s+a\s+owl:DatatypeProperty/)?.[1];
    if (datatype) datatypeProperties.push(datatype);
    const annotation = block.match(/^rr:([A-Za-z][A-Za-z0-9]*)\s+a\s+owl:AnnotationProperty/)?.[1];
    if (annotation) annotationProperties.push(annotation);
  }
  return { label, classes, subclasses, objectProperties, datatypeProperties, annotationProperties };
}

function parseShapes(ttl) {
  const shapes = [];
  const blocks = ttl.split(/(?=^rr:)/m);
  for (const block of blocks) {
    const id = block.match(/^rr:([A-Za-z][A-Za-z0-9]*)\s+a\s+sh:NodeShape/)?.[1];
    if (!id) continue;
    shapes.push({
      id,
      name: block.match(/sh:name\s+"([^"]+)"/)?.[1] || id,
      targetClass: block.match(/sh:targetClass\s+rr:([A-Za-z][A-Za-z0-9]*)/)?.[1] || "",
      path: block.match(/sh:path\s+rr:([A-Za-z][A-Za-z0-9]*)/)?.[1] || "",
      severity: block.match(/sh:severity\s+sh:([A-Za-z]+)/)?.[1] || "",
      message: block.match(/sh:message\s+"([^"]+)"/)?.[1] || "",
      hasValue: block.match(/sh:hasValue\s+"([^"]+)"/)?.[1] || "",
    });
  }
  return shapes;
}

function parsePolicies(ttl) {
  const policies = [];
  const blocks = ttl.split(/(?=^rr:)/m);
  for (const block of blocks) {
    const id = block.match(/^rr:([A-Za-z][A-Za-z0-9]*)\s+a\s+odrl:Policy/)?.[1];
    if (!id) continue;
    policies.push({
      id,
      uid: block.match(/odrl:uid\s+rr:([A-Za-z0-9._-]+)/)?.[1] || "",
      action: block.match(/odrl:action\s+odrl:([A-Za-z]+)/)?.[1] || "",
      constraint: block.match(/odrl:leftOperand\s+rr:([A-Za-z][A-Za-z0-9]*)/)?.[1] || "",
      value: block.match(/odrl:rightOperand\s+"([^"]+)"/)?.[1] || "",
    });
  }
  return policies;
}

async function ontologyPayload() {
  const response = await fetch(`${targets.hub}/v1/ontology`, {
    headers: await authHeaders(),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`hub ontology ${response.status}`);
  const payload = await response.json();
  const files = payload.files || {};
  for (const name of ontologyFiles) {
    if (!files[name]) throw new Error(`hub ontology missing ${name}`);
  }
  const types = parseYaml(files["types.yaml"]);
  const relations = parseYaml(files["relations.yaml"]);
  const manifest = parseYaml(files["manifest.yaml"]);
  const vocabulary = parseVocabulary(files["vocabulary.ttl"]);
  const objects = payload.objects || {};
  const objectPins = payload.objectPins || {};
  const classes = Object.entries(types.classes || {}).map(([name, spec]) => {
    const body = objects.classes?.[name] || {};
    return {
      name,
      collection: spec.collection || "",
      view: classifyView(name, spec.view, "foundation") || spec.view || "",
      envelope: asList(spec.envelope || spec.envelopeKeys),
      headings: asList(spec.headings || spec.requiredHeadings),
      tables: spec.tables && typeof spec.tables === "object" ? spec.tables : {},
      layer: "foundation",
      ontologyVersion: Number(body.ontologyVersion || objectPins.classes?.[name] || 1),
    };
  });
  for (const extra of vocabulary.subclasses) {
    if (classes.some((item) => item.name === extra.name)) continue;
    const parent = classes.find((item) => item.name === extra.parent);
    const body = objects.classes?.[extra.name] || {};
    const cited = refOf(body.subclassOf) || { id: extra.parent, ontologyVersion: objectPins.classes?.[extra.parent] || 1, layer: "foundation" };
    classes.push({
      name: extra.name,
      collection: parent?.collection || "",
      view: classifyView(extra.name, parent?.view, "foundation") || parent?.view || "design",
      envelope: parent?.envelope || [],
      headings: parent?.headings || [],
      tables: parent?.tables || {},
      subclassOf: extra.parent,
      layer: "foundation",
      ontologyVersion: Number(body.ontologyVersion || objectPins.classes?.[extra.name] || 1),
      cites: { subclassOf: cited },
    });
  }
  const predicates = Object.entries(relations.predicates || {}).map(([name, spec]) => {
    const body = objects.predicates?.[name] || {};
    return {
      name,
      domain: asList(spec.domain),
      range: asList(spec.range),
      transitive: Boolean(spec.transitive),
      layer: "foundation",
      ontologyVersion: Number(body.ontologyVersion || objectPins.predicates?.[name] || 1),
      cites: {
        domain: refsOf(body.domain).length ? refsOf(body.domain) : asList(spec.domain).map((id) => ({ id, ontologyVersion: id === "Any" || id === "Child" ? undefined : objectPins.classes?.[id] || 1, layer: id === "Any" || id === "Child" ? undefined : "foundation" })),
        range: refsOf(body.range).length ? refsOf(body.range) : asList(spec.range).map((id) => ({ id, ontologyVersion: id === "Any" || id === "Child" ? undefined : objectPins.classes?.[id] || 1, layer: id === "Any" || id === "Child" ? undefined : "foundation" })),
      },
    };
  });
  const derived = Object.entries(relations.derived || {}).map(([name, meaning]) => ({
    name,
    meaning: String(meaning),
  }));
  const shapes = parseShapes(files["shapes.ttl"]).map((shape) => {
    const body = objects.shapes?.[shape.id] || {};
    const target = refOf(body.targetClass) || {
      id: shape.targetClass,
      ontologyVersion: objectPins.classes?.[shape.targetClass] || 1,
      layer: "foundation",
    };
    return {
      ...shape,
      layer: "foundation",
      ontologyVersion: Number(body.ontologyVersion || objectPins.shapes?.[shape.id] || 1),
      cites: { targetClass: target },
    };
  });
  return {
    source: payload.source || "hub",
    release: payload.release,
    ontologyVersion: payload.ontologyVersion,
    objectPins,
    objects,
    manifest,
    vocabulary,
    classes,
    predicates,
    derived,
    shapes,
    policies: parsePolicies(files["policy.ttl"]),
    files,
  };
}

async function listDocs(root, prefix = "") {
  const entries = await readdir(path.join(root, prefix), { withFileTypes: true });
  const docs = [];
  for (const entry of entries) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) docs.push(...(await listDocs(root, rel)));
    else if (entry.name.endsWith(".md")) docs.push(rel);
  }
  return docs.sort();
}

function designFile(group, rel) {
  const root = designRoots[group];
  if (!root || !rel || rel.includes("..")) return null;
  const file = path.join(root, rel);
  if (!file.startsWith(root)) return null;
  return file;
}

async function statusPayload() {
  const [hub, gateway, projector, runtime, harness, litellm, minio, grafana, prometheus, keycloak, rbac] = await Promise.all([
    probe(`${targets.hub}/healthz`),
    probe(`${targets.gateway}/healthz`),
    probe(`${targets.projector}/healthz`),
    probe(`${targets.runtime}/healthz`),
    probe(`${targets.harness}/healthz`),
    probe(`${targets.litellm}/health/liveliness`),
    probe(`${targets.minio}/minio/health/live`),
    probe(`${targets.grafana}/api/health`),
    probe(`${targets.prometheus}/-/ready`),
    authEnabled ? probe(`${targets.keycloak}/realms/red-rover/protocol/openid-connect/certs`) : Promise.resolve({ ok: false }),
    authEnabled ? probe(`${targets.rbac}/readyz`) : Promise.resolve({ ok: false }),
  ]);
  let clickhouseStatus = { ok: false };
  let databases = [];
  let counts = {};
  try {
    await clickhouse("SELECT 1");
    clickhouseStatus = { ok: true };
    databases = (await clickhouse("SHOW DATABASES")).split("\n").filter(Boolean);
    for (const table of ["loom.records", "loom.edges", "knowledge.findings", "agents.runs", "audit.otel_logs", "telemetry.otel_logs", "telemetry.otel_traces"]) {
      try {
        counts[table] = Number(await clickhouse(`SELECT count() FROM ${table}`));
      } catch {
        counts[table] = null;
      }
    }
  } catch (error) {
    clickhouseStatus = { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  return {
    environmentId: "local",
    auth: authPayload(),
    services: { hub, gateway, projector, runtime, harness, litellm, clickhouse: clickhouseStatus, minio, grafana, prometheus, keycloak, rbac },
    stores: {
      foundationBucket: process.env.FOUNDATION_BUCKET || "red-rover-local-foundation",
      productBucket: process.env.PRODUCT_BUCKET || "red-rover-local-products",
      databases,
      counts,
    },
    links: {
      hub: "http://127.0.0.1:4177",
      harness: "http://127.0.0.1:8080",
      minio: "http://127.0.0.1:9001",
      clickhouse: "http://127.0.0.1:8123",
      grafana: "http://127.0.0.1:3000",
      prometheus: "http://127.0.0.1:9090",
    },
  };
}

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://admin.local");
  if (url.pathname === "/healthz") return json(res, 200, { status: "ok", process: "admin" });
  if (url.pathname === "/api/auth" && req.method === "GET") {
    return json(res, 200, authPayload());
  }
  if (url.pathname === "/api/auth" && req.method === "GET") {
    return json(res, 200, authPayload());
  }
  if (url.pathname === "/api/status") {
    try {
      return json(res, 200, await statusPayload());
    } catch (error) {
      return json(res, 500, { error: error instanceof Error ? error.message : String(error) });
    }
  }
  if (url.pathname.startsWith("/api/hub")) return proxy(targets.hub, req, res, "/api/hub");
  if (url.pathname.startsWith("/api/gateway")) return proxy(targets.gateway, req, res, "/api/gateway");
  if (url.pathname.startsWith("/api/harness")) return proxy(targets.harness, req, res, "/api/harness");
  if (url.pathname.startsWith("/api/projector")) return proxy(targets.projector, req, res, "/api/projector");
  if (url.pathname.startsWith("/api/rbac")) return proxy(targets.rbac, req, res, "/api/rbac");
  if (url.pathname === "/api/observability") {
    try {
      return json(res, 200, await observabilityPayload());
    } catch (error) {
      return json(res, 500, { error: error instanceof Error ? error.message : String(error) });
    }
  }
  if (url.pathname === "/api/observability/audit") {
    try {
      return json(res, 200, await auditRows(url));
    } catch (error) {
      return json(res, 500, { error: error instanceof Error ? error.message : String(error) });
    }
  }
  if (url.pathname === "/api/observability/telemetry") {
    try {
      return json(res, 200, await telemetryPayload());
    } catch (error) {
      return json(res, 500, { error: error instanceof Error ? error.message : String(error) });
    }
  }
  if (url.pathname === "/api/ontology") {
    try {
      return json(res, 200, await ontologyPayload());
    } catch (error) {
      return json(res, 500, { error: error instanceof Error ? error.message : String(error) });
    }
  }
  if (url.pathname === "/api/design") {
    try {
      const groups = [];
      for (const [id, root] of Object.entries(designRoots)) {
        groups.push({ id, docs: await listDocs(root) });
      }
      return json(res, 200, { groups });
    } catch (error) {
      return json(res, 500, { error: error instanceof Error ? error.message : String(error) });
    }
  }
  if (url.pathname.startsWith("/api/design/")) {
    const parts = url.pathname.slice("/api/design/".length).split("/");
    const group = parts.shift();
    const rel = decodeURIComponent(parts.join("/"));
    const file = designFile(group, rel);
    if (!file) return json(res, 400, { error: "invalid design path" });
    try {
      const body = await readFile(file);
      const type = rel.endsWith(".svg")
        ? "image/svg+xml"
        : rel.endsWith(".md")
          ? "text/markdown; charset=utf-8"
          : "application/octet-stream";
      res.writeHead(200, { "content-type": type });
      return res.end(body);
    } catch {
      return json(res, 404, { error: "design document missing" });
    }
  }

  const relative = url.pathname === "/" ? "/index.html" : url.pathname;
  const file = path.join(dist, relative);
  if (!file.startsWith(dist)) {
    res.writeHead(403);
    return res.end("forbidden");
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch {
    const html = await readFile(path.join(dist, "index.html"));
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(html);
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`local admin listening on ${port}`);
});
