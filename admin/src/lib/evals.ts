import { runNamespaceOf } from "./runs";
import type { RunRecord } from "../types";

function slugId(value: string) {
  return String(value || "run").toLowerCase().replace(/[^a-z0-9.-]+/g, ".").replace(/^\.+|\.+$/g, "") || "run";
}

function runWaited(run: RunRecord, events: { type?: string }[]) {
  if ((events || []).some((event) => event.type === "input.requested" || event.type === "input.received")) return true;
  return (run.facts || []).some(
    (fact) => fact.source === "caller-input" && (fact.run_id === run.run_id || fact.runId === run.run_id),
  );
}

function callerInputFromRun(run: RunRecord, events: { type?: string }[]) {
  if (!runWaited(run, events)) return [];
  const facts = (run.facts || []).filter(
    (fact) => fact.source === "caller-input" && (fact.run_id === run.run_id || fact.runId === run.run_id),
  );
  if (facts.length) {
    return facts.map((fact) => {
      const answer = String(fact.statement || "");
      return { answer, answers: { answer } };
    });
  }
  const answers = run.input?.answers && typeof run.input.answers === "object" ? (run.input.answers as Record<string, unknown>) : null;
  const answer = String(run.input?.answer || answers?.answer || "").trim();
  if (!answer && !answers) return [];
  return [{ answer: answer || String(answers?.answer || ""), answers: answers || { answer } }];
}

function caseInputFromRun(run: RunRecord) {
  const input = { ...(run.input || {}) };
  delete input.answer;
  delete input.answers;
  delete input.gates;
  delete input.choices;
  return input;
}

function expectedFromRun(run: RunRecord) {
  const output = run.output || {};
  if (output.result != null) return output.result;
  const expected: Record<string, unknown> = {};
  if (output.selection != null) expected.selection = output.selection;
  if (output.statement) expected.statement = output.statement;
  if (Array.isArray(output.documents) && output.documents.length) expected.documents = output.documents;
  return Object.keys(expected).length ? expected : null;
}

function assertionsFromRun(run: RunRecord, events: { type?: string }[]) {
  const assertions: Record<string, unknown>[] = [{ kind: "generationPinned" }, { kind: "noLoomWrite" }];
  const output = run.output || {};
  const schema: Record<string, string> = {};
  if (output.selection != null) schema.selection = "object";
  if (output.result != null) schema.result = typeof output.result;
  if (output.statement) schema.statement = "string";
  if (Object.keys(schema).length) assertions.unshift({ kind: "outputSchema", schema });
  const capabilities = [...new Set((run.plan?.steps || []).map((step) => step.capability).filter(Boolean))] as string[];
  for (const capability of capabilities.slice(0, 4)) {
    assertions.push({ kind: "toolChosen", capability });
  }
  const citations = (run.plan?.citations || run.citations || output.citations || []).filter((item) =>
    String(item).includes(`doc:product:${runNamespaceOf(run)}:`),
  );
  for (const hubId of citations.slice(0, 3)) {
    assertions.push({ kind: "cites", hubId });
  }
  if (expectedFromRun(run) != null) assertions.push({ kind: "fixtureOutput" });
  if (runWaited(run, events)) assertions.push({ kind: "waitResume" });
  return assertions;
}

export function evaluationFromRun(run: RunRecord, events: { type?: string }[] = []) {
  const namespace = runNamespaceOf(run);
  const workflow = run.codeMode || run.plan?.workflow || run.workflow || "";
  const workflowId = String(workflow).split("@")[0] || "run";
  const id = `eval.${slugId(workflowId)}`;
  const version = "1";
  const name = `${workflowId} from ${run.run_id}`;
  const caseId = `${id}.case`;
  const fixtureId = `fx.${id.replace(/^eval\./, "")}`;
  const callerInput = callerInputFromRun(run, events);
  const expected = expectedFromRun(run);
  const runBody: Record<string, unknown> = {
    goal: run.goal || "",
    input: caseInputFromRun(run),
  };
  if (run.codeMode) runBody.codeMode = run.codeMode;
  else if (workflow) runBody.workflow = workflow;
  return {
    definition: {
      id,
      version,
      kind: "evaluation",
      name,
      scope: namespace,
      target: { kind: run.codeMode ? "codeMode" : "workflow", ref: workflow },
      cases: [`${caseId}@${version}`],
      modelAlias: "staging",
      pass: { minPassRate: 1.0 },
      sourceRunId: run.run_id,
    },
    cases: [
      {
        id: caseId,
        version,
        kind: "evaluationCase",
        scope: namespace,
        run: runBody,
        fixtures: expected != null ? [`${fixtureId}@${version}`] : [],
        callerInput,
        assertions: assertionsFromRun(run, events),
      },
    ],
    fixtures:
      expected != null
        ? [
            {
              id: fixtureId,
              version,
              kind: "evaluationFixture",
              expected,
              sourceRunId: run.run_id,
            },
          ]
        : [],
  };
}

export function applyEvalVersion(body: ReturnType<typeof evaluationFromRun>, version: string) {
  body.definition.version = version;
  body.cases[0].version = version;
  body.cases[0].id = `${body.definition.id}.case`;
  body.definition.cases = [`${body.cases[0].id}@${version}`];
  if (body.fixtures[0]) {
    body.fixtures[0].version = version;
    body.cases[0].fixtures = [`${body.fixtures[0].id}@${version}`];
  }
  return body;
}
