import {
  enforceSafetyPolicy,
  isDestructiveCommandPlan,
  redactArtifactForDisplay,
  redactSensitiveText,
  type SafetyPlan,
} from "../src/domain/safety.js";

const assert = (condition: boolean, message: string): void => { if (!condition) throw new Error(message); };

const syntheticSafePlan = (): SafetyPlan => ({
  environment: {
    kind: "sandbox",
    identifier: "training-lab-01",
    verified: true,
    approvedScopes: ["namespace:learner-42"],
  },
  targetScope: "namespace:learner-42",
  requestedPrivileges: ["least-privilege"],
  commandPlan: ["kubectl get pods --namespace learner-42"],
  dryRun: true,
  boundedTargets: false,
  verificationPlan: "Confirm the synthetic service health endpoint returns the expected fixture response.",
  rollbackEvidence: "Record that no change was made during the dry-run.",
});

/** Validates: Requirements 2.5, 2.7, 2.10, 4.15, 6.8, 9.2, 9.4, 9.6, 9.8, 9.10, 9.12, 9.14, 9.17 */
export const safetyPolicyExamples = (): void => {
  const syntheticArtifact = "token=synthetic-token-123 password=not-a-real-password jdbc:postgresql://learner:fixture@prod-data.example/test prod-cluster-a";
  const redacted = redactSensitiveText(syntheticArtifact);
  assert(!redacted.includes("synthetic-token-123") && !redacted.includes("not-a-real-password"), "redaction removes synthetic secrets and credentials");
  assert(!redacted.includes("learner:fixture@") && !redacted.includes("prod-data.example") && !redacted.includes("prod-cluster-a"), "redaction removes connection strings and production identifiers");
  assert(redactArtifactForDisplay(syntheticArtifact) === redacted, "artifact display uses the same sensitive-data redaction");

  const accepted = enforceSafetyPolicy(syntheticSafePlan());
  assert(accepted.allowed, "a verified sandbox plan with scope, least privilege, dry-run, verification, and rollback evidence is allowed");

  const rejectedProduction = enforceSafetyPolicy({
    ...syntheticSafePlan(),
    environment: { kind: "production", identifier: "prod-cluster-a", verified: true, approvedScopes: ["namespace:learner-42"] },
  });
  assert(!rejectedProduction.allowed && rejectedProduction.reasons.some((reason) => reason.includes("production")), "production plans are rejected");

  const rejectedUnverified = enforceSafetyPolicy({
    ...syntheticSafePlan(),
    environment: { kind: "unverified", identifier: "candidate-lab", verified: false, approvedScopes: ["namespace:learner-42"] },
  });
  assert(!rejectedUnverified.allowed && rejectedUnverified.reasons.some((reason) => reason.includes("verified")), "unverified environments are rejected");

  const rejectedScope = enforceSafetyPolicy({ ...syntheticSafePlan(), targetScope: "namespace:other-learner" });
  assert(!rejectedScope.allowed && rejectedScope.reasons.some((reason) => reason.includes("scope")), "out-of-scope plans are rejected");

  const destructivePlan = { ...syntheticSafePlan(), commandPlan: ["rm -rf /synthetic-fixture"] };
  assert(isDestructiveCommandPlan(destructivePlan.commandPlan), "the destructive-plan scanner recognizes destructive commands");
  const rejectedDestructive = enforceSafetyPolicy(destructivePlan);
  assert(!rejectedDestructive.allowed && rejectedDestructive.reasons.some((reason) => reason.includes("destructive")), "destructive command plans are rejected");

  const incompletePlan = enforceSafetyPolicy({
    ...syntheticSafePlan(),
    requestedPrivileges: ["admin"],
    commandPlan: ["kubectl get pods"],
    dryRun: false,
    verificationPlan: " ",
    rollbackEvidence: " ",
  });
  assert(!incompletePlan.allowed && incompletePlan.reasons.some((reason) => reason.includes("least-privilege")) && incompletePlan.reasons.some((reason) => reason.includes("dry-run")) && incompletePlan.reasons.some((reason) => reason.includes("verification")) && incompletePlan.reasons.some((reason) => reason.includes("rollback")), "policy requires least privilege, bounded execution, verification, and rollback evidence");
};

safetyPolicyExamples();
