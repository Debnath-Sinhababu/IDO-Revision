"use server";

import {
  CONFIDENCE_LEVELS,
  IMPORTANCE_LEVELS,
  MCQ_DIFFICULTIES,
  OPTION_KEYS,
  type Confidence,
  type Importance,
  type McqDifficulty,
  type OptionKey,
} from "@/lib/domain/constants";
import { isUuid } from "@/lib/domain/text";
import { refreshStudy } from "@/lib/data/refresh";
import { assertNoError } from "@/lib/errors";
import { checkedValues, field, optionalInt } from "@/lib/forms";
import { requireUser } from "@/lib/supabase/server";
import { failed, run, succeeded } from "@/lib/actions/run";
import type { ActionState } from "@/lib/actions/state";

async function classContext(classId: string) {
  const { supabase, user } = await requireUser();
  const result = await supabase.from("classes").select("id, subject_id").eq("id", classId).maybeSingle();
  assertNoError(result.error);
  if (!result.data) return null;
  return { supabase, user, subjectId: result.data.subject_id as string };
}

async function topicIdFor(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], subjectId: string, classId: string, topicId: string, newTopic: string) {
  if (newTopic) {
    const created = await supabase.rpc("ensure_topic", { p_subject_id: subjectId, p_class_id: classId, p_name: newTopic });
    assertNoError(created.error);
    const row = Array.isArray(created.data) ? created.data[0] : created.data;
    return (row?.out_id as string | undefined) ?? null;
  }
  return isUuid(topicId) ? topicId : null;
}

function pagePair(formData: FormData): { page_start: number | null; page_end: number | null } | { error: string } {
  const startRaw = field(formData, "pageStart");
  const endRaw = field(formData, "pageEnd");
  const start = optionalInt(formData, "pageStart");
  const end = optionalInt(formData, "pageEnd");
  if ((startRaw && start == null) || (endRaw && end == null)) return { error: "Pages must be whole numbers." };
  if (start == null && end == null) return { page_start: null, page_end: null };
  const pageStart = start ?? end;
  const pageEnd = end ?? start;
  if (!pageStart || !pageEnd || pageStart < 1 || pageEnd < pageStart) return { error: "Use a page such as 4, or a range such as 4 and 6." };
  return { page_start: pageStart, page_end: pageEnd };
}

export async function saveQuickNotes(classId: string, markdown: string): Promise<ActionState> {
  return run(async () => {
    const context = await classContext(classId);
    if (!context) return failed("That class is no longer available.");
    const existing = await context.supabase.from("study_notes").select("id").eq("class_id", classId).maybeSingle();
    assertNoError(existing.error);
    const saved = existing.data
      ? await context.supabase.from("study_notes").update({ quick_concept_notes: markdown }).eq("class_id", classId)
      : await context.supabase.from("study_notes").insert({
          user_id: context.user.id,
          class_id: classId,
          quick_concept_notes: markdown,
          one_minute_revision: "",
        });
    assertNoError(saved.error);
    refreshStudy(context.subjectId, classId);
    return succeeded("Saved");
  });
}

export async function saveRevisionSheet(classId: string, markdown: string): Promise<ActionState> {
  return run(async () => {
    const context = await classContext(classId);
    if (!context) return failed("That class is no longer available.");
    const existing = await context.supabase.from("study_notes").select("id").eq("class_id", classId).maybeSingle();
    assertNoError(existing.error);
    const saved = existing.data
      ? await context.supabase.from("study_notes").update({ one_minute_revision: markdown }).eq("class_id", classId)
      : await context.supabase.from("study_notes").insert({
          user_id: context.user.id,
          class_id: classId,
          quick_concept_notes: "",
          one_minute_revision: markdown,
        });
    assertNoError(saved.error);
    refreshStudy(context.subjectId, classId);
    return succeeded("Saved");
  });
}

export async function saveFact(_state: ActionState, formData: FormData): Promise<ActionState> {
  return run(async () => {
    const classId = field(formData, "classId");
    const title = field(formData, "title");
    const context = await classContext(classId);
    if (!context) return failed("That class is no longer available.");
    if (!title) return failed("Enter a fact title.");
    const importance = field(formData, "importance");
    const confidence = field(formData, "confidence");
    if (!IMPORTANCE_LEVELS.includes(importance as Importance)) return failed("Choose an importance.");
    if (!CONFIDENCE_LEVELS.includes(confidence as Confidence)) return failed("Choose a confidence.");
    const pages = pagePair(formData);
    if ("error" in pages) return failed(pages.error);
    const yearRaw = field(formData, "year");
    const year = optionalInt(formData, "year");
    if (yearRaw && year == null) return failed("Year must be a whole number.");
    const topic = await topicIdFor(context.supabase, context.subjectId, classId, field(formData, "topicId"), field(formData, "newTopic"));
    const sourceFileId = isUuid(field(formData, "sourceFileId")) ? field(formData, "sourceFileId") : null;
    const payload = {
      title,
      value: field(formData, "value"),
      category: field(formData, "category") || "Other",
      year,
      topic_id: topic,
      importance,
      confidence,
      memory_trick: field(formData, "memoryTrick"),
      source_file_id: sourceFileId,
      source_file_name: field(formData, "sourceFileName"),
      ...pages,
    };
    const id = field(formData, "id");
    const saved = isUuid(id)
      ? await context.supabase.from("facts").update(payload).eq("id", id)
      : await context.supabase.from("facts").insert({ ...payload, user_id: context.user.id, class_id: classId, subject_id: context.subjectId });
    assertNoError(saved.error);
    refreshStudy(context.subjectId, classId);
    return succeeded(isUuid(id) ? "Fact updated." : "Fact added.");
  });
}

export async function deleteFact(formData: FormData) {
  const id = field(formData, "id");
  const classId = field(formData, "classId");
  if (!isUuid(id)) return;
  const context = await classContext(classId);
  if (!context) return;
  const deleted = await context.supabase.from("facts").delete().eq("id", id);
  assertNoError(deleted.error);
  refreshStudy(context.subjectId, classId);
}

export async function saveTrick(_state: ActionState, formData: FormData): Promise<ActionState> {
  return run(async () => {
    const classId = field(formData, "classId");
    const title = field(formData, "title");
    const context = await classContext(classId);
    if (!context || !title) return failed("Enter a memory trick title.");
    const importance = field(formData, "importance");
    if (!IMPORTANCE_LEVELS.includes(importance as Importance)) return failed("Choose an importance.");
    const pages = pagePair(formData);
    if ("error" in pages) return failed(pages.error);
    const topic = await topicIdFor(context.supabase, context.subjectId, classId, field(formData, "topicId"), field(formData, "newTopic"));
    const payload = {
      title,
      trick_type: field(formData, "trickType") || "other",
      mnemonic: field(formData, "mnemonic"),
      explanation: field(formData, "explanation"),
      importance,
      topic_id: topic,
      source_file_id: isUuid(field(formData, "sourceFileId")) ? field(formData, "sourceFileId") : null,
      source_file_name: field(formData, "sourceFileName"),
      ...pages,
    };
    const id = field(formData, "id");
    const saved = isUuid(id)
      ? await context.supabase.from("memory_tricks").update(payload).eq("id", id).select("id").single()
      : await context.supabase
          .from("memory_tricks")
          .insert({ ...payload, user_id: context.user.id, class_id: classId, subject_id: context.subjectId })
          .select("id")
          .single();
    assertNoError(saved.error);
    if (!saved.data) return failed("The memory trick could not be saved.");
    const trickId = saved.data.id as string;
    const cleared = await context.supabase.from("memory_trick_facts").delete().eq("trick_id", trickId);
    assertNoError(cleared.error);
    const factIds = checkedValues(formData, "factId").filter(isUuid);
    if (factIds.length > 0) {
      const linked = await context.supabase.from("memory_trick_facts").insert(
        factIds.map((factId) => ({ trick_id: trickId, fact_id: factId, user_id: context.user.id })),
      );
      assertNoError(linked.error);
    }
    refreshStudy(context.subjectId, classId);
    return succeeded("Memory trick saved.");
  });
}

export async function deleteTrick(formData: FormData) {
  const id = field(formData, "id");
  const classId = field(formData, "classId");
  if (!isUuid(id)) return;
  const context = await classContext(classId);
  if (!context) return;
  const deleted = await context.supabase.from("memory_tricks").delete().eq("id", id);
  assertNoError(deleted.error);
  refreshStudy(context.subjectId, classId);
}

export async function saveMcq(_state: ActionState, formData: FormData): Promise<ActionState> {
  return run(async () => {
    const classId = field(formData, "classId");
    const question = field(formData, "question");
    const context = await classContext(classId);
    if (!context || !question) return failed("Enter the question.");
    const options = OPTION_KEYS.map((key) => ({ key, text: field(formData, `option${key}`) }));
    if (options.some((option) => !option.text)) return failed("Enter all four options.");
    const correct = field(formData, "correctOption") as OptionKey;
    if (!OPTION_KEYS.includes(correct)) return failed("Choose the correct option.");
    const difficulty = field(formData, "difficulty");
    if (!MCQ_DIFFICULTIES.includes(difficulty as McqDifficulty)) return failed("Choose a difficulty.");
    const pages = pagePair(formData);
    if ("error" in pages) return failed(pages.error);
    const topic = await topicIdFor(context.supabase, context.subjectId, classId, field(formData, "topicId"), field(formData, "newTopic"));
    const tags = field(formData, "tags").split(",").map((tag) => tag.trim()).filter(Boolean).slice(0, 12);
    const payload = {
      question,
      correct_option: correct,
      explanation: field(formData, "explanation"),
      difficulty,
      topic_id: topic,
      tags,
      source_file_id: isUuid(field(formData, "sourceFileId")) ? field(formData, "sourceFileId") : null,
      source_file_name: field(formData, "sourceFileName"),
      ...pages,
    };
    const id = field(formData, "id");
    const saved = isUuid(id)
      ? await context.supabase.from("mcq_questions").update(payload).eq("id", id).select("id").single()
      : await context.supabase
          .from("mcq_questions")
          .insert({ ...payload, user_id: context.user.id, class_id: classId, subject_id: context.subjectId })
          .select("id")
          .single();
    assertNoError(saved.error);
    if (!saved.data) return failed("The MCQ could not be saved.");
    const questionId = saved.data.id as string;
    const cleared = await context.supabase.from("mcq_options").delete().eq("question_id", questionId);
    assertNoError(cleared.error);
    const inserted = await context.supabase.from("mcq_options").insert(
      options.map((option) => ({
        user_id: context.user.id,
        question_id: questionId,
        option_key: option.key,
        option_text: option.text,
      })),
    );
    assertNoError(inserted.error);
    refreshStudy(context.subjectId, classId);
    return succeeded("MCQ saved.");
  });
}

export async function deleteMcq(formData: FormData) {
  const id = field(formData, "id");
  const classId = field(formData, "classId");
  if (!isUuid(id)) return;
  const context = await classContext(classId);
  if (!context) return;
  const deleted = await context.supabase.from("mcq_questions").delete().eq("id", id);
  assertNoError(deleted.error);
  refreshStudy(context.subjectId, classId);
}

export async function linkSource(formData: FormData) {
  const classId = field(formData, "classId");
  const sourceFileId = field(formData, "sourceFileId");
  if (!isUuid(classId) || !isUuid(sourceFileId)) return;
  const context = await classContext(classId);
  if (!context) return;
  const linked = await context.supabase.from("class_sources").upsert(
    { class_id: classId, source_file_id: sourceFileId, user_id: context.user.id, note: field(formData, "note") },
    { onConflict: "class_id,source_file_id" },
  );
  assertNoError(linked.error);
  refreshStudy(context.subjectId, classId);
}

export async function unlinkSource(formData: FormData) {
  const classId = field(formData, "classId");
  const sourceFileId = field(formData, "sourceFileId");
  if (!isUuid(classId) || !isUuid(sourceFileId)) return;
  const context = await classContext(classId);
  if (!context) return;
  const removed = await context.supabase.from("class_sources").delete().eq("class_id", classId).eq("source_file_id", sourceFileId);
  assertNoError(removed.error);
  refreshStudy(context.subjectId, classId);
}
