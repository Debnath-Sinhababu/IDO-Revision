import type { ExamScoring } from "@/lib/domain/defaults";
import type { OptionKey, ScoringMode } from "@/lib/domain/constants";

export type GradedAnswer = {
  selected: OptionKey | null;
  correct: OptionKey;
};

export type QuizScore = {
  correct: number;
  incorrect: number;
  unanswered: number;
  total: number;
  score: number;
  accuracy: number | null;
};

export function scoreQuiz(answers: GradedAnswer[], mode: ScoringMode, exam: ExamScoring): QuizScore {
  let correct = 0;
  let incorrect = 0;
  let unanswered = 0;
  for (const answer of answers) {
    if (!answer.selected) unanswered += 1;
    else if (answer.selected === answer.correct) correct += 1;
    else incorrect += 1;
  }
  const attempted = correct + incorrect;
  const score =
    mode === "exam"
      ? correct * exam.correct + incorrect * exam.incorrect + unanswered * exam.unanswered
      : correct;
  return {
    correct,
    incorrect,
    unanswered,
    total: answers.length,
    score,
    accuracy: attempted > 0 ? correct / attempted : null,
  };
}
