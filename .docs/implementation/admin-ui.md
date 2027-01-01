# Admin UI

React 19 workbench. Hash routes. Default route is Chat. Store loads `/api/status` and hub products, then polls status every 8 seconds.

## Navigation

Workspace: Chat, Registry, Knowledge, Ontology, Design.

Operations: Evaluations, Observability, Audit.

The rail shows Hub, Graph, Harness, Models, Grafana, and ClickHouse from `/api/status`. Graph is the gateway probe. Models is LiteLLM. Keycloak and RBAC probes are in the status payload and are not listed on the rail.

When `/api/status` reports `auth.enabled`, the rail shows Auth user. The value is `AUTH_USER`, or `Set AUTH_USER and AUTH_PASSWORD` when that user is empty.

Ontology renders even before `store.ready`. Other pages wait for ready.

## Scope

`ScopeDial` selects namespace from hub products and a generation. The generation select offers Current and the current generation value. Changing namespace resets generation, attachments, messages, current run, and session id, then reloads registry and dial.

Default agent is `discovery` with workflow `factory.discovery@1` and collection `clients`. Planner clears the workflow. Design uses `factory.design@2`. Architecture uses `factory.architecture@1`.

## Chat

Send posts `/api/harness/v1/runs` with scope, goal, attached hub ids and keys, collection, and stage. If a session id exists it is reused. If a workflow is set it is sent.

The page polls the run every 400 ms until status is `waiting`, `completed`, `failed`, or `cancelled`. Events come from `/api/harness/v1/runs/<id>/events?follow=false` as SSE `data:` lines.

Waiting runs post `/input` with `answer`, `answers.answer`, and `choice`.

Attach accepts `.md` and `.txt`. For each file the page allocates the next local id in the selected collection, wraps Markdown into hub frontmatter, PUTs `/api/hub/v1/documents`, POSTs hub project, then loads neighborhood links. The goal text appends the attached hub ids.

A completed run can be saved as an evaluation. The definition id is `eval.<workflow-slug>`. If that id already exists, version is incremented.

The React client sends JSON and no bearer token. The admin server attaches a Keycloak token on those proxies when `AUTH=true` and `AUTH_USER` / `AUTH_PASSWORD` are set.

## Registry

Loads alignments for workflow, agent, and codeMode capabilities through `/api/harness/v1/registry/resolve`. Draws a React Flow graph layered as workflow, codeMode, agent, skill, tool, script, library, contract. Workflow step edges are always drawn. Other edges appear when a node is selected.

Query modes: search, dial, list. A selected runnable capability can set the chat agent and workflow and navigate to Chat.

## Knowledge

Loads `/api/hub/v1/products/<namespace>/graph`. Layers: foundation, world, product, design, runtime. Stage filters use discovery, design, and architecture read/write/foundation collections. `partOf` edges are hidden.

Selecting a node loads the hub document by lake key when present, otherwise by graph document id. Foundation hops use `/graph/foundation/<id>?predicate=`. Search hub uses `/search?q=`. Use in chat attaches the node and returns to Chat.

## Ontology

Loads `/api/ontology` for the foundation model, then product ontology and generation pins when a namespace is selected. Product fetch failures become null.

The page merges product concepts, classes, predicates, and shapes onto the foundation model. Views: foundation, world, product, design, runtime. Relation edges show for the selected class unless All relations is on.

The inspector shows envelope, headings, tables, citations, and product concepts. Source tabs start from the hub ontology files. When a product is loaded they also include `product-manifest-pins.json` and `extension.json`. A selected generation adds `generation-pins.json`. A selected class or concept adds `selected-object.json`. Default source tab is `types.yaml`. Policies are listed from the parsed model.

## Design

Loads `/api/design`. Default group `hub`, default path `README.md`. Filters out `visuals/`. Renders Markdown with the local renderer in `lib/documents.ts`.

## Evaluations

Lists evaluations for every product namespace, then executions and completed harness runs. Start execution posts scope and version. Compare posts baseline and candidate eval run ids. A completed harness run can be opened in Chat.

## Observability and Audit

Observability loads `/api/observability` and `/api/observability/telemetry`. Audit loads `/api/observability/audit` with optional run id, eval run id, and action filters.

## Document wrap

If the attached file already has frontmatter, wrap rewrites `id` and `type` and keeps the body. Otherwise it writes draft frontmatter and a collection-specific body with the first 1200 characters of the source.

Hub id for an attached product document is `doc:product:<namespace>:<localId>`. Lake key is `documentation/products/<namespace>/<collection>/<localId>.md`.
