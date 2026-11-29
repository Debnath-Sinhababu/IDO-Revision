import "server-only";
import { SEARCH_LIMIT_PER_TYPE, SEARCH_MIN_LENGTH } from "@/lib/domain/constants";
import { escapeIlike, snippet } from "@/lib/domain/text";
import { assertNoError } from "@/lib/errors";
import { asRows } from "@/lib/data/rows";
import { requireUser } from "@/lib/supabase/server";
import type { SearchHit } from "@/lib/search/types";

export type { SearchHit };

export async function searchLibrary(rawQuery: string): Promise<SearchHit[]> {
  const query = rawQuery.trim();
  if (query.length < SEARCH_MIN_LENGTH) return [];
  const token = escapeIlike(query).replace(/[().*]/g, "").trim();
  if (token.length < SEARCH_MIN_LENGTH) return [];
  const pattern = `%${token}%`;
  const star = `*${token}*`;
  const { supabase } = await requireUser();

  const [subjects, classes, topics, notes, facts, tricks, mcqs, sources] = await Promise.all([
    supabase.from("subjects").select("id, name, description").ilike("name", pattern).limit(SEARCH_LIMIT_PER_TYPE),
    supabase.from("classes").select("id, title, description, subject_id, subjects(name)").ilike("title", pattern).is("archived_at", null).limit(SEARCH_LIMIT_PER_TYPE),
    supabase.from("topics").select("id, name, subject_id, subjects(name)").ilike("name", pattern).is("archived_at", null).limit(SEARCH_LIMIT_PER_TYPE),
    supabase.from("study_notes").select("class_id, quick_concept_notes, one_minute_revision, classes(title, subject_id, subjects(name))").or(`quick_concept_notes.ilike.${star},one_minute_revision.ilike.${star}`).limit(SEARCH_LIMIT_PER_TYPE),
    supabase.from("facts").select("id, title, value, class_id, classes(title, subject_id, subjects(name))").or(`title.ilike.${star},value.ilike.${star}`).limit(SEARCH_LIMIT_PER_TYPE),
    supabase.from("memory_tricks").select("id, title, mnemonic, class_id, classes(title, subject_id, subjects(name))").or(`title.ilike.${star},mnemonic.ilike.${star},explanation.ilike.${star}`).limit(SEARCH_LIMIT_PER_TYPE),
    supabase.from("mcq_questions").select("id, question, class_id, classes(title, subject_id, subjects(name))").ilike("question", pattern).limit(SEARCH_LIMIT_PER_TYPE),
    supabase.from("source_files").select("id, file_name, notes").or(`file_name.ilike.${star},notes.ilike.${star}`).limit(SEARCH_LIMIT_PER_TYPE),
  ]);

  for (const result of [subjects, classes, topics, notes, facts, tricks, mcqs, sources]) assertNoError(result.error);

  const hits: SearchHit[] = [];
  for (const row of asRows<{ id: string; name: string; description: string }>(subjects.data)) {
    hits.push({ type: "Subject", id: row.id, title: row.name, snippet: snippet(row.description), href: `/subjects/${row.id}`, context: "Subject" });
  }
  for (const row of asRows<Record<string, unknown>>(classes.data)) {
    const subject = nestedName(row.subjects);
    hits.push({
      type: "Class",
      id: String(row.id),
      title: String(row.title),
      snippet: snippet(String(row.description ?? "")),
      href: `/subjects/${String(row.subject_id)}/classes/${String(row.id)}`,
      context: subject,
    });
  }
  for (const row of asRows<Record<string, unknown>>(topics.data)) {
    hits.push({
      type: "Topic",
      id: String(row.id),
      title: String(row.name),
      snippet: "",
      href: `/subjects/${String(row.subject_id)}`,
      context: nestedName(row.subjects),
    });
  }
  for (const row of asRows<Record<string, unknown>>(notes.data)) {
    const classInfo = classContext(row.classes);
    const text = `${String(row.quick_concept_notes ?? "")} ${String(row.one_minute_revision ?? "")}`;
    hits.push({
      type: "Notes",
      id: String(row.class_id),
      title: classInfo.title,
      snippet: snippet(text),
      href: `/subjects/${classInfo.subjectId}/classes/${String(row.class_id)}?tab=notes`,
      context: classInfo.subjectName,
    });
  }
  for (const row of asRows<Record<string, unknown>>(facts.data)) {
    const classInfo = classContext(row.classes);
    hits.push({
      type: "Fact",
      id: String(row.id),
      title: String(row.title),
      snippet: snippet(String(row.value ?? "")),
      href: `/subjects/${classInfo.subjectId}/classes/${String(row.class_id)}?tab=facts`,
      context: `${classInfo.subjectName} · ${classInfo.title}`,
    });
  }
  for (const row of asRows<Record<string, unknown>>(tricks.data)) {
    const classInfo = classContext(row.classes);
    hits.push({
      type: "Memory trick",
      id: String(row.id),
      title: String(row.title),
      snippet: snippet(String(row.mnemonic ?? "")),
      href: `/subjects/${classInfo.subjectId}/classes/${String(row.class_id)}?tab=tricks`,
      context: `${classInfo.subjectName} · ${classInfo.title}`,
    });
  }
  for (const row of asRows<Record<string, unknown>>(mcqs.data)) {
    const classInfo = classContext(row.classes);
    hits.push({
      type: "MCQ",
      id: String(row.id),
      title: snippet(String(row.question), 90),
      snippet: "",
      href: `/subjects/${classInfo.subjectId}/classes/${String(row.class_id)}?tab=mcqs`,
      context: `${classInfo.subjectName} · ${classInfo.title}`,
    });
  }
  for (const row of asRows<{ id: string; file_name: string; notes: string }>(sources.data)) {
    hits.push({
      type: "Source",
      id: row.id,
      title: row.file_name,
      snippet: snippet(row.notes),
      href: `/sources`,
      context: "Source library",
    });
  }
  return hits;
}

function nestedName(value: unknown): string {
  const row = Array.isArray(value) ? value[0] : value;
  if (row && typeof row === "object" && "name" in row) return String(row.name);
  return "";
}

function classContext(value: unknown): { title: string; subjectId: string; subjectName: string } {
  const row = (Array.isArray(value) ? value[0] : value) as { title?: string; subject_id?: string; subjects?: unknown } | null;
  return {
    title: row?.title ?? "Class",
    subjectId: row?.subject_id ?? "",
    subjectName: nestedName(row?.subjects),
  };
}
