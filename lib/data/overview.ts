import "server-only";
import { cache } from "react";
import type { ClassStatus } from "@/lib/domain/constants";
import { parseSchedule } from "@/lib/validation/settings";
import { assertNoError } from "@/lib/errors";
import { requireUser } from "@/lib/supabase/server";
import { asRows } from "@/lib/data/rows";
import { buildRevisionPlan, type ClassSnapshot, type RevisionPlan, type SubjectRef, type TopicSnapshot } from "@/lib/revision/plan";
import { summarizeAttempts, type AttemptSummary } from "@/lib/revision/stats";

export type SubjectRecord = {
  id: string;
  name: string;
  description: string;
  sortOrder: number;
  archivedAt: string | null;
};

export type ClassRecord = {
  id: string;
  subjectId: string;
  title: string;
  classNumber: number | null;
  description: string;
  status: ClassStatus;
  lastStudiedAt: string | null;
  lastOpenedAt: string | null;
  sortOrder: number;
};

type CountRow = {
  class_id: string;
  fact_count: number;
  high_fact_count: number;
  medium_fact_count: number;
  trick_count: number;
  mcq_count: number;
  note_chars: number;
};

type RevisionRow = {
  class_id: string | null;
  first_studied_at: string | null;
  last_revised_at: string | null;
  next_due_at: string | null;
  latest_recall: string | null;
  session_count: number;
};

type LinkRow = {
  class_id: string;
  source_files: { id: string; file_name: string } | { id: string; file_name: string }[] | null;
};

type QuestionRow = {
  id: string;
  class_id: string;
  topic_id: string | null;
  subject_id: string;
};

type AttemptRow = {
  question_id: string;
  is_correct: boolean;
  answered_at: string | null;
  selected_option: string | null;
};

type TopicRow = { id: string; name: string; subject_id: string };

export type Overview = {
  subjects: SubjectRecord[];
  classes: ClassRecord[];
  counts: Map<string, CountRow>;
  plan: RevisionPlan;
  stats: AttemptSummary;
  recentClasses: ClassRecord[];
};

export const getOverview = cache(async (): Promise<Overview> => {
  const { supabase } = await requireUser();
  const [subjectsResult, classesResult, countsResult, revisionResult, linksResult, questionsResult, attemptsResult, topicsResult, settingsResult] =
    await Promise.all([
      supabase.from("subjects").select("id, name, description, sort_order, archived_at").is("archived_at", null).order("sort_order"),
      supabase
        .from("classes")
        .select("id, subject_id, title, class_number, description, status, last_studied_at, last_opened_at, sort_order")
        .is("archived_at", null)
        .order("sort_order"),
      supabase.from("class_study_counts").select("class_id, fact_count, high_fact_count, medium_fact_count, trick_count, mcq_count, note_chars"),
      supabase
        .from("revision_items")
        .select("class_id, first_studied_at, last_revised_at, next_due_at, latest_recall, session_count")
        .is("topic_id", null),
      supabase.from("class_sources").select("class_id, source_files(id, file_name)"),
      supabase.from("mcq_questions").select("id, class_id, topic_id, subject_id"),
      supabase.from("quiz_attempts").select("question_id, is_correct, answered_at, selected_option").not("selected_option", "is", null),
      supabase.from("topics").select("id, name, subject_id").is("archived_at", null).order("sort_order"),
      supabase.from("user_settings").select("revision_schedule").maybeSingle(),
    ]);

  assertNoError(subjectsResult.error);
  assertNoError(classesResult.error);
  assertNoError(countsResult.error);
  assertNoError(revisionResult.error);
  assertNoError(linksResult.error);
  assertNoError(questionsResult.error);
  assertNoError(attemptsResult.error);
  assertNoError(topicsResult.error);
  assertNoError(settingsResult.error);

  const subjects = asRows<SubjectRecord & { sort_order: number; archived_at: string | null; subject_id?: string }>(
    subjectsResult.data,
  ).map(mapSubject);
  const classes = asRows<Record<string, unknown>>(classesResult.data).map(mapClass);
  const counts = new Map(asRows<CountRow>(countsResult.data).map((row) => [row.class_id, row]));
  const revisions = new Map(
    asRows<RevisionRow>(revisionResult.data)
      .filter((row) => row.class_id)
      .map((row) => [row.class_id as string, row]),
  );
  const links = new Map<string, { id: string; fileName: string }[]>();
  for (const row of asRows<LinkRow>(linksResult.data)) {
    const files = fileList(row.source_files);
    if (files.length === 0) continue;
    links.set(row.class_id, [...(links.get(row.class_id) ?? []), ...files]);
  }

  const questions = asRows<QuestionRow>(questionsResult.data);
  const attempts = asRows<AttemptRow>(attemptsResult.data)
    .filter((row) => row.selected_option && row.answered_at)
    .map((row) => ({
      questionId: row.question_id,
      isCorrect: row.is_correct,
      answeredAt: row.answered_at as string,
    }));
  const stats = summarizeAttempts({
    questions: questions.map((question) => ({
      id: question.id,
      classId: question.class_id,
      topicId: question.topic_id,
      subjectId: question.subject_id,
    })),
    attempts,
  });

  const subjectName = new Map(subjects.map((subject) => [subject.id, subject.name]));
  const classTitle = new Map(classes.map((item) => [item.id, item.title]));
  const classByTopic = representativeClasses(questions);

  const snapshots: ClassSnapshot[] = classes.map((item) => {
    const count = counts.get(item.id);
    const revision = revisions.get(item.id);
    const classStats = stats.byClass.get(item.id);
    const hasStudyContent = Boolean(
      count && (count.fact_count + count.trick_count + count.mcq_count > 0 || count.note_chars > 0),
    );
    return {
      classId: item.id,
      classTitle: item.title,
      subjectId: item.subjectId,
      subjectName: subjectName.get(item.subjectId) ?? "Subject",
      hasStudyContent,
      highFactCount: count?.high_fact_count ?? 0,
      mediumFactCount: count?.medium_fact_count ?? 0,
      firstStudiedAt: revision?.first_studied_at ?? null,
      lastRevisedAt: revision?.last_revised_at ?? null,
      nextDueAt: revision?.next_due_at ?? null,
      recentAttempted: classStats?.recentAttempted ?? 0,
      recentCorrect: classStats?.recentCorrect ?? 0,
      repeatedMisses: classStats?.repeatedMisses ?? 0,
      linkedFiles: links.get(item.id) ?? [],
    };
  });

  const topics = asRows<TopicRow>(topicsResult.data);
  const topicSnapshots: TopicSnapshot[] = topics.map((topic) => {
    const topicStats = stats.byTopic.get(topic.id);
    const representative = classByTopic.get(topic.id);
    return {
      topicId: topic.id,
      topicName: topic.name,
      subjectId: topic.subject_id,
      subjectName: subjectName.get(topic.subject_id) ?? "Subject",
      classId: representative ?? null,
      classTitle: representative ? (classTitle.get(representative) ?? null) : null,
      attempted: topicStats?.attempted ?? 0,
      correct: topicStats?.correct ?? 0,
    };
  });

  const subjectRefs: SubjectRef[] = subjects.map((subject) => ({ id: subject.id, name: subject.name }));
  const plan = buildRevisionPlan({
    subjects: subjectRefs,
    classes: snapshots,
    topics: topicSnapshots,
    config: parseSchedule(settingsResult.data?.revision_schedule),
  });

  const recentClasses = [...classes]
    .filter((item) => item.lastOpenedAt)
    .sort((a, b) => (b.lastOpenedAt ?? "").localeCompare(a.lastOpenedAt ?? ""))
    .slice(0, 5);

  return { subjects, classes, counts, plan, stats, recentClasses };
});

function mapSubject(row: { id: string; name: string; description: string; sort_order: number; archived_at: string | null }): SubjectRecord {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    sortOrder: row.sort_order,
    archivedAt: row.archived_at,
  };
}

function mapClass(row: Record<string, unknown>): ClassRecord {
  return {
    id: String(row.id),
    subjectId: String(row.subject_id),
    title: String(row.title),
    classNumber: row.class_number == null ? null : Number(row.class_number),
    description: String(row.description ?? ""),
    status: String(row.status) as ClassStatus,
    lastStudiedAt: row.last_studied_at ? String(row.last_studied_at) : null,
    lastOpenedAt: row.last_opened_at ? String(row.last_opened_at) : null,
    sortOrder: Number(row.sort_order ?? 0),
  };
}

function fileList(value: LinkRow["source_files"]): { id: string; fileName: string }[] {
  const rows = Array.isArray(value) ? value : value ? [value] : [];
  return rows.filter(Boolean).map((file) => ({ id: file.id, fileName: file.file_name }));
}

function representativeClasses(questions: QuestionRow[]): Map<string, string> {
  const counts = new Map<string, Map<string, number>>();
  for (const question of questions) {
    if (!question.topic_id) continue;
    const bucket = counts.get(question.topic_id) ?? new Map<string, number>();
    bucket.set(question.class_id, (bucket.get(question.class_id) ?? 0) + 1);
    counts.set(question.topic_id, bucket);
  }
  const chosen = new Map<string, string>();
  for (const [topicId, bucket] of counts) {
    let bestId = "";
    let bestCount = -1;
    for (const [classId, count] of bucket) {
      if (count > bestCount) {
        bestId = classId;
        bestCount = count;
      }
    }
    if (bestId) chosen.set(topicId, bestId);
  }
  return chosen;
}
