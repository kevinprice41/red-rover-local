import type { RunRecord, WrittenDoc } from "../types";

export function runNamespaceOf(run: RunRecord | null | undefined) {
  return run?.namespace || run?.scope?.namespace || run?.product_id || "";
}

export function capabilityScope(item: { scope?: string; productScope?: string } | null | undefined) {
  return item?.scope || item?.productScope || "";
}

export function capabilityRef(item: { id: string; version: string }) {
  return `${item.id}@${item.version}`;
}

export function runCitations(run: RunRecord | null | undefined): string[] {
  const seen = new Set<string>();
  const citations: string[] = [];
  for (const item of [...(run?.plan?.citations || []), ...(run?.citations || []), ...(run?.output?.citations || [])]) {
    if (!item || seen.has(item)) continue;
    seen.add(item);
    citations.push(item);
  }
  return citations;
}

export function writtenDocuments(run: RunRecord | null | undefined): WrittenDoc[] {
  const fromDecide = run?.output?.steps?.decide?.written || [];
  const fromOutput = (run?.output?.documents || []).filter((item) => item?.key || item?.id);
  const seen = new Set<string>();
  const docs: WrittenDoc[] = [];
  for (const doc of [...fromDecide, ...fromOutput]) {
    const key = doc.key || doc.id || doc.localId || "";
    if (!key || seen.has(key)) continue;
    seen.add(key);
    docs.push(doc);
  }
  return docs;
}

export function waitingText(run: RunRecord | null | undefined): string {
  const questions = (run?.waiting?.questions || []).map((item) => item.prompt).filter(Boolean);
  if (questions.length) return questions.join("\n\n");
  return run?.waiting?.prompt || "This run needs information from the caller.";
}

export function assistantText(run: RunRecord): string {
  if (run.status === "waiting") return waitingText(run);
  if (run.status === "failed") return run.error || "The run failed.";
  if (run.output?.statement) return run.output.statement;
  if (run.output?.result != null) return JSON.stringify(run.output.result, null, 2);
  if (run.output?.selection != null) return JSON.stringify(run.output.selection, null, 2);
  const written = writtenDocuments(run);
  if (written.length) {
    return `Wrote ${written.length} document${written.length === 1 ? "" : "s"} into the hub.`;
  }
  return `Run ${run.status}.`;
}

export function checkpointMap(run: RunRecord | null) {
  const map = new Map<string, { step_id: string; status: string; result?: unknown }>();
  for (const item of run?.checkpoints || []) map.set(item.step_id, item);
  return map;
}

export function priorStep(run: RunRecord | null, stepId: string) {
  return run?.output?.steps?.[stepId] || checkpointMap(run).get(stepId)?.result || null;
}

export function currentStepId(run: RunRecord | null) {
  if (!run) return null;
  if (run.waiting?.stepId) return run.waiting.stepId;
  const checkpoints = checkpointMap(run);
  for (const step of run.plan?.steps || []) {
    const prior = priorStep(run, step.id) as { skipped?: boolean } | null;
    if (prior?.skipped) continue;
    if (checkpoints.get(step.id)?.status !== "completed") return step.id;
  }
  return (run.plan?.steps || []).at(-1)?.id || null;
}

export function stepState(run: RunRecord | null, step: { id: string }) {
  const prior = priorStep(run, step.id) as { skipped?: boolean } | null;
  if (prior?.skipped) return "skipped";
  const checkpoint = checkpointMap(run).get(step.id);
  if (checkpoint?.status) return checkpoint.status;
  if (run?.waiting?.stepId === step.id) return "waiting";
  if (currentStepId(run) === step.id && ["accepted", "planned", "running", "replanning"].includes(run?.status || "")) {
    return "running";
  }
  if (run?.status === "failed" && currentStepId(run) === step.id) return "failed";
  return "pending";
}
