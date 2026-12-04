import * as fc from "fast-check";
import {
  ids,
  PracticeProjectService,
  type LearnerProfile,
  type PracticeProject,
  type ProjectArtifactType,
  type SafetyPlan,
} from "../src/domain/index.js";
import {
  InMemoryLearnerProfileRepository,
  InMemoryProjectRunRepository,
  InMemoryReviewQueueRepository,
} from "../src/testing/in-memory-repositories.js";

const assert = (condition: boolean, message: string): void => {
  if (!condition) throw new Error(message);
};

const identifier = fc.stringMatching(/^[a-z][a-z0-9]{0,12}$/);

interface ProjectLifecycleCase {
  readonly suffix: string;
  readonly unitCount: number;
  readonly questionCount: number;
  readonly scenarioCount: number;
  readonly sourceCount: number;
  readonly artifactTypes: readonly ProjectArtifactType[];
  readonly verificationPasses: boolean;
}

const artifactTypes: readonly ProjectArtifactType[] = [
  "command-record",
  "change-record",
  "configuration-record",
  "metric-comparison",
  "verification-result",
  "target-scope-record",
  "execution-record",
  "evidence-correlation-record",
  "alert-rule",
  "alert-delivery-result",
  "root-cause-record",
  "code",
  "tests",
  "documentation",
  "risk-record",
];

const projectLifecycleCase: fc.Arbitrary<ProjectLifecycleCase> = fc.record({
  suffix: identifier,
  unitCount: fc.integer({ min: 1, max: 3 }),
  questionCount: fc.integer({ min: 1, max: 3 }),
  scenarioCount: fc.integer({ min: 1, max: 3 }),
  sourceCount: fc.integer({ min: 1, max: 3 }),
  artifactTypes: fc.subarray([...artifactTypes], { minLength: 0, maxLength: 3 }),
  verificationPasses: fc.boolean(),
});

const values = <T>(count: number, create: (index: number) => T): readonly T[] =>
  Array.from({ length: count }, (_, index) => create(index + 1));

const createSafetyPlan = (suffix: string): SafetyPlan => ({
  environment: {
    kind: "sandbox",
    identifier: `project-lab-${suffix}`,
    verified: true,
    approvedScopes: [`namespace/${suffix}`],
  },
  targetScope: `namespace/${suffix}`,
  requestedPrivileges: ["least-privilege"],
  commandPlan: [],
  dryRun: true,
  boundedTargets: true,
  verificationPlan: "Inspect synthetic verification evidence.",
  rollbackEvidence: "Restore the sandbox fixture.",
});

/**
 * Property 15: Project lifecycle keeps associations, evidence, and the safety gate.
 * **Validates: Requirements 9.15, 9.16, 9.17**
 */
export const projectLifecycleProperty = async (): Promise<void> => {
  await fc.assert(
    fc.asyncProperty(projectLifecycleCase, async (testCase) => {
      const version = ids.contentVersion(`project-version-${testCase.suffix}`);
      const learnerId = ids.learner(`project-learner-${testCase.suffix}`);
      const project: PracticeProject = {
        id: ids.practiceProject(`project-${testCase.suffix}`),
        title: `Published sandbox project ${testCase.suffix}`,
        referencedUnitIds: values(testCase.unitCount, (index) => ids.learningUnit(`unit-${testCase.suffix}-${index}`)),
        referencedQuestionIds: values(testCase.questionCount, (index) => ids.question(`question-${testCase.suffix}-${index}`)),
        referencedScenarioIds: values(testCase.scenarioCount, (index) => ids.scenario(`scenario-${testCase.suffix}-${index}`)),
        referencedSourceIds: values(testCase.sourceCount, (index) => ids.sourceRecord(`source-${testCase.suffix}-${index}`)),
        objective: "Verify a synthetic recovery outcome.",
        inputEnvironmentOrSymptom: "A sandbox service reports a synthetic fault.",
        requiredArtifactTypes: ["diagnosis-report", "rollback-record", ...testCase.artifactTypes],
        verificationCriteria: [`synthetic criterion ${testCase.suffix}`],
        safetyRequirements: ["Use the approved sandbox scope."],
        rollbackRequirements: ["Restore the synthetic fixture before retrying."],
        contentVersion: version,
      };
      const publishedReferences = {
        units: [...project.referencedUnitIds],
        questions: [...project.referencedQuestionIds],
        scenarios: [...project.referencedScenarioIds],
        sources: [...project.referencedSourceIds],
      };
      const profiles = new InMemoryLearnerProfileRepository();
      const runs = new InMemoryProjectRunRepository();
      const profile: LearnerProfile = {
        learnerId,
        activeContentVersion: version,
        completedUnitIds: [],
        evaluationIds: [],
        competencyIds: [],
        reviewIds: [],
        completedProjectRunIds: [],
      };
      const savedProfile = await profiles.save(profile);
      assert(savedProfile.ok, "the generated learner profile is saved");

      let nextId = 0;
      const service = new PracticeProjectService({
        projectRepository: runs,
        learnerProfiles: profiles,
        reviewQueue: new InMemoryReviewQueueRepository(),
        findProject: async (projectId) => projectId === project.id ? project : undefined,
        clock: { now: () => ids.timestamp("2025-03-01T00:00:00.000Z") },
        ids: { next: (namespace) => `${namespace}-${testCase.suffix}-${++nextId}` },
        minimumConfidence: 0.8,
      });

      const started = await service.startProject(learnerId, project.id, createSafetyPlan(testCase.suffix));
      assert(started.ok, "a valid sandbox project run starts");
      if (!started.ok) return;
      assert(started.value.projectId === project.id && started.value.contentVersion === version, "the run remains pinned to its published project and content version");
      assert(JSON.stringify(project.referencedUnitIds) === JSON.stringify(publishedReferences.units), "published learning-unit references are retained");
      assert(JSON.stringify(project.referencedQuestionIds) === JSON.stringify(publishedReferences.questions), "published question references are retained");
      assert(JSON.stringify(project.referencedScenarioIds) === JSON.stringify(publishedReferences.scenarios), "published scenario references are retained");
      assert(JSON.stringify(project.referencedSourceIds) === JSON.stringify(publishedReferences.sources), "published source references are retained");

      const artifactIds: ReturnType<typeof ids.projectArtifact>[] = [];
      for (const artifactType of project.requiredArtifactTypes) {
        const submitted = await service.submitArtifact(started.value.id, {
          type: artifactType,
          contentOrReference: `${artifactType} evidence for ${testCase.suffix}`,
        });
        assert(submitted.ok, `the required ${artifactType} artifact is accepted`);
        if (!submitted.ok) return;
        artifactIds.push(submitted.value.id);
      }

      const criterion = project.verificationCriteria[0];
      const verified = await service.verifyProject(started.value.id, [{
        criterion,
        status: testCase.verificationPasses ? "passed" : "failed",
        evidenceArtifactIds: artifactIds,
        aiEvidenceSafe: true,
        confidence: 1,
      }], testCase.verificationPasses ? "completed" : "not-required");
      assert(verified.ok, "the generated verification outcome is persisted");
      if (!verified.ok) return;

      const completion = await service.completeProject(started.value.id, { aiEvidenceSafe: true, confidence: 1 });
      assert(completion.ok, "the project completion request returns a lifecycle outcome");
      if (!completion.ok) return;
      const storedProfile = await profiles.get(learnerId, version);
      const storedRun = await runs.get(started.value.id);
      assert(storedProfile.ok && storedRun.ok, "the learner profile and project run remain available");
      if (!storedProfile.ok || !storedRun.ok) return;

      if (testCase.verificationPasses) {
        assert(completion.value.kind === "completed", "a fully passed verification completes the project");
        if (completion.value.kind !== "completed") return;
        assert(completion.value.run.artifacts.length === project.requiredArtifactTypes.length, "completion retains every submitted project artifact");
        assert(completion.value.run.verificationResults.length === 1 && completion.value.run.verificationResults[0]?.criterion === criterion && completion.value.run.verificationResults[0]?.status === "passed", "completion retains the verification result");
        assert(completion.value.run.rollbackOutcome === "completed", "completion retains the safety or rollback outcome");
        assert(completion.value.run.completedAt !== undefined && completion.value.run.contentVersion === version, "completion records its timestamp and content version");
        assert(storedProfile.value.completedProjectRunIds.includes(started.value.id), "the completed run is recorded in the learner profile");
      } else {
        assert(completion.value.kind === "rollback-required", "a failed criterion blocks completion");
        if (completion.value.kind !== "rollback-required") return;
        assert(completion.value.failedCriteria.includes(criterion), "the failed criterion is disclosed before completion");
        assert(completion.value.safetyRequirements.length > 0 && completion.value.rollbackRequirements.length > 0, "safety and rollback requirements are disclosed with the failure");
        assert(completion.value.run.completedAt === undefined && storedRun.value.completedAt === undefined, "a verification failure creates no completion record");
        assert(!storedProfile.value.completedProjectRunIds.includes(started.value.id), "a verification failure is not projected as learner completion");
      }
    }),
    { numRuns: 100 },
  );
};

void projectLifecycleProperty();
