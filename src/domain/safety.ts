export type EnvironmentKind = "sandbox" | "non-production" | "production" | "unverified";

export interface EnvironmentDeclaration {
  readonly kind: EnvironmentKind;
  readonly identifier: string;
  readonly verified: boolean;
  readonly approvedScopes: readonly string[];
}

/** A proposed learning exercise plan. It is evaluated only and is never executed. */
export interface SafetyPlan {
  readonly environment: EnvironmentDeclaration;
  readonly targetScope: string;
  readonly requestedPrivileges: readonly string[];
  readonly commandPlan: readonly string[];
  readonly dryRun: boolean;
  readonly boundedTargets: boolean;
  readonly verificationPlan: string;
  readonly rollbackEvidence: string;
}

export type SafetyPolicyDecision =
  | Readonly<{ allowed: true }>
  | Readonly<{ allowed: false; reasons: readonly string[] }>;

const destructiveCommandPatterns: readonly RegExp[] = [
  /\brm\s+(?:-[A-Za-z]*r[A-Za-z]*f[A-Za-z]*|--recursive)(?:\s|$)/i,
  /\b(?:drop|truncate)\s+(?:database|schema|table)\b/i,
  /\bdelete\s+from\b(?![\s\S]*\bwhere\b)/i,
  /\b(?:mkfs|dd)\b/i,
  /\b(?:shutdown|reboot|poweroff)\b/i,
  /\bkubectl\s+delete\b/i,
];

const hasText = (value: string): boolean => value.trim().length > 0;

/**
 * Removes secret material and production-identifying values before content is
 * submitted to an AI adapter or shown in a project artifact view.
 */
export const redactSensitiveText = (value: string): string => value
  .replace(/\b(?:api[_-]?key|access[_-]?key|token|password|passwd|secret)\s*[=:]\s*[^\s,;]+/gi, "[REDACTED]")
  .replace(/\b(?:AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9_-]+)\b/g, "[REDACTED]")
  .replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^\s:@/]+:[^\s@/]+@/gi, "$1[REDACTED]@")
  .replace(/\b(?:jdbc:)?(?:postgres(?:ql)?|mysql|mongodb|redis):\/\/[^\s@/]+@[^\s/]+/gi, "[REDACTED-CONNECTION-STRING]")
  .replace(/\b(?:production|prod)[-_a-z0-9.]*/gi, "[REDACTED-PRODUCTION-IDENTIFIER]");

/** Applies the same protection required for artifact display. */
export const redactArtifactForDisplay = (artifactContent: string): string => redactSensitiveText(artifactContent);

export const isDestructiveCommandPlan = (commands: readonly string[]): boolean =>
  commands.some((command) => destructiveCommandPatterns.some((pattern) => pattern.test(command)));

/**
 * Validates a plan for a simulation or explicitly approved non-production
 * learning exercise. This function does not execute commands or contact an
 * environment.
 */
export const enforceSafetyPolicy = (plan: SafetyPlan): SafetyPolicyDecision => {
  const reasons: string[] = [];
  const { environment } = plan;

  if (environment.kind === "production") reasons.push("production environments are not permitted");
  if (environment.kind === "unverified" || !environment.verified) reasons.push("the environment must be verified");
  if (!hasText(plan.targetScope)) reasons.push("an explicit target scope is required");
  if (hasText(plan.targetScope) && !environment.approvedScopes.includes(plan.targetScope)) reasons.push("the target scope is not approved for the environment");
  if (plan.requestedPrivileges.length !== 1 || plan.requestedPrivileges[0] !== "least-privilege") reasons.push("the plan must declare least-privilege access only");
  if (isDestructiveCommandPlan(plan.commandPlan)) reasons.push("destructive command plans are not permitted");
  if (plan.commandPlan.length > 0 && !plan.dryRun && !plan.boundedTargets) reasons.push("command plans require a dry-run or bounded targets");
  if (!hasText(plan.verificationPlan)) reasons.push("a verification plan is required");
  if (!hasText(plan.rollbackEvidence)) reasons.push("rollback evidence is required");

  return reasons.length === 0 ? { allowed: true } : { allowed: false, reasons };
};
