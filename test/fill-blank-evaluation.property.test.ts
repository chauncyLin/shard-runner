import * as fc from "fast-check";
import { evaluateQuestion, ids, type EvaluationResult, type FillBlankQuestion } from "../src/domain/index.js";

const assert = (condition: boolean, message: string): void => {
  if (!condition) throw new Error(message);
};

const feedback = {
  correct: "Correct answer.",
  incorrect: "An answer does not satisfy the rule.",
  incomplete: "Complete every blank.",
  nextLearningAction: "Review the learning unit.",
};

type SubmittedBlank = "accepted" | "synonym" | "incorrect" | "incomplete";

interface GeneratedBlank {
  readonly acceptedAnswer: string;
  readonly synonym: string;
  readonly normalizeCase: boolean;
  readonly normalizeWhitespace: boolean;
  readonly submission: SubmittedBlank;
}

const generatedBlank = (index: number): fc.Arbitrary<GeneratedBlank> =>
  fc.record({
    normalizeCase: fc.boolean(),
    normalizeWhitespace: fc.boolean(),
    submission: fc.constantFrom<SubmittedBlank>("accepted", "synonym", "incorrect", "incomplete"),
  }).map((generated) => ({
    ...generated,
    acceptedAnswer: `accepted-answer-${index}`,
    synonym: `alias-${index}`,
  }));

const decorate = (value: string, blank: GeneratedBlank): string => {
  const withCase = blank.normalizeCase ? value.toUpperCase() : value;
  return blank.normalizeWhitespace ? `  ${withCase}  ` : withCase;
};

const submittedAnswer = (blank: GeneratedBlank): string => {
  switch (blank.submission) {
    case "accepted": return decorate(blank.acceptedAnswer, blank);
    case "synonym": return decorate(blank.synonym, blank);
    case "incorrect": return decorate(`incorrect-answer-${blank.acceptedAnswer}`, blank);
    case "incomplete": return "";
  }
};

const expectedResult = (blanks: readonly GeneratedBlank[]): EvaluationResult =>
  blanks.some((blank) => blank.submission === "incomplete")
    ? "incomplete"
    : blanks.every((blank) => blank.submission === "accepted" || blank.submission === "synonym")
      ? "correct"
      : "incorrect";

const createQuestion = (blanks: readonly [GeneratedBlank, GeneratedBlank, GeneratedBlank]): FillBlankQuestion => ({
  id: ids.question("fill-blank-property"),
  unitId: ids.learningUnit("fill-blank-property-unit"),
  kind: "fill-blank",
  prompt: "Supply each configured answer.",
  answerRule: {
    kind: "fill-blank",
    blanks: blanks.map((blank, index) => ({
      field: `field-${index}`,
      acceptedAnswers: [blank.acceptedAnswer] as const,
      normalizeCase: blank.normalizeCase,
      normalizeWhitespace: blank.normalizeWhitespace,
      synonyms: { [blank.synonym]: blank.acceptedAnswer },
    })) as unknown as FillBlankQuestion["answerRule"]["blanks"],
  },
  feedback,
  contentVersion: ids.contentVersion("fill-blank-property-v1"),
});

/**
 * Property 8: Fill-blank evaluation exactly follows accepted-answer rules.
 * Validates: Requirements 6.7
 */
export const fillBlankEvaluationProperty = (): void => {
  fc.assert(
    fc.property(
      fc.tuple(generatedBlank(0), generatedBlank(1), generatedBlank(2)),
      (blanks) => {
        const question = createQuestion(blanks);
        const answers = Object.fromEntries(blanks.map((blank, index) => [`field-${index}`, submittedAnswer(blank)]));
        const expected = expectedResult(blanks);

        const evaluation = evaluateQuestion(question, { kind: "fill-blank", answers });

        assert(evaluation.ok, "a valid fill-blank rule evaluates successfully");
        if (!evaluation.ok) return;
        assert(evaluation.value.kind === "evaluated", "submissions containing every field produce an evaluation");
        if (evaluation.value.kind !== "evaluated") return;
        assert(evaluation.value.result === expected, "evaluation exactly follows normalized accepted-answer rules");
        assert(evaluation.value.feedback === feedback[expected], "evaluation returns feedback authored for its result");
      },
    ),
    { numRuns: 100 },
  );
};

fillBlankEvaluationProperty();
