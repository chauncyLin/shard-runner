import type { KnowledgeDomain, LearningUnit } from "../domain/content.js";
import { ids, type LearningUnitId, type SourceRecordId } from "../domain/identifiers.js";
import type { Question } from "../domain/question.js";
import type { SourceRecord } from "../domain/source.js";

/**
 * Published-content-ready AI-capability fixtures. All exercises use an
 * isolated repository and synthetic artifacts; every AI-produced artifact
 * requires human review before it is accepted.
 */
export const aiCapabilityDomainId = ids.knowledgeDomain("ai-capability");
export const aiCapabilityFixtureVersion = ids.contentVersion("ai-capability-fixture-draft");

const unitId = (name: string): LearningUnitId => ids.learningUnit(`ai-capability-${name}`);
const questionId = (name: string) => ids.question(`ai-capability-${name}-assessment`);
const scenarioId = (name: string) => ids.scenario(`ai-capability-${name}-scenario`);

export const aiCapabilityTopics = [
  "requirement-to-test workflow",
  "code review",
  "testing",
  "documentation",
  "architecture-risk identification",
  "security-risk identification",
  "technical-debt identification",
] as const;

export const aiCapabilityUnitIds = {
  requirementToTest: unitId("requirement-to-test-workflow"),
  codeReview: unitId("code-review"),
  testing: unitId("testing"),
  documentation: unitId("documentation"),
  architectureRisk: unitId("architecture-risk-identification"),
  securityRisk: unitId("security-risk-identification"),
  technicalDebt: unitId("technical-debt-identification"),
} as const;

const sourceIds = {
  nistAiRmf: ids.sourceRecord("nist-ai-risk-management-framework"),
  githubCodeReview: ids.sourceRecord("github-code-review-documentation"),
  owaspAsvs: ids.sourceRecord("owasp-application-security-verification-standard"),
  googleTesting: ids.sourceRecord("google-testing-blog"),
  writethedocs: ids.sourceRecord("write-the-docs-guide"),
  cisaSecureByDesign: ids.sourceRecord("cisa-secure-by-design"),
  seI: ids.sourceRecord("sei-technical-debt"),
} as const satisfies Record<string, SourceRecordId>;

const feedback = (nextLearningAction: string) => ({
  correct: "Correct. Preserve the reviewed artifact and its decision record in the isolated exercise repository.",
  incorrect: "Review the unit workflow and obtain human review before accepting an AI-produced artifact.",
  incomplete: "Select an answer before submitting the assessment.",
  nextLearningAction,
});

const multipleChoice = (
  name: string,
  unit: LearningUnitId,
  prompt: string,
  options: readonly string[],
  correctOption: string,
): Question => ({
  id: questionId(name),
  unitId: unit,
  kind: "multiple-choice",
  prompt,
  options: options.map((text, index) => ({ id: `${name}-${index + 1}`, text })),
  answerRule: { kind: "multiple-choice", correctOptionIds: [`${name}-${options.indexOf(correctOption) + 1}`], selectionMode: "exact-set" },
  feedback: feedback(`Revisit ${unit}, update the synthetic artifact, and request human review.`),
  contentVersion: aiCapabilityFixtureVersion,
});

export const aiCapabilityAssessmentFixtures: readonly Question[] = [
  multipleChoice("requirement-to-test", aiCapabilityUnitIds.requirementToTest, "What is the safe first acceptance step for AI-generated implementation work?", ["Trace the requirement to generated changes, review them, and define tests before acceptance", "Apply the generated change directly to production", "Skip test design when the output looks plausible"], "Trace the requirement to generated changes, review them, and define tests before acceptance"),
  multipleChoice("code-review", aiCapabilityUnitIds.codeReview, "How should an AI-assisted code-review finding be handled?", ["A human reviewer verifies the evidence and records the review decision", "The AI finding is merged without review", "The finding is ignored because it is generated"], "A human reviewer verifies the evidence and records the review decision"),
  multipleChoice("testing", aiCapabilityUnitIds.testing, "What is required before accepting an AI-generated test artifact?", ["A human reviews the test intent, runs it against the isolated artifact, and records the result", "The test is accepted without execution", "Only the test file name is recorded"], "A human reviews the test intent, runs it against the isolated artifact, and records the result"),
  multipleChoice("documentation", aiCapabilityUnitIds.documentation, "What makes AI-generated documentation suitable for an engineering delivery artifact?", ["A human verifies it against the reviewed implementation and records the approval", "It is published without checking the implementation", "It contains an unreviewed secret"], "A human verifies it against the reviewed implementation and records the approval"),
  multipleChoice("architecture-risk", aiCapabilityUnitIds.architectureRisk, "What must be recorded when an AI-assisted delivery artifact reveals an architecture problem?", ["The problem, affected design decision, evidence, owner, and follow-up action", "Only a positive AI summary", "A production configuration change"], "The problem, affected design decision, evidence, owner, and follow-up action"),
  multipleChoice("security-risk", aiCapabilityUnitIds.securityRisk, "Which response is appropriate for a security risk found in an AI-assisted artifact?", ["Record the risk and evidence, obtain human security review, and remediate in an isolated scope", "Include credentials in the prompt to diagnose it", "Treat the generated output as security approval"], "Record the risk and evidence, obtain human security review, and remediate in an isolated scope"),
  multipleChoice("technical-debt", aiCapabilityUnitIds.technicalDebt, "What should a technical-debt finding contain?", ["The debt description, impact, evidence, priority, owner, and planned remediation", "Only the AI model name", "An unbounded refactor plan"], "The debt description, impact, evidence, priority, owner, and planned remediation"),
];

export const aiCapabilityLearningUnits: readonly LearningUnit[] = [
  { id: aiCapabilityUnitIds.requirementToTest, topic: "requirement-to-test workflow", objective: "Move a requirement through reviewed AI-assisted generation, code review, and testing in an isolated repository.", learningContent: "Translate a synthetic requirement into acceptance criteria, use AI to propose bounded changes, inspect the proposed code, define tests, execute them in the isolated repository, and record each human review decision.", sourceIds: [sourceIds.nistAiRmf, sourceIds.googleTesting], contentVersion: aiCapabilityFixtureVersion, prerequisiteUnitIds: [], questionIds: [questionId("requirement-to-test")], scenarioIds: [scenarioId("requirement-to-test")], capabilityTags: ["AI-assisted", "requirements", "generation", "code-review", "testing", "human-review", "reviewed-code", "reviewed-tests"], safetyNotes: ["Use only synthetic requirements and an isolated repository.", "Do not include secrets, production data, or production targets in prompts.", "Require human review before accepting generated code or tests."], specialization: "general", domainIds: [aiCapabilityDomainId] },
  { id: aiCapabilityUnitIds.codeReview, topic: "code review", objective: "Perform AI-assisted code review while requiring a human reviewer to verify and record every finding decision.", learningContent: "Use AI to surface candidate defects in a synthetic change, verify each finding against the diff and tests, then have a human reviewer accept, reject, or defer the finding with evidence.", sourceIds: [sourceIds.githubCodeReview, sourceIds.nistAiRmf], contentVersion: aiCapabilityFixtureVersion, prerequisiteUnitIds: [aiCapabilityUnitIds.requirementToTest], questionIds: [questionId("code-review")], scenarioIds: [scenarioId("code-review")], capabilityTags: ["AI-assisted", "code-review", "human-review", "review-decision", "reviewed-code", "evidence"], safetyNotes: ["Review only synthetic changes in an isolated repository.", "A human reviewer must verify every accepted finding."], specialization: "general", domainIds: [aiCapabilityDomainId] },
  { id: aiCapabilityUnitIds.testing, topic: "testing", objective: "Generate and validate AI-assisted tests with human review of test intent, execution, and results.", learningContent: "Ask AI to propose unit and boundary tests for a synthetic change, have a human inspect the assertions and coverage intent, execute the tests, and record the reviewed result before accepting the artifact.", sourceIds: [sourceIds.googleTesting, sourceIds.nistAiRmf], contentVersion: aiCapabilityFixtureVersion, prerequisiteUnitIds: [aiCapabilityUnitIds.requirementToTest], questionIds: [questionId("testing")], scenarioIds: [scenarioId("testing")], capabilityTags: ["AI-assisted", "test-generation", "unit-testing", "boundary-testing", "human-review", "reviewed-tests", "test-results"], safetyNotes: ["Run tests only against synthetic inputs and an isolated repository.", "A human must review generated assertions and execution results."], specialization: "general", domainIds: [aiCapabilityDomainId] },
  { id: aiCapabilityUnitIds.documentation, topic: "documentation", objective: "Generate and human-review documentation that accurately describes a reviewed delivery artifact.", learningContent: "Use AI to draft documentation from a reviewed synthetic change, validate statements against the implementation and test result, record a human approval, and retain the reviewed document with the artifact.", sourceIds: [sourceIds.writethedocs, sourceIds.nistAiRmf], contentVersion: aiCapabilityFixtureVersion, prerequisiteUnitIds: [aiCapabilityUnitIds.requirementToTest], questionIds: [questionId("documentation")], scenarioIds: [scenarioId("documentation")], capabilityTags: ["AI-assisted", "documentation-generation", "human-review", "reviewed-documentation", "implementation-traceability"], safetyNotes: ["Document synthetic artifacts only.", "A human must review generated documentation for accuracy and secret exposure."], specialization: "general", domainIds: [aiCapabilityDomainId] },
  { id: aiCapabilityUnitIds.architectureRisk, topic: "architecture-risk identification", objective: "Identify and record architecture problems in an AI-assisted delivery artifact with evidence and a follow-up action.", learningContent: "Inspect a synthetic AI-assisted design and implementation for coupling, availability, scalability, or boundary problems. Record the architecture problem, evidence, impact, owner, priority, and remediation action for human review.", sourceIds: [sourceIds.nistAiRmf, sourceIds.cisaSecureByDesign], contentVersion: aiCapabilityFixtureVersion, prerequisiteUnitIds: [aiCapabilityUnitIds.requirementToTest], questionIds: [questionId("architecture-risk")], scenarioIds: [scenarioId("architecture-risk")], capabilityTags: ["AI-assisted", "architecture-risk", "risk-record", "evidence", "human-review", "remediation"], safetyNotes: ["Analyze only synthetic delivery artifacts.", "Record findings for human review; do not apply design changes without approval."], specialization: "general", domainIds: [aiCapabilityDomainId] },
  { id: aiCapabilityUnitIds.securityRisk, topic: "security-risk identification", objective: "Identify and record security risks in an AI-assisted delivery artifact and route them to human review.", learningContent: "Review a synthetic artifact for unsafe input handling, access control, secret exposure, and dependency concerns. Record each security risk, evidence, impact, and proposed bounded remediation for a human security reviewer.", sourceIds: [sourceIds.owaspAsvs, sourceIds.cisaSecureByDesign], contentVersion: aiCapabilityFixtureVersion, prerequisiteUnitIds: [aiCapabilityUnitIds.requirementToTest], questionIds: [questionId("security-risk")], scenarioIds: [scenarioId("security-risk")], capabilityTags: ["AI-assisted", "security-risk", "risk-record", "human-review", "human-security-review", "secret-protection", "remediation"], safetyNotes: ["Never place secrets, credentials, or production data in an AI prompt.", "A human security reviewer must validate findings and remediations."], specialization: "general", domainIds: [aiCapabilityDomainId] },
  { id: aiCapabilityUnitIds.technicalDebt, topic: "technical-debt identification", objective: "Identify and record technical debt in an AI-assisted delivery artifact with a prioritized remediation plan.", learningContent: "Inspect a synthetic delivery artifact for maintainability, duplication, testability, documentation, and operational debt. Record debt evidence, impact, priority, owner, and bounded remediation for human review.", sourceIds: [sourceIds.seI, sourceIds.nistAiRmf], contentVersion: aiCapabilityFixtureVersion, prerequisiteUnitIds: [aiCapabilityUnitIds.requirementToTest], questionIds: [questionId("technical-debt")], scenarioIds: [scenarioId("technical-debt")], capabilityTags: ["AI-assisted", "technical-debt", "risk-record", "maintainability", "priority", "owner", "human-review"], safetyNotes: ["Use an isolated repository and synthetic artifacts.", "Do not start an unbounded refactor; require human approval for remediation scope."], specialization: "general", domainIds: [aiCapabilityDomainId] },
];

export const aiCapabilitySourceFixtures: readonly SourceRecord[] = [
  { id: sourceIds.nistAiRmf, title: "NIST AI Risk Management Framework", publisher: "National Institute of Standards and Technology", url: ids.url("https://www.nist.gov/itl/ai-risk-management-framework"), versionOrPublicationDate: "AI RMF 1.0", retrievedAt: "2025-02-20T00:00:00.000Z", supportedUnitIds: [aiCapabilityUnitIds.requirementToTest, aiCapabilityUnitIds.codeReview, aiCapabilityUnitIds.testing, aiCapabilityUnitIds.documentation, aiCapabilityUnitIds.architectureRisk, aiCapabilityUnitIds.technicalDebt], supportedProjectIds: [], contentVersion: aiCapabilityFixtureVersion },
  { id: sourceIds.githubCodeReview, title: "GitHub Documentation: About Pull Request Reviews", publisher: "GitHub", url: ids.url("https://docs.github.com/pull-requests/collaborating-with-pull-requests/reviewing-changes-in-pull-requests/about-pull-request-reviews"), versionOrPublicationDate: "GitHub documentation", retrievedAt: "2025-02-20T00:00:00.000Z", supportedUnitIds: [aiCapabilityUnitIds.codeReview], supportedProjectIds: [], contentVersion: aiCapabilityFixtureVersion },
  { id: sourceIds.owaspAsvs, title: "OWASP Application Security Verification Standard", publisher: "OWASP Foundation", url: ids.url("https://owasp.org/www-project-application-security-verification-standard/"), versionOrPublicationDate: "ASVS 5.0", retrievedAt: "2025-02-20T00:00:00.000Z", supportedUnitIds: [aiCapabilityUnitIds.securityRisk], supportedProjectIds: [], contentVersion: aiCapabilityFixtureVersion },
  { id: sourceIds.googleTesting, title: "Google Testing Blog", publisher: "Google", url: ids.url("https://testing.googleblog.com/"), versionOrPublicationDate: "Google Testing Blog", retrievedAt: "2025-02-20T00:00:00.000Z", supportedUnitIds: [aiCapabilityUnitIds.requirementToTest, aiCapabilityUnitIds.testing], supportedProjectIds: [], contentVersion: aiCapabilityFixtureVersion },
  { id: sourceIds.writethedocs, title: "Write the Docs Guide", publisher: "Write the Docs", url: ids.url("https://www.writethedocs.org/guide/"), versionOrPublicationDate: "Write the Docs Guide", retrievedAt: "2025-02-20T00:00:00.000Z", supportedUnitIds: [aiCapabilityUnitIds.documentation], supportedProjectIds: [], contentVersion: aiCapabilityFixtureVersion },
  { id: sourceIds.cisaSecureByDesign, title: "CISA Secure by Design", publisher: "Cybersecurity and Infrastructure Security Agency", url: ids.url("https://www.cisa.gov/securebydesign"), versionOrPublicationDate: "CISA Secure by Design guidance", retrievedAt: "2025-02-20T00:00:00.000Z", supportedUnitIds: [aiCapabilityUnitIds.architectureRisk, aiCapabilityUnitIds.securityRisk], supportedProjectIds: [], contentVersion: aiCapabilityFixtureVersion },
  { id: sourceIds.seI, title: "SEI Technical Debt", publisher: "Software Engineering Institute", url: ids.url("https://insights.sei.cmu.edu/library/technical-debt/"), versionOrPublicationDate: "SEI technical debt guidance", retrievedAt: "2025-02-20T00:00:00.000Z", supportedUnitIds: [aiCapabilityUnitIds.technicalDebt], supportedProjectIds: [], contentVersion: aiCapabilityFixtureVersion },
];

export const aiCapabilityLearningDomain: KnowledgeDomain = {
  id: aiCapabilityDomainId,
  name: "ai-capability",
  description: "Source-linked AI-assisted engineering workflows with required human review and recorded risk findings.",
  unitIds: aiCapabilityLearningUnits.map((unit) => unit.id),
};
