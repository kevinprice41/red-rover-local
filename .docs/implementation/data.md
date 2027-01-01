# Data

Shapes used by the local workbench and bootstrap. Hub, graph, and harness own the service contracts. This page records what the admin client and local scripts actually send and read.

## Status

`GET /api/status` returns `environmentId`, `auth`, `services`, `stores`, and `links`. `auth` is `{ enabled, user }`. The UI type requires `services` and may include `auth`.

## Product tree

Loaded from hub `/v1/products` and `/v1/products/<id>`. Each tree has `id`, `name`, `generation`, `documentCount`, `foundationCount`, `collections`, and `pin`.

## Registry

Capability records use `id`, `version`, `kind`, and optional name, description, scope, steps, tools, and skills. Dial returns visible capabilities and collection lists. Align returns pinned tools, agents, libraries, contracts, scripts, codeMode, and skills.

Capability ref is `<id>@<version>`.

## Run

Chat reads `run_id`, `status`, `goal`, `workflow`, `codeMode`, `session_id`, `plan`, `waiting`, `checkpoints`, `facts`, `citations`, `output`, and `error`.

Settled statuses: `waiting`, `completed`, `failed`, `cancelled`.

Assistant text prefers waiting prompt, then error, then `output.statement`, `output.result`, `output.selection`, then written documents.

## Attach

Attached documents carry `key`, `hubId`, `localId`, `name`, `collection`, `namespace`, `generation`, and neighborhood `links`.

PUT body is `{ key, raw, stage? }`.

## Evaluation

Definition: `id`, `version`, `name`, `scope`, `target`, `pass.minPassRate`.

Saved from a run:

- id `eval.<slug>`
- target kind `codeMode` or `workflow`
- `modelAlias: staging`
- `pass.minPassRate: 1.0`
- one case with assertions `generationPinned`, `noLoomWrite`, optional `outputSchema`, up to four `toolChosen`, up to three `cites`, optional `fixtureOutput` and `waitResume`

## Ontology

Foundation model from `/api/ontology`: classes, predicates, derived, shapes, policies, files, object pins, objects.

Product ontology: `objects`, `objectBodies`, `foundation.objectPins`, `extension`.

Generation pin: `factoryRelease`, `foundationVersion`, `foundationObjectPins`, `productObjects`, `productKey`.

## Observability

Telemetry payload: `logsReady`, `tracesReady`, `logs`, `traces`.

Audit payload: `ready`, `rows` with timestamp, action, decision, runId, evalRunId, resource, subject, traceId, body.

## ClickHouse tables created here

| Migration | Tables |
| --- | --- |
| 002 | `loom.records`, `loom.edges`, `loom.chunks`, `loom.code_index` |
| 003 | `knowledge.assertions`, `knowledge.observations`, `knowledge.findings`, `knowledge.validations` |
| 005 | `agents.sessions`, `agents.runs`, `agents.turns`, `agents.plans`, `agents.checkpoints`, `agents.facts`, `agents.registry` |
| 007 | `evals.definitions`, `evals.cases_def`, `evals.fixtures`, `evals.executions`, `evals.case_results` |
| 010 | `agents.run_events` |
| 011 | `rbac.users`, `rbac.groups`, `rbac.roles`, `rbac.group_grants`, `rbac.group_denies`, `rbac.user_groups`, `rbac.user_roles`, `rbac.user_grants`, `rbac.user_denies` |
| 012 | seed rows for `rbac.roles`, `rbac.groups`, and `rbac.group_grants`. No `rbac.users` rows |

Collector `create_schema` creates `telemetry` and `audit` OpenTelemetry tables.

## Seed buckets

See [lake.md](lake.md).
