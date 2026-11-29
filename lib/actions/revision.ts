"use server";

import { redirect } from "next/navigation";
import { RECALL_RATINGS, type RecallRating } from "@/lib/domain/constants";
import { isUuid } from "@/lib/domain/text";
import { refreshStudy } from "@/lib/data/refresh";
import { asRows } from "@/lib/data/rows";
import { assertNoError } from "@/lib/errors";
import { field } from "@/lib/forms";
import { dueOnDay } from "@/lib/revision/dates";
import { consecutiveEasyCount, nextIntervalDays } from "@/lib/revision/schedule";
import { summarizeAttempts } from "@/lib/revision/stats";
import { requireUser } from "@/lib/supabase/server";
import { parseSchedule } from "@/lib/validation/settings";

export async function recordRecall(formData: FormData) {
  const classId = field(formData, "classId");
  const recall = field(formData, "recall") as RecallRating;
  if (!isUuid(classId) || !RECALL_RATINGS.includes(recall)) return;
  const { supabase } = await requireUser();
  const classResult = await supabase.from("classes").select("id, subject_id").eq("id", classId).maybeSingle();
  assertNoError(classResult.error);
  if (!classResult.data) return;
  const subjectId = classResult.data.subject_id as string;

  const [settings, item, questions, attempts] = await Promise.all([
    supabase.from("user_settings").select("revision_schedule").maybeSingle(),
    supabase.from("revision_items").select("id").eq("class_id", classId).is("topic_id", null).maybeSingle(),
    supabase.from("mcq_questions").select("id").eq("class_id", classId),
    supabase.from("quiz_attempts").select("question_id, is_correct, answered_at, selected_option").not("selected_option", "is", null),
  ]);
  assertNoError(settings.error);
  assertNoError(item.error);
  assertNoError(questions.error);
  assertNoError(attempts.error);

  const historyResult = item.data
    ? await supabase.from("revision_sessions").select("recall_rating").eq("revision_item_id", item.data.id).order("reviewed_at", { ascending: false }).limit(12)
    : { data: [], error: null };
  assertNoError(historyResult.error);
  const history = asRows<{ recall_rating: RecallRating }>(historyResult.data).map((row) => row.recall_rating);
  const questionIds = new Set(asRows<{ id: string }>(questions.data).map((row) => row.id));
  const summary = summarizeAttempts({
    questions: [...questionIds].map((id) => ({ id, classId, topicId: null, subjectId })),
    attempts: asRows<{ question_id: string; is_correct: boolean; answered_at: string | null; selected_option: string | null }>(attempts.data)
      .filter((row) => questionIds.has(row.question_id) && row.answered_at && row.selected_option)
      .map((row) => ({ questionId: row.question_id, isCorrect: row.is_correct, answeredAt: row.answered_at as string })),
  });
  const stats = summary.byClass.get(classId);
  const accuracy = stats && stats.recentAttempted > 0 ? stats.recentCorrect / stats.recentAttempted : null;
  const decision = nextIntervalDays({
    recall,
    consecutiveEasy: consecutiveEasyCount(history, recall),
    recentAccuracy: accuracy,
    repeatedMisses: stats?.repeatedMisses ?? 0,
    config: parseSchedule(settings.data?.revision_schedule),
  });
  const recorded = await supabase.rpc("record_revision", {
    p_class_id: classId,
    p_recall: recall,
    p_interval_days: decision.days,
    p_next_due: dueOnDay(new Date(), decision.days).toISOString(),
    p_notes: "",
  });
  assertNoError(recorded.error);
  refreshStudy(subjectId, classId);
  const next = field(formData, "returnTo");
  const safe = next.startsWith("/subjects/") || next.startsWith("/revision") ? next : `/subjects/${subjectId}/classes/${classId}`;
  redirect(`${safe}${safe.includes("?") ? "&" : "?"}notice=${encodeURIComponent(decision.explanation)}`);
}
