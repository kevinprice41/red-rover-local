import { COLLECTION_CLASS, COLLECTION_PREFIX } from "./stages";
import type { HubListDoc } from "../types";

const FRONTMATTER = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/;

export function nextLocalId(collection: string, docs: HubListDoc[]): string {
  const prefix = COLLECTION_PREFIX[collection] || "DOC";
  let max = 0;
  for (const doc of docs) {
    const match = String(doc.localId || "").match(new RegExp(`^${prefix}-(\\d+)$`));
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `${prefix}-${String(max + 1).padStart(2, "0")}`;
}

export function lakeKey(namespace: string, collection: string, localId: string) {
  return `documentation/products/${namespace}/${collection}/${localId}.md`;
}

export function hubIdFor(namespace: string, localId: string) {
  return `doc:product:${namespace}:${localId}`;
}

function titleFrom(filename: string, body: string) {
  const heading = body.match(/^#\s+(.+)$/m);
  if (heading) return heading[1].trim();
  return filename.replace(/\.(md|txt)$/i, "").replace(/[-_]+/g, " ");
}

function excerpt(text: string) {
  return text.trim().slice(0, 1200) || "Attached source material.";
}

function requiredBody(collection: string, name: string, source: string): string {
  const text = excerpt(source);
  switch (collection) {
    case "clients":
      return `# ${name}

## identity

${text}

## context

Attached in the local admin console as client knowledge for this product.
`;
    case "industries":
      return `# ${name}

## domain

${text}

## practices

Recorded from attached industry material in the current scope.
`;
    case "policies":
      return `# ${name}

## rule

${text}

## rationale

This policy comes from the client or the industry and applies to the product.
`;
    case "organizations":
    case "users":
      return `# ${name}

## identity

${text}

## context

Recorded from attached world knowledge in the current scope.
`;
    case "groups":
      return `# ${name}

## identity

${text}

## purpose

Recorded from attached world knowledge in the current scope.
`;
    case "roles":
      return `# ${name}

## responsibility

${text}
`;
    case "permissions":
      return `# ${name}

## grant

${text}
`;
    case "features":
      return `# ${name}

## behavior

${text}
`;
    case "objectives":
      return `# ${name}

## outcome

${text}
`;
    case "journeys":
      return `# ${name}

## path

${text}
`;
    case "interactions":
      return `# ${name}

## experience

${text}
`;
    case "preferences":
      return `# ${name}

## choice

${text}
`;
    case "outcomes":
      return `# ${name}

## result

${text}
`;
    case "evidence":
      return `# ${name}

## origin

Attached in the local admin console for the current namespace and generation.

## excerpt

${text}
`;
    case "discovery":
      return `# ${name}

## question

${text}

## findings

| id | statement | evidence |
| --- | --- | --- |
| F-1 | ${name} | attached source |
`;
    case "requirements":
      return `# ${name}

## behavior

${text}

## acceptance

| id | given | when | then |
| --- | --- | --- | --- |
| AC-1 | The attached source is in scope | A reader opens this requirement | The recorded behavior is available |
`;
    case "product-design":
      return `# ${name}

## behavior

${text}

## states

| state | actor | screen | action |
| --- | --- | --- | --- |
| draft | owner | design | Review the attached flow |
`;
    case "components":
      return `# ${name}

## states

| state | eligibility | renders |
| --- | --- | --- |
| draft | owner | Attached component notes |
`;
    case "architecture":
      return `# ${name}

## decision

${text}

## rationale

Recorded from an attached architecture note in the current scope.

## consequences

Later specifications should follow this decision.
`;
    case "specifications":
      return `# ${name}

## outcomes

| state | result | effect |
| --- | --- | --- |
| recorded | The attached specification is stored | Design and runtime can cite it |
`;
    case "domain":
      return `# ${name}

## entity

Record

## operation

${name}

## effect

${text}
`;
    case "services":
      return `# ${name}

## archetype

domain-api

## repository

attached
`;
    default:
      return `# ${name}

## notes

${text}
`;
  }
}

export function wrapHubDocument(options: {
  collection: string;
  localId: string;
  filename: string;
  source: string;
}): { raw: string; name: string } {
  const className = COLLECTION_CLASS[options.collection] || "SourceEvidence";
  const existing = FRONTMATTER.exec(options.source);
  const body = existing ? existing[2] : options.source;
  const name = titleFrom(options.filename, body);
  if (existing) {
    const envelope = existing[1]
      .replace(/^id:.*$/m, `id: ${options.localId}`)
      .replace(/^type:.*$/m, `type: ${className}`);
    const withId = /^id:/m.test(envelope) ? envelope : `id: ${options.localId}\n${envelope}`;
    const withType = /^type:/m.test(withId) ? withId : `${withId}\ntype: ${className}`;
    return {
      name,
      raw: `---\n${withType.trim()}\n---\n\n${body.trim()}\n`,
    };
  }
  const kind = options.collection === "evidence" ? "kind: note\n" : "";
  return {
    name,
    raw: `---
id: ${options.localId}
type: ${className}
name: ${name}
status: draft
schemaVersion: "1.0"
${kind}---

${requiredBody(options.collection, name, body)}
`,
  };
}

export function renderMarkdown(source: string): string {
  const escaped = String(source || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return escaped
    .replace(/```[\s\S]*?```/g, (block) => `<pre>${block.replace(/```\w*\n?/, "").replace(/```$/, "")}</pre>`)
    .replace(/^### (.*)$/gm, "<h3>$1</h3>")
    .replace(/^## (.*)$/gm, "<h2>$1</h2>")
    .replace(/^# (.*)$/gm, "<h1>$1</h1>")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label, href) => {
      if (String(href).startsWith("http")) return `<a href="${href}">${label}</a>`;
      return label;
    })
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/^\s*[-*] (.*)$/gm, "<li>$1</li>")
    .replace(/(<li>.*<\/li>\n?)+/g, (list) => `<ul>${list}</ul>`)
    .replace(/^\|(.+)\|$/gm, (row) => {
      if (/^\|?\s*-+/.test(row.replace(/\|/g, ""))) return "";
      const cells = row
        .split("|")
        .slice(1, -1)
        .map((cell) => `<td>${cell.trim()}</td>`)
        .join("");
      return `<tr>${cells}</tr>`;
    })
    .replace(/(<tr>.*<\/tr>\n?)+/g, (table) => `<table>${table}</table>`)
    .replace(/\n\n/g, "</p><p>")
    .replace(/^/, "<p>")
    .concat("</p>");
}
