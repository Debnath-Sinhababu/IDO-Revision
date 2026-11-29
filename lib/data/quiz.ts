import "server-only";
import type { OptionKey, QuizMode, ScoringMode } from "@/lib/domain/constants";
import { assertNoError } from "@/lib/errors";
import { asRows } from "@/lib/data/rows";
import { requireUser } from "@/lib/supabase/server";

export type PlayQuestion = {
  id: string;
  question: string;
  options: { key: OptionKey; text: string }[];
};

export type ReviewQuestion = PlayQuestion & {
  correctOption: OptionKey;
  explanation: string;
  selected: OptionKey | null;
  isCorrect: boolean;
  classTitle: string;
  subjectName: string;
};

export async function getQuizView(sessionId: string) {
  const { supabase } = await requireUser();
  const sessionResult = await supabase.from("quiz_sessions").select("*").eq("id", sessionId).maybeSingle();
  assertNoError(sessionResult.error);
  if (!sessionResult.data) return null;
  const session = sessionResult.data;
  const ids = (session.question_ids ?? []) as string[];
  if (ids.length === 0) {
    return { kind: "empty" as const, session };
  }

  if (session.submitted_at) {
    const [questions, attempts] = await Promise.all([
      supabase.from("mcq_questions").select("id, question, correct_option, explanation, mcq_options(option_key, option_text), classes(title), subjects(name)").in("id", ids),
      supabase.from("quiz_attempts").select("question_id, selected_option, is_correct").eq("session_id", sessionId),
    ]);
    assertNoError(questions.error);
    assertNoError(attempts.error);
    const attemptMap = new Map(asRows<{ question_id: string; selected_option: OptionKey | null; is_correct: boolean }>(attempts.data).map((row) => [row.question_id, row]));
    const byId = new Map(asRows<Record<string, unknown>>(questions.data).map((row) => [String(row.id), row]));
    const review: ReviewQuestion[] = ids.map((id) => {
      const row = byId.get(id);
      const attempt = attemptMap.get(id);
      const classJoin = row?.classes as { title?: string } | { title?: string }[] | null;
      const subjectJoin = row?.subjects as { name?: string } | { name?: string }[] | null;
      const classRow = Array.isArray(classJoin) ? classJoin[0] : classJoin;
      const subjectRow = Array.isArray(subjectJoin) ? subjectJoin[0] : subjectJoin;
      return {
        id,
        question: row ? String(row.question) : "This question was removed.",
        options: optionsOf(row?.mcq_options),
        correctOption: (row?.correct_option as OptionKey) ?? "A",
        explanation: String(row?.explanation ?? ""),
        selected: attempt?.selected_option ?? null,
        isCorrect: attempt?.is_correct ?? false,
        classTitle: classRow?.title ?? "",
        subjectName: subjectRow?.name ?? "",
      };
    });
    return {
      kind: "review" as const,
      session: {
        id: session.id as string,
        mode: session.mode as QuizMode,
        scoringMode: session.scoring_mode as ScoringMode,
        score: Number(session.score),
        correct: session.correct_count as number,
        incorrect: session.incorrect_count as number,
        unanswered: session.unanswered_count as number,
        total: session.question_count as number,
      },
      questions: review,
    };
  }

  const questions = await supabase.from("mcq_questions").select("id, question, mcq_options(option_key, option_text)").in("id", ids);
  assertNoError(questions.error);
  const byId = new Map(asRows<Record<string, unknown>>(questions.data).map((row) => [String(row.id), row]));
  const draft = (session.draft_answers ?? {}) as Record<string, OptionKey>;
  return {
    kind: "play" as const,
    session: {
      id: session.id as string,
      mode: session.mode as QuizMode,
      scoringMode: session.scoring_mode as ScoringMode,
      index: session.current_index as number,
      total: ids.length,
    },
    questions: ids.map((id) => {
      const row = byId.get(id);
      return {
        id,
        question: row ? String(row.question) : "This question was removed.",
        options: optionsOf(row?.mcq_options),
        selected: draft[id] ?? null,
      };
    }),
  };
}

function optionsOf(value: unknown): { key: OptionKey; text: string }[] {
  return asRows<{ option_key: string; option_text: string }>(value)
    .map((option) => ({ key: option.option_key as OptionKey, text: option.option_text }))
    .sort((a, b) => a.key.localeCompare(b.key));
}
