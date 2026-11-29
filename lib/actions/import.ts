"use server";

import { MAX_IMPORT_BYTES } from "@/lib/domain/constants";
import { isUuid, snippet } from "@/lib/domain/text";
import { refreshStudy } from "@/lib/data/refresh";
import { asRows } from "@/lib/data/rows";
import type { ImportPreview, ImportTarget } from "@/lib/import/types";
import { assertNoError, DataError } from "@/lib/errors";
import { requireUser } from "@/lib/supabase/server";
import { packHasStudyContent, parseStudyPack, type NormalizedStudyPack } from "@/lib/validation/study-pack";
import { failed, run, succeeded } from "@/lib/actions/run";
import type { ActionState } from "@/lib/actions/state";

const emptyPreview = (subjects: { id: string; name: string }[] = []): ImportPreview => ({
  ok: false,
  errors: [],
  warnings: [],
  normalizations: [],
  subjectName: null,
  classTitle: null,
  classNumber: null,
  targetSubjectName: "",
  targetClassTitle: "",
  factCount: 0,
  trickCount: 0,
  mcqCount: 0,
  topicCount: 0,
  notesPreview: "",
  canReplace: false,
  subjects,
});

export async function previewStudyPack(classId: string, jsonText: string): Promise<ImportPreview> {
  const { supabase } = await requireUser();
  const subjectsResult = await supabase.from("subjects").select("id, name").is("archived_at", null).order("sort_order");
  assertNoError(subjectsResult.error);
  const subjects = asRows<{ id: string; name: string }>(subjectsResult.data);
  if (!isUuid(classId)) return { ...emptyPreview(subjects), errors: [{ path: "class", message: "Open a class before importing." }] };
  if (jsonText.length > MAX_IMPORT_BYTES) {
    return { ...emptyPreview(subjects), errors: [{ path: "file", message: "This JSON file is larger than 2 MB. Split it by class." }] };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    return { ...emptyPreview(subjects), errors: [{ path: "file", message: "This file is not valid JSON." }] };
  }
  const parsed = parseStudyPack(raw);
  const classResult = await supabase.from("classes").select("id, title, class_number, subjects(name)").eq("id", classId).maybeSingle();
  assertNoError(classResult.error);
  if (!classResult.data) return { ...emptyPreview(subjects), errors: [{ path: "class", message: "That class is no longer available." }] };
  const subjectJoin = classResult.data.subjects as { name: string } | { name: string }[] | null;
  const targetSubjectName = (Array.isArray(subjectJoin) ? subjectJoin[0]?.name : subjectJoin?.name) ?? "";

  if (!parsed.ok) {
    return {
      ...emptyPreview(subjects),
      errors: parsed.errors,
      warnings: parsed.warnings,
      targetSubjectName,
      targetClassTitle: classResult.data.title,
    };
  }

  const [facts, mcqs, tricks, files] = await Promise.all([
    supabase.from("facts").select("title, value").eq("class_id", classId),
    supabase.from("mcq_questions").select("question").eq("class_id", classId),
    supabase.from("memory_tricks").select("title").eq("class_id", classId),
    supabase.from("source_files").select("file_name"),
  ]);
  assertNoError(facts.error);
  assertNoError(mcqs.error);
  assertNoError(tricks.error);
  assertNoError(files.error);

  const warnings = [...parsed.warnings];
  if (parsed.pack.subjectName && parsed.pack.subjectName.toLowerCase() !== targetSubjectName.toLowerCase()) {
    warnings.push(`The file names the subject “${parsed.pack.subjectName}”. You are importing into “${targetSubjectName}”.`);
  }
  if (parsed.pack.classTitle && parsed.pack.classTitle.toLowerCase() !== String(classResult.data.title).toLowerCase()) {
    warnings.push(`The file names the class “${parsed.pack.classTitle}”. You are importing into “${classResult.data.title}”.`);
  }
  const factKeys = new Set(asRows<{ title: string; value: string }>(facts.data).map((fact) => `${fact.title.trim().toLowerCase()}::${fact.value.trim().toLowerCase()}`));
  const mcqKeys = new Set(asRows<{ question: string }>(mcqs.data).map((mcq) => mcq.question.trim().toLowerCase()));
  const trickKeys = new Set(asRows<{ title: string }>(tricks.data).map((trick) => trick.title.trim().toLowerCase()));
  const duplicateFacts = parsed.pack.facts.filter((fact) => factKeys.has(`${fact.title.toLowerCase()}::${fact.value.toLowerCase()}`)).length;
  const duplicateMcqs = parsed.pack.mcqs.filter((mcq) => mcqKeys.has(mcq.question.toLowerCase())).length;
  const duplicateTricks = parsed.pack.memoryTricks.filter((trick) => trickKeys.has(trick.title.toLowerCase())).length;
  if (duplicateFacts) warnings.push(`${duplicateFacts} facts look like they are already in this class.`);
  if (duplicateMcqs) warnings.push(`${duplicateMcqs} MCQs look like they are already in this class.`);
  if (duplicateTricks) warnings.push(`${duplicateTricks} memory tricks look like they are already in this class.`);
  const library = new Set(asRows<{ file_name: string }>(files.data).map((file) => file.file_name.toLowerCase()));
  const missingFiles = [...new Set(
    [...parsed.pack.facts, ...parsed.pack.memoryTricks, ...parsed.pack.mcqs]
      .map((item) => item.sourceFileName)
      .filter((name) => name && !library.has(name.toLowerCase())),
  )];
  if (missingFiles.length > 0) {
    warnings.push(`These source files are not in the library yet: ${missingFiles.join(", ")}. The page citations are still saved.`);
  }

  return {
    ok: true,
    errors: [],
    warnings,
    normalizations: parsed.normalizations,
    subjectName: parsed.pack.subjectName,
    classTitle: parsed.pack.classTitle,
    classNumber: parsed.pack.classNumber,
    targetSubjectName,
    targetClassTitle: classResult.data.title,
    factCount: parsed.pack.facts.length,
    trickCount: parsed.pack.memoryTricks.length,
    mcqCount: parsed.pack.mcqs.length,
    topicCount: parsed.pack.topics.length,
    notesPreview: snippet(parsed.pack.notes.quickConceptNotes || parsed.pack.notes.oneMinuteRevision, 280),
    canReplace: packHasStudyContent(parsed.pack),
    subjects,
  };
}

export async function commitStudyPack(input: {
  jsonText: string;
  mode: "merge" | "replace";
  skipDuplicates: boolean;
  target: ImportTarget;
}): Promise<ActionState> {
  return run(async () => {
    if (input.jsonText.length > MAX_IMPORT_BYTES) return failed("This JSON file is larger than 2 MB.");
    let raw: unknown;
    try {
      raw = JSON.parse(input.jsonText);
    } catch {
      return failed("This file is not valid JSON.");
    }
    const parsed = parseStudyPack(raw);
    if (!parsed.ok) return failed(parsed.errors[0]?.message ?? "The study pack could not be imported.");
    if (input.mode === "replace" && input.target.kind !== "class") return failed("Replace only works for an existing class.");
    if (input.mode === "replace" && !packHasStudyContent(parsed.pack)) {
      return failed("Refusing to replace a class with an empty study pack.");
    }

    const { supabase, user } = await requireUser();
    const classId = await resolveClass(supabase, user.id, input.target, parsed.pack);
    const imported = await supabase.rpc("import_study_pack", {
      p_class_id: classId.id,
      p_mode: input.target.kind === "class" ? input.mode : "merge",
      p_skip_duplicates: input.skipDuplicates,
      p_pack: parsed.pack,
    });
    assertNoError(imported.error);
    const summary = imported.data as {
      factsInserted?: number;
      factsSkipped?: number;
      tricksInserted?: number;
      tricksSkipped?: number;
      mcqsInserted?: number;
      mcqsSkipped?: number;
      topicsCreated?: number;
    };
    refreshStudy(classId.subjectId, classId.id);
    const message = `Imported ${summary.factsInserted ?? 0} facts, ${summary.tricksInserted ?? 0} memory tricks, and ${summary.mcqsInserted ?? 0} MCQs. Skipped ${summary.factsSkipped ?? 0} facts, ${summary.tricksSkipped ?? 0} tricks, and ${summary.mcqsSkipped ?? 0} MCQs.`;
    return succeeded(message, `/subjects/${classId.subjectId}/classes/${classId.id}`);
  });
}

async function resolveClass(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"],
  userId: string,
  target: ImportTarget,
  pack: NormalizedStudyPack,
) {
  if (target.kind === "class") {
    if (!isUuid(target.classId)) throw new DataError("That class is no longer available.");
    const found = await supabase.from("classes").select("id, subject_id").eq("id", target.classId).maybeSingle();
    assertNoError(found.error);
    if (!found.data) throw new DataError("That class is no longer available.");
    return { id: found.data.id as string, subjectId: found.data.subject_id as string };
  }

  let subjectId = target.kind === "new-class" ? target.subjectId : "";
  if (target.kind === "new-subject") {
    const name = target.subjectName.trim();
    if (!name) throw new DataError("Enter a subject name.");
    const existing = await supabase.from("subjects").select("id").ilike("name", name).is("archived_at", null).maybeSingle();
    assertNoError(existing.error);
    if (existing.data) {
      subjectId = existing.data.id;
    } else {
      const sort = await supabase.from("subjects").select("sort_order").order("sort_order", { ascending: false }).limit(1);
      assertNoError(sort.error);
      const inserted = await supabase
        .from("subjects")
        .insert({ user_id: userId, name, sort_order: (sort.data?.[0]?.sort_order ?? -1) + 1 })
        .select("id")
        .single();
      assertNoError(inserted.error);
      if (!inserted.data) throw new DataError("The subject could not be created.");
      subjectId = inserted.data.id;
    }
  }
  if (!isUuid(subjectId)) throw new DataError("Choose a subject.");
  const title = target.title.trim() || pack.classTitle || "Imported class";
  const classNumber = target.classNumber ?? pack.classNumber;
  const sort = await supabase.from("classes").select("sort_order").eq("subject_id", subjectId).order("sort_order", { ascending: false }).limit(1);
  assertNoError(sort.error);
  const inserted = await supabase
    .from("classes")
    .insert({
      user_id: userId,
      subject_id: subjectId,
      title,
      class_number: classNumber,
      sort_order: (sort.data?.[0]?.sort_order ?? -1) + 1,
      status: "not_started",
    })
    .select("id")
    .single();
  assertNoError(inserted.error);
  if (!inserted.data) throw new DataError("The class could not be created.");
  return { id: inserted.data.id as string, subjectId };
}
