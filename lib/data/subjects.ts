import "server-only";
import type { ClassStatus } from "@/lib/domain/constants";
import { assertNoError } from "@/lib/errors";
import { asRows } from "@/lib/data/rows";
import { requireUser } from "@/lib/supabase/server";

export type SubjectDetail = {
  subject: {
    id: string;
    name: string;
    description: string;
    sortOrder: number;
    archivedAt: string | null;
  };
  topics: { id: string; name: string; description: string; sortOrder: number; archivedAt: string | null }[];
  classes: {
    id: string;
    title: string;
    classNumber: number | null;
    status: ClassStatus;
    description: string;
    sortOrder: number;
    archivedAt: string | null;
    lastStudiedAt: string | null;
    factCount: number;
    mcqCount: number;
    trickCount: number;
    hasNotes: boolean;
    topicNames: string[];
    nextDueAt: string | null;
  }[];
};

export async function listSubjects(includeArchived: boolean) {
  const { supabase } = await requireUser();
  let query = supabase.from("subjects").select("id, name, description, sort_order, archived_at").order("sort_order");
  if (!includeArchived) query = query.is("archived_at", null);
  const { data, error } = await query;
  assertNoError(error);
  return asRows<{ id: string; name: string; description: string; sort_order: number; archived_at: string | null }>(data).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    sortOrder: row.sort_order,
    archivedAt: row.archived_at,
  }));
}

export async function getSubjectDetail(subjectId: string, includeArchived: boolean): Promise<SubjectDetail | null> {
  const { supabase } = await requireUser();
  const subjectResult = await supabase.from("subjects").select("id, name, description, sort_order, archived_at").eq("id", subjectId).maybeSingle();
  assertNoError(subjectResult.error);
  if (!subjectResult.data) return null;

  let classQuery = supabase
    .from("classes")
    .select("id, title, class_number, status, description, sort_order, archived_at, last_studied_at")
    .eq("subject_id", subjectId)
    .order("sort_order");
  if (!includeArchived) classQuery = classQuery.is("archived_at", null);

  let topicQuery = supabase.from("topics").select("id, name, description, sort_order, archived_at").eq("subject_id", subjectId).order("sort_order");
  if (!includeArchived) topicQuery = topicQuery.is("archived_at", null);

  const [topics, classes, counts, links, revisions] = await Promise.all([
    topicQuery,
    classQuery,
    supabase.from("class_study_counts").select("class_id, fact_count, mcq_count, trick_count, note_chars").eq("subject_id", subjectId),
    supabase.from("class_topics").select("class_id, topics(name)"),
    supabase.from("revision_items").select("class_id, next_due_at").is("topic_id", null),
  ]);
  assertNoError(topics.error);
  assertNoError(classes.error);
  assertNoError(counts.error);
  assertNoError(links.error);
  assertNoError(revisions.error);

  const countMap = new Map(asRows<{ class_id: string; fact_count: number; mcq_count: number; trick_count: number; note_chars: number }>(counts.data).map((row) => [row.class_id, row]));
  const dueMap = new Map(
    asRows<{ class_id: string | null; next_due_at: string | null }>(revisions.data)
      .filter((row) => row.class_id)
      .map((row) => [row.class_id as string, row.next_due_at]),
  );
  const topicNames = new Map<string, string[]>();
  for (const link of asRows<{ class_id: string; topics: { name: string } | { name: string }[] | null }>(links.data)) {
    const topic = Array.isArray(link.topics) ? link.topics[0] : link.topics;
    if (!topic) continue;
    topicNames.set(link.class_id, [...(topicNames.get(link.class_id) ?? []), topic.name]);
  }

  return {
    subject: {
      id: subjectResult.data.id,
      name: subjectResult.data.name,
      description: subjectResult.data.description,
      sortOrder: subjectResult.data.sort_order,
      archivedAt: subjectResult.data.archived_at,
    },
    topics: asRows<Record<string, unknown>>(topics.data).map((topic) => ({
      id: String(topic.id),
      name: String(topic.name),
      description: String(topic.description ?? ""),
      sortOrder: Number(topic.sort_order ?? 0),
      archivedAt: topic.archived_at ? String(topic.archived_at) : null,
    })),
    classes: asRows<Record<string, unknown>>(classes.data).map((row) => {
      const count = countMap.get(String(row.id));
      return {
        id: String(row.id),
        title: String(row.title),
        classNumber: row.class_number == null ? null : Number(row.class_number),
        status: String(row.status) as ClassStatus,
        description: String(row.description ?? ""),
        sortOrder: Number(row.sort_order ?? 0),
        archivedAt: row.archived_at ? String(row.archived_at) : null,
        lastStudiedAt: row.last_studied_at ? String(row.last_studied_at) : null,
        factCount: count?.fact_count ?? 0,
        mcqCount: count?.mcq_count ?? 0,
        trickCount: count?.trick_count ?? 0,
        hasNotes: (count?.note_chars ?? 0) > 0,
        topicNames: topicNames.get(String(row.id)) ?? [],
        nextDueAt: dueMap.get(String(row.id)) ?? null,
      };
    }),
  };
}
