import "server-only";
import { PAGE_SIZE } from "@/lib/domain/constants";
import { escapeIlike, isUuid } from "@/lib/domain/text";
import { assertNoError } from "@/lib/errors";
import { asRows } from "@/lib/data/rows";
import { requireUser } from "@/lib/supabase/server";

export type FactListItem = {
  id: string;
  title: string;
  value: string;
  category: string;
  year: number | null;
  importance: string;
  confidence: string;
  sourceFileName: string;
  pageStart: number | null;
  pageEnd: number | null;
  classId: string;
  subjectId: string;
  classTitle: string;
  subjectName: string;
  topicName: string;
};

export type TrickListItem = {
  id: string;
  title: string;
  trickType: string;
  mnemonic: string;
  explanation: string;
  importance: string;
  classId: string;
  subjectId: string;
  classTitle: string;
  subjectName: string;
  facts: { id: string; title: string; value: string }[];
};

export type SourceListItem = {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  notes: string;
  createdAt: string;
  classes: { id: string; title: string; subjectId: string }[];
};

const FIRST_FILTER = [
  'category.eq."First/Largest/Longest"',
  "category.ilike.*First*",
  "category.ilike.*Largest*",
  "category.ilike.*Longest*",
  "title.ilike.*first in india*",
  "value.ilike.*first in india*",
  "title.ilike.*first in west bengal*",
  "value.ilike.*first in west bengal*",
  "title.ilike.*পশ্চিমবঙ্গ*",
  "value.ilike.*পশ্চিমবঙ্গ*",
  "title.ilike.*largest*",
  "value.ilike.*largest*",
  "title.ilike.*longest*",
  "value.ilike.*longest*",
].join(",");

export async function browseFacts(filters: {
  q: string;
  subjectId: string;
  classId: string;
  importance: string;
  category: string;
  page: number;
}) {
  const { supabase } = await requireUser();
  const from = (filters.page - 1) * PAGE_SIZE;
  let query = supabase
    .from("facts")
    .select(
      "id, title, value, category, year, importance, confidence, source_file_name, page_start, page_end, class_id, subject_id, classes(title), subjects(name), topics(name)",
      { count: "exact" },
    )
    .order("updated_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  if (isUuid(filters.subjectId)) query = query.eq("subject_id", filters.subjectId);
  if (isUuid(filters.classId)) query = query.eq("class_id", filters.classId);
  if (filters.importance) query = query.eq("importance", filters.importance);
  if (filters.category === "first") query = query.or(FIRST_FILTER);
  else if (filters.category) query = query.eq("category", filters.category);
  if (filters.q.length >= 2) {
    const token = escapeIlike(filters.q).replace(/[().*]/g, " ");
    query = query.or(`title.ilike.*${token}*,value.ilike.*${token}*,category.ilike.*${token}*`);
  }
  const result = await query;
  assertNoError(result.error);
  const items = asRows<Record<string, unknown>>(result.data).map(mapFact);
  return { items, total: result.count ?? items.length };
}

export async function browseTricks(filters: { q: string; subjectId: string; classId: string; page: number }) {
  const { supabase } = await requireUser();
  const from = (filters.page - 1) * PAGE_SIZE;
  let query = supabase
    .from("memory_tricks")
    .select(
      "id, title, trick_type, mnemonic, explanation, importance, class_id, subject_id, classes(title), subjects(name), memory_trick_facts(facts(id, title, value))",
      { count: "exact" },
    )
    .order("updated_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  if (isUuid(filters.subjectId)) query = query.eq("subject_id", filters.subjectId);
  if (isUuid(filters.classId)) query = query.eq("class_id", filters.classId);
  if (filters.q.length >= 2) {
    const token = escapeIlike(filters.q).replace(/[().*]/g, " ");
    query = query.or(`title.ilike.*${token}*,mnemonic.ilike.*${token}*,explanation.ilike.*${token}*`);
  }
  const result = await query;
  assertNoError(result.error);
  const items = asRows<Record<string, unknown>>(result.data).map(mapTrick);
  return { items, total: result.count ?? items.length };
}

export async function listTopics() {
  const { supabase } = await requireUser();
  const result = await supabase
    .from("topics")
    .select("id, name, subjects(name)")
    .is("archived_at", null)
    .order("name");
  assertNoError(result.error);
  return asRows<Record<string, unknown>>(result.data).map((row) => ({
    id: String(row.id),
    name: String(row.name),
    subjectName: joinedName(row.subjects),
  }));
}

export async function listSourceFiles() {
  const { supabase } = await requireUser();
  const result = await supabase
    .from("source_files")
    .select("id, file_name, mime_type, size_bytes, notes, created_at, class_sources(classes(id, title, subject_id))")
    .order("created_at", { ascending: false });
  assertNoError(result.error);
  return asRows<Record<string, unknown>>(result.data).map(mapSource);
}

function mapFact(row: Record<string, unknown>): FactListItem {
  return {
    id: String(row.id),
    title: String(row.title ?? ""),
    value: String(row.value ?? ""),
    category: String(row.category ?? ""),
    year: row.year == null ? null : Number(row.year),
    importance: String(row.importance ?? ""),
    confidence: String(row.confidence ?? ""),
    sourceFileName: String(row.source_file_name ?? ""),
    pageStart: row.page_start == null ? null : Number(row.page_start),
    pageEnd: row.page_end == null ? null : Number(row.page_end),
    classId: String(row.class_id),
    subjectId: String(row.subject_id),
    classTitle: joinedName(row.classes, "title"),
    subjectName: joinedName(row.subjects),
    topicName: joinedName(row.topics),
  };
}

function mapTrick(row: Record<string, unknown>): TrickListItem {
  const links = asRows<Record<string, unknown>>(row.memory_trick_facts);
  return {
    id: String(row.id),
    title: String(row.title ?? ""),
    trickType: String(row.trick_type ?? ""),
    mnemonic: String(row.mnemonic ?? ""),
    explanation: String(row.explanation ?? ""),
    importance: String(row.importance ?? ""),
    classId: String(row.class_id),
    subjectId: String(row.subject_id),
    classTitle: joinedName(row.classes, "title"),
    subjectName: joinedName(row.subjects),
    facts: links.flatMap((link) => {
      const fact = link.facts as { id?: string; title?: string; value?: string } | { id?: string; title?: string; value?: string }[] | null;
      const rowFact = Array.isArray(fact) ? fact[0] : fact;
      if (!rowFact?.id) return [];
      return [{ id: rowFact.id, title: rowFact.title ?? "", value: rowFact.value ?? "" }];
    }),
  };
}

function mapSource(row: Record<string, unknown>): SourceListItem {
  const links = asRows<Record<string, unknown>>(row.class_sources);
  const classes = links.flatMap((link) => {
    const classJoin = link.classes as { id?: string; title?: string; subject_id?: string } | { id?: string; title?: string; subject_id?: string }[] | null;
    const item = Array.isArray(classJoin) ? classJoin[0] : classJoin;
    if (!item?.id || !item.subject_id) return [];
    return [{ id: item.id, title: item.title ?? "Class", subjectId: item.subject_id }];
  });
  return {
    id: String(row.id),
    fileName: String(row.file_name ?? ""),
    mimeType: String(row.mime_type ?? ""),
    sizeBytes: Number(row.size_bytes ?? 0),
    notes: String(row.notes ?? ""),
    createdAt: String(row.created_at ?? ""),
    classes,
  };
}

function joinedName(value: unknown, key = "name"): string {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== "object") return "";
  const record = row as Record<string, unknown>;
  return record[key] ? String(record[key]) : "";
}
