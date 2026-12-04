import type { DomainError, Result } from "./contracts.js";
import type { ContentVersionId, IdempotencyKey } from "./identifiers.js";
import type { PracticeProject } from "./project.js";
import type { AnswerEvaluationRule, FillBlankRule, MultipleChoiceRule } from "./question.js";
import type { SourceRecord } from "./source.js";

const validationError = (field: string, message: string): DomainError => ({
  kind: "validation",
  field,
  message,
});

const success = <Value>(value: Value): Result<Value, DomainError> => ({ ok: true, value });
const failure = (field: string, message: string): Result<never, DomainError> => ({
  ok: false,
  error: validationError(field, message),
});

export const validateNonEmptyIdentifier = (value: string, field: string): Result<string, DomainError> =>
  value.trim().length > 0 ? success(value) : failure(field, "must not be empty");

export const validateUrl = (value: string, field = "url"): Result<string, DomainError> => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:"
      ? success(value)
      : failure(field, "must use http or https");
  } catch {
    return failure(field, "must be a valid URL");
  }
};

export const validateDate = (value: string, field: string): Result<string, DomainError> =>
  Number.isNaN(Date.parse(value)) ? failure(field, "must be a valid date or timestamp") : success(value);

const validateMultipleChoiceRule = (rule: MultipleChoiceRule): Result<MultipleChoiceRule, DomainError> => {
  if (rule.correctOptionIds.some((optionId) => optionId.trim().length === 0)) {
    return failure("answerRule.correctOptionIds", "must contain non-empty option identifiers");
  }
  if (new Set(rule.correctOptionIds).size !== rule.correctOptionIds.length) {
    return failure("answerRule.correctOptionIds", "must not contain duplicate option identifiers");
  }
  return success(rule);
};

const validateFillBlankRule = (rule: FillBlankRule): Result<FillBlankRule, DomainError> => {
  const fields = new Set<string>();
  for (const blank of rule.blanks) {
    if (blank.field.trim().length === 0) return failure("answerRule.blanks.field", "must not be empty");
    if (fields.has(blank.field)) return failure("answerRule.blanks.field", "must be unique");
    fields.add(blank.field);
    if (blank.acceptedAnswers.some((answer) => answer.trim().length === 0)) {
      return failure("answerRule.blanks.acceptedAnswers", "must contain non-empty answers");
    }
    for (const [synonym, canonicalAnswer] of Object.entries(blank.synonyms)) {
      if (synonym.trim().length === 0 || canonicalAnswer.trim().length === 0) {
        return failure("answerRule.blanks.synonyms", "must contain non-empty synonym mappings");
      }
    }
  }
  return success(rule);
};

export const validateAnswerRule = (rule: AnswerEvaluationRule): Result<AnswerEvaluationRule, DomainError> =>
  rule.kind === "multiple-choice" ? validateMultipleChoiceRule(rule) : validateFillBlankRule(rule);

export const validateContentVersionAssociation = (
  actual: ContentVersionId,
  expected: ContentVersionId,
  field = "contentVersion",
): Result<ContentVersionId, DomainError> => {
  const nonEmpty = validateNonEmptyIdentifier(actual, field);
  if (!nonEmpty.ok) return nonEmpty;
  return actual === expected ? success(actual) : failure(field, "must match the associated content version");
};

export const validateSourceRecord = (source: SourceRecord): Result<SourceRecord, DomainError> => {
  const checks = [
    validateNonEmptyIdentifier(source.id, "source.id"),
    validateNonEmptyIdentifier(source.title, "source.title"),
    validateUrl(source.url, "source.url"),
    validateNonEmptyIdentifier(source.versionOrPublicationDate, "source.versionOrPublicationDate"),
    validateDate(source.retrievedAt, "source.retrievedAt"),
    validateNonEmptyIdentifier(source.contentVersion, "source.contentVersion"),
  ];
  const invalid = checks.find((result) => !result.ok);
  return invalid && !invalid.ok ? invalid : success(source);
};

export const validatePracticeProject = (project: PracticeProject): Result<PracticeProject, DomainError> => {
  const textFields: readonly [string, string][] = [
    ["project.id", project.id],
    ["project.title", project.title],
    ["project.objective", project.objective],
    ["project.inputEnvironmentOrSymptom", project.inputEnvironmentOrSymptom],
    ["project.contentVersion", project.contentVersion],
  ];
  for (const [field, value] of textFields) {
    const valid = validateNonEmptyIdentifier(value, field);
    if (!valid.ok) return valid;
  }
  const requiredLists: readonly [string, readonly string[]][] = [
    ["project.requiredArtifactTypes", project.requiredArtifactTypes],
    ["project.verificationCriteria", project.verificationCriteria],
    ["project.safetyRequirements", project.safetyRequirements],
    ["project.rollbackRequirements", project.rollbackRequirements],
  ];
  for (const [field, values] of requiredLists) {
    if (values.length === 0 || values.some((value) => value.trim().length === 0)) {
      return failure(field, "must contain non-empty values");
    }
  }
  return success(project);
};

export const validateIdempotencyKey = (key: IdempotencyKey): Result<IdempotencyKey, DomainError> =>
  validateNonEmptyIdentifier(key, "idempotencyKey") as Result<IdempotencyKey, DomainError>;
