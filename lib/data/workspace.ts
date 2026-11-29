import "server-only";
import type { ClassStatus, Confidence, Importance, McqDifficulty, OptionKey } from "@/lib/domain/constants";
import { assertNoError } from "@/lib/errors";
import { asRows } from "@/lib/data/rows";
import { requireUser } from "@/lib/supabase/server";

export type Workspace = {
  subject: { id: string; name: string };
  classItem: {
    id: string;
    title: string;
    classNumber: number | null;
    description: string;
    status: ClassStatus;
    estimatedMinutes: number | null;
    lastStudiedAt: string | null;
    sortOrder: number;
  };
  topics: { id: string; name: string; description: string; sortOrder: number; archivedAt: string | null }[];
  linkedTopicIds: string[];
  notes: { quick: string; sheet: string };
  facts: FactRecord[];
  tricks: TrickRecord[];
  mcqs: McqRecord[];
  sources: SourceLink[];
  library: { id: string; fileName: string }[];
  categories: string[];
  revision: {
    nextDueAt: string | null;
    lastRevisedAt: string | null;
    latestRecall: string | null;
    sessionCount: number;
  } | null;
};

export type FactRecord = {
  id: string;
  title: string;
  value: string;
  category: string;
  year: number | null;
  topicId: string | null;
  importance: Importance;
  confidence: Confidence;
  memoryTrick: string;
  sourceFileId: string | null;
  sourceFileName: string;
  pageStart: number | null;
  pageEnd: number | null;
  updatedAt: string;
};

export type TrickRecord = {
  id: string;
  title: string;
  trickType: string;
  mnemonic: string;
  explanation: string;
  importance: Importance;
  topicId: string | null;
  sourceFileId: string | null;
  sourceFileName: string;
  pageStart: number | null;
  pageEnd: number | null;
  factIds: string[];
  facts: { id: string; title: string; value: string }[];
};

export type McqRecord = {
  id: string;
  question: string;
  correctOption: OptionKey;
  explanation: string;
  difficulty: McqDifficulty;
  topicId: string | null;
  tags: string[];
  sourceFileId: string | null;
  sourceFileName: string;
  pageStart: number | null;
  pageEnd: number | null;
  options: { key: OptionKey; text: string }[];
};

export type SourceLink = {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  notes: string;
  createdAt: string;
  linkNote: string;
};

export async function getWorkspace(classId: string): Promise<Workspace | null> {
  const { supabase } = await requireUser();
  const classResult = await supabase
    .from("classes")
    .select("id, subject_id, title, class_number, description, status, estimated_minutes, last_studied_at, sort_order, subjects(id, name)")
    .eq("id", classId)
    .maybeSingle();
  assertNoError(classResult.error);
  if (!classResult.data) return null;

  const subjectJoin = classResult.data.subjects as { id: string; name: string } | { id: string; name: string }[] | null;
  const subject = Array.isArray(subjectJoin) ? subjectJoin[0] : subjectJoin;
  if (!subject) return null;

  const [topics, links, notes, facts, tricks, mcqs, sources, library, categories, revision] = await Promise.all([
    supabase.from("topics").select("id, name, description, sort_order, archived_at").eq("subject_id", subject.id).order("sort_order"),
    supabase.from("class_topics").select("topic_id").eq("class_id", classId),
    supabase.from("study_notes").select("quick_concept_notes, one_minute_revision").eq("class_id", classId).maybeSingle(),
    supabase.from("facts").select("*").eq("class_id", classId).order("created_at"),
    supabase.from("memory_tricks").select("*, memory_trick_facts(fact_id, facts(id, title, value))").eq("class_id", classId).order("created_at"),
    supabase.from("mcq_questions").select("*, mcq_options(option_key, option_text)").eq("class_id", classId).order("created_at"),
    supabase.from("class_sources").select("note, source_files(id, file_name, mime_type, size_bytes, notes, created_at)").eq("class_id", classId),
    supabase.from("source_files").select("id, file_name").order("file_name"),
    supabase.from("facts").select("category"),
    supabase.from("revision_items").select("next_due_at, last_revised_at, latest_recall, session_count").eq("class_id", classId).is("topic_id", null).maybeSingle(),
  ]);

  for (const result of [topics, links, notes, facts, tricks, mcqs, sources, library, categories, revision]) {
    assertNoError(result.error);
  }

  return {
    subject: { id: subject.id, name: subject.name },
    classItem: {
      id: classResult.data.id,
      title: classResult.data.title,
      classNumber: classResult.data.class_number,
      description: classResult.data.description,
      status: classResult.data.status,
      estimatedMinutes: classResult.data.estimated_minutes,
      lastStudiedAt: classResult.data.last_studied_at,
      sortOrder: classResult.data.sort_order,
    },
    topics: asRows<Record<string, unknown>>(topics.data).map((topic) => ({
      id: String(topic.id),
      name: String(topic.name),
      description: String(topic.description ?? ""),
      sortOrder: Number(topic.sort_order ?? 0),
      archivedAt: topic.archived_at ? String(topic.archived_at) : null,
    })),
    linkedTopicIds: asRows<{ topic_id: string }>(links.data).map((link) => link.topic_id),
    notes: {
      quick: notes.data?.quick_concept_notes ?? "",
      sheet: notes.data?.one_minute_revision ?? "",
    },
    facts: asRows<Record<string, unknown>>(facts.data).map(mapFact),
    tricks: asRows<Record<string, unknown>>(tricks.data).map(mapTrick),
    mcqs: asRows<Record<string, unknown>>(mcqs.data).map(mapMcq),
    sources: asRows<Record<string, unknown>>(sources.data).flatMap(mapSourceLink),
    library: asRows<{ id: string; file_name: string }>(library.data).map((file) => ({
      id: file.id,
      fileName: file.file_name,
    })),
    categories: [...new Set(asRows<{ category: string }>(categories.data).map((row) => row.category).filter(Boolean))].sort(),
    revision: revision.data
      ? {
          nextDueAt: revision.data.next_due_at,
          lastRevisedAt: revision.data.last_revised_at,
          latestRecall: revision.data.latest_recall,
          sessionCount: revision.data.session_count,
        }
      : null,
  };
}

export async function touchClass(classId: string) {
  const { supabase } = await requireUser();
  await supabase.from("classes").update({ last_opened_at: new Date().toISOString() }).eq("id", classId);
}

function mapFact(row: Record<string, unknown>): FactRecord {
  return {
    id: String(row.id),
    title: String(row.title),
    value: String(row.value ?? ""),
    category: String(row.category ?? "Other"),
    year: row.year == null ? null : Number(row.year),
    topicId: row.topic_id ? String(row.topic_id) : null,
    importance: String(row.importance) as Importance,
    confidence: String(row.confidence) as Confidence,
    memoryTrick: String(row.memory_trick ?? ""),
    sourceFileId: row.source_file_id ? String(row.source_file_id) : null,
    sourceFileName: String(row.source_file_name ?? ""),
    pageStart: row.page_start == null ? null : Number(row.page_start),
    pageEnd: row.page_end == null ? null : Number(row.page_end),
    updatedAt: String(row.updated_at ?? ""),
  };
}

function mapTrick(row: Record<string, unknown>): TrickRecord {
  const links = asRows<{ fact_id: string; facts: { id: string; title: string; value: string } | { id: string; title: string; value: string }[] | null }>(
    row.memory_trick_facts,
  );
  const facts = links.flatMap((link) => {
    const fact = Array.isArray(link.facts) ? link.facts[0] : link.facts;
    return fact ? [fact] : [];
  });
  return {
    id: String(row.id),
    title: String(row.title),
    trickType: String(row.trick_type ?? "other"),
    mnemonic: String(row.mnemonic ?? ""),
    explanation: String(row.explanation ?? ""),
    importance: String(row.importance) as Importance,
    topicId: row.topic_id ? String(row.topic_id) : null,
    sourceFileId: row.source_file_id ? String(row.source_file_id) : null,
    sourceFileName: String(row.source_file_name ?? ""),
    pageStart: row.page_start == null ? null : Number(row.page_start),
    pageEnd: row.page_end == null ? null : Number(row.page_end),
    factIds: facts.map((fact) => fact.id),
    facts,
  };
}

function mapMcq(row: Record<string, unknown>): McqRecord {
  const options = asRows<{ option_key: string; option_text: string }>(row.mcq_options)
    .map((option) => ({ key: option.option_key as OptionKey, text: option.option_text }))
    .sort((a, b) => a.key.localeCompare(b.key));
  return {
    id: String(row.id),
    question: String(row.question),
    correctOption: String(row.correct_option) as OptionKey,
    explanation: String(row.explanation ?? ""),
    difficulty: String(row.difficulty) as McqDifficulty,
    topicId: row.topic_id ? String(row.topic_id) : null,
    tags: Array.isArray(row.tags) ? row.tags.map(String) : [],
    sourceFileId: row.source_file_id ? String(row.source_file_id) : null,
    sourceFileName: String(row.source_file_name ?? ""),
    pageStart: row.page_start == null ? null : Number(row.page_start),
    pageEnd: row.page_end == null ? null : Number(row.page_end),
    options,
  };
}

function mapSourceLink(row: Record<string, unknown>): SourceLink[] {
  const file = row.source_files as Record<string, unknown> | Record<string, unknown>[] | null;
  const record = Array.isArray(file) ? file[0] : file;
  if (!record) return [];
  return [
    {
      id: String(record.id),
      fileName: String(record.file_name),
      mimeType: String(record.mime_type),
      sizeBytes: Number(record.size_bytes ?? 0),
      notes: String(record.notes ?? ""),
      createdAt: String(record.created_at ?? ""),
      linkNote: String(row.note ?? ""),
    },
  ];
}
