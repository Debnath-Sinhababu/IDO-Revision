"use server";

import { redirect } from "next/navigation";
import { DEFAULT_QUIZ_SIZE, OPTION_KEYS, QUIZ_MODES, QUIZ_SIZE_OPTIONS, SCORING_MODES, type OptionKey, type QuizMode, type ScoringMode } from "@/lib/domain/constants";
import { parseExamScoring } from "@/lib/validation/settings";
import { isUuid } from "@/lib/domain/text";
import { refreshStudy } from "@/lib/data/refresh";
import { asRows } from "@/lib/data/rows";
import { assertNoError, DataError } from "@/lib/errors";
import { field } from "@/lib/forms";
import { shuffle } from "@/lib/http";
import { scoreQuiz } from "@/lib/quiz/score";
import { requireUser } from "@/lib/supabase/server";
import { failed, run } from "@/lib/actions/run";
import type { ActionState } from "@/lib/actions/state";

export async function startQuiz(_state: ActionState, formData: FormData): Promise<ActionState> {
  return run(async () => {
    const mode = field(formData, "mode") as QuizMode;
    const scoringMode = field(formData, "scoringMode") as ScoringMode;
    const size = Number(field(formData, "size") || DEFAULT_QUIZ_SIZE);
    if (!QUIZ_MODES.includes(mode)) return failed("Choose a quiz mode.");
    if (!SCORING_MODES.includes(scoringMode)) return failed("Choose a scoring mode.");
    if (!QUIZ_SIZE_OPTIONS.includes(size as (typeof QUIZ_SIZE_OPTIONS)[number])) return failed("Choose how many questions to practise.");

    const subjectId = field(formData, "subjectId");
    const classId = field(formData, "classId");
    const topicId = field(formData, "topicId");
    const { supabase, user } = await requireUser();
    let ids = await questionIds(supabase, mode, { subjectId, classId, topicId });
    ids = shuffle(ids).slice(0, size);
    if (ids.length === 0) return failed("No MCQs match this quiz yet.");

    const settings = await supabase.from("user_settings").select("exam_scoring").maybeSingle();
    assertNoError(settings.error);
    void parseExamScoring(settings.data?.exam_scoring);

    const inserted = await supabase
      .from("quiz_sessions")
      .insert({
        user_id: user.id,
        mode,
        scoring_mode: scoringMode,
        subject_id: isUuid(subjectId) ? subjectId : null,
        class_id: isUuid(classId) ? classId : null,
        topic_id: isUuid(topicId) ? topicId : null,
        question_count: ids.length,
        question_ids: ids,
      })
      .select("id")
      .single();
    assertNoError(inserted.error);
    if (!inserted.data) return failed("The quiz could not be started.");
    redirect(`/mcq/session/${inserted.data.id}`);
  });
}

export async function saveQuizProgress(input: { sessionId: string; questionId: string; option: OptionKey | null; index: number }) {
  return run(async () => {
    if (!isUuid(input.sessionId) || !isUuid(input.questionId)) return failed("This quiz is no longer available.");
    if (input.option && !OPTION_KEYS.includes(input.option)) return failed("Choose an option.");
    const { supabase } = await requireUser();
    const session = await supabase.from("quiz_sessions").select("id, draft_answers, submitted_at").eq("id", input.sessionId).maybeSingle();
    assertNoError(session.error);
    if (!session.data || session.data.submitted_at) return failed("This quiz is already submitted.");
    const draft = (session.data.draft_answers ?? {}) as Record<string, string>;
    if (input.option) draft[input.questionId] = input.option;
    const updated = await supabase
      .from("quiz_sessions")
      .update({ draft_answers: draft, current_index: Math.max(0, input.index) })
      .eq("id", input.sessionId);
    assertNoError(updated.error);
    refreshStudy();
    return { status: "success" as const, message: "" };
  });
}

export async function submitQuiz(sessionId: string, current?: { questionId: string; option: OptionKey | null }) {
  return run(async () => {
    if (!isUuid(sessionId)) return failed("This quiz is no longer available.");
    const { supabase, user } = await requireUser();
    const session = await supabase.from("quiz_sessions").select("*").eq("id", sessionId).maybeSingle();
    assertNoError(session.error);
    if (!session.data) return failed("This quiz is no longer available.");
    if (session.data.submitted_at) return failed("This quiz is already submitted.");
    const draft = { ...((session.data.draft_answers ?? {}) as Record<string, string>) };
    if (current?.questionId && current.option && OPTION_KEYS.includes(current.option)) draft[current.questionId] = current.option;
    const ids = (session.data.question_ids ?? []) as string[];
    const questions = ids.length
      ? await supabase.from("mcq_questions").select("id, correct_option").in("id", ids)
      : { data: [], error: null };
    assertNoError(questions.error);
    const byId = new Map(asRows<{ id: string; correct_option: OptionKey }>(questions.data).map((question) => [question.id, question.correct_option]));
    const graded = ids.map((id) => ({
      selected: OPTION_KEYS.includes(draft[id] as OptionKey) ? (draft[id] as OptionKey) : null,
      correct: byId.get(id) ?? "A",
    }));
    const settings = await supabase.from("user_settings").select("exam_scoring").maybeSingle();
    assertNoError(settings.error);
    const exam = parseExamScoring(settings.data?.exam_scoring);
    const score = scoreQuiz(graded, session.data.scoring_mode, exam);
    if (ids.length > 0) {
      const attempts = await supabase.from("quiz_attempts").insert(
        ids.map((id) => ({
          user_id: user.id,
          session_id: sessionId,
          question_id: id,
          selected_option: OPTION_KEYS.includes(draft[id] as OptionKey) ? draft[id] : null,
          is_correct: Boolean(draft[id] && draft[id] === byId.get(id)),
          answered_at: new Date().toISOString(),
        })),
      );
      assertNoError(attempts.error);
    }
    const updated = await supabase
      .from("quiz_sessions")
      .update({
        submitted_at: new Date().toISOString(),
        draft_answers: draft,
        correct_count: score.correct,
        incorrect_count: score.incorrect,
        unanswered_count: score.unanswered,
        score: score.score,
      })
      .eq("id", sessionId);
    assertNoError(updated.error);
    refreshStudy();
    return { status: "success" as const, message: "Quiz submitted." };
  });
}

async function questionIds(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"],
  mode: QuizMode,
  scope: { subjectId: string; classId: string; topicId: string },
) {
  if (mode === "class" && !isUuid(scope.classId)) throw new DataError("Choose a class.");
  if (mode === "topic" && !isUuid(scope.topicId)) throw new DataError("Choose a topic.");
  if (mode === "subject" && !isUuid(scope.subjectId)) throw new DataError("Choose a subject.");

  if (mode === "wrong") {
    const attempts = await supabase.from("quiz_attempts").select("question_id, is_correct").eq("is_correct", false).not("selected_option", "is", null);
    assertNoError(attempts.error);
    return [...new Set(asRows<{ question_id: string }>(attempts.data).map((row) => row.question_id))];
  }

  if (mode === "due") {
    const due = await supabase.from("revision_items").select("class_id, next_due_at").is("topic_id", null).not("next_due_at", "is", null);
    assertNoError(due.error);
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    const classIds = asRows<{ class_id: string | null; next_due_at: string }>(due.data)
      .filter((row) => row.class_id && new Date(row.next_due_at) <= end)
      .map((row) => row.class_id as string);
    if (classIds.length === 0) return [];
    const questions = await supabase.from("mcq_questions").select("id").in("class_id", classIds);
    assertNoError(questions.error);
    return asRows<{ id: string }>(questions.data).map((row) => row.id);
  }

  let query = supabase.from("mcq_questions").select("id");
  if (mode === "class") query = query.eq("class_id", scope.classId);
  if (mode === "topic") query = query.eq("topic_id", scope.topicId);
  if (mode === "subject") query = query.eq("subject_id", scope.subjectId);
  const result = await query;
  assertNoError(result.error);
  return asRows<{ id: string }>(result.data).map((row) => row.id);
}
