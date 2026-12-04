import { ids, type AiFacilitatorRequest, validateAiFacilitatorResponse } from "../src/domain/index.js";

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };
const sourceId = ids.sourceRecord("contract-source");
const criterionId = ids.rubricCriterion("inspect-evidence");
const request: AiFacilitatorRequest = {
  publishedContext: { learningUnitId: ids.learningUnit("contract-unit"), contentVersion: ids.contentVersion("contract-v1"), sourceIds: [sourceId], facts: { environment: "synthetic sandbox" } },
  scenarioState: { sessionId: ids.session("contract-session"), scenarioId: ids.scenario("contract-scenario"), facts: {}, learnerResponses: ["Inspect synthetic evidence"], rubricEvaluations: [], aiResponses: [], updatedAt: "2025-03-03T00:00:00.000Z", contentVersion: ids.contentVersion("contract-v1") },
  rubric: [{ id: criterionId, name: "inspect evidence", description: "Inspect synthetic evidence.", required: true, evidenceTerms: ["inspect"] }],
  redactedLearnerResponse: "Inspect [REDACTED] evidence",
};
const valid = { reasoningSummary: "Evidence was inspected.", criterionFindings: [{ criterionId, finding: "Synthetic evidence is present." }], citedSourceIds: [sourceId], uncertainty: 0.1, feedback: "Continue safely.", nextAction: "Record the evidence.", safety: "safe" };

/** Validates: Requirements 6.1, 6.8, 6.9 */
(() => {
  assert(validateAiFacilitatorResponse(valid, request, 0.5).kind === "available", "a complete safe response with published citations satisfies the AI contract");
  assert(validateAiFacilitatorResponse({ ...valid, feedback: " " }, request, 0.5).kind === "unavailable", "a malformed AI response cannot become an evaluation authority");
  assert(validateAiFacilitatorResponse({ ...valid, uncertainty: 0.9 }, request, 0.5).kind === "review-required", "an uncertain AI response routes to human review");
  assert(validateAiFacilitatorResponse({ ...valid, safety: "unsafe" }, request, 0.5).kind === "review-required", "an unsafe AI recommendation routes to human review");
  assert(validateAiFacilitatorResponse({ ...valid, citedSourceIds: [ids.sourceRecord("foreign-source")] }, request, 0.5).kind === "unavailable", "AI output cannot cite sources outside the published context");
})();
