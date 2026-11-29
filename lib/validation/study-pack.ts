import { z } from "zod";
import {
  MAX_IMPORT_FACTS,
  MAX_IMPORT_MCQS,
  MAX_IMPORT_TRICKS,
  OPTION_KEYS,
  SCHEMA_VERSION,
  SUGGESTED_FACT_CATEGORIES,
  SUGGESTED_TRICK_TYPES,
  type Confidence,
  type Importance,
  type McqDifficulty,
  type OptionKey,
} from "@/lib/domain/constants";
import { parsePageRange } from "@/lib/domain/pages";

const KEY_ALIASES: Record<string, string> = {
  schema_version: "schemaVersion",
  quick_concept_notes: "quickConceptNotes",
  one_minute_revision: "oneMinuteRevision",
  memory_trick: "memoryTrick",
  trick_type: "trickType",
  fact_titles: "factTitles",
  correct_option: "correctOption",
  file_name: "fileName",
  page_end: "pageEnd",
};

export type ImportIssue = { path: string; message: string };

export type NormalizedFact = {
  title: string;
  value: string;
  category: string;
  year: number | null;
  topic: string;
  importance: Importance;
  confidence: Confidence;
  memoryTrick: string;
  sourceFileName: string;
  pageStart: number | null;
  pageEnd: number | null;
};

export type NormalizedTrick = {
  title: string;
  trickType: string;
  mnemonic: string;
  explanation: string;
  factTitles: string[];
  importance: Importance;
  topic: string;
  sourceFileName: string;
  pageStart: number | null;
  pageEnd: number | null;
};

export type NormalizedMcq = {
  question: string;
  options: { key: OptionKey; text: string }[];
  correctOption: OptionKey;
  explanation: string;
  difficulty: McqDifficulty;
  topic: string;
  tags: string[];
  sourceFileName: string;
  pageStart: number | null;
  pageEnd: number | null;
};

export type NormalizedStudyPack = {
  schemaVersion: typeof SCHEMA_VERSION;
  subjectName: string | null;
  classTitle: string | null;
  classNumber: number | null;
  notes: { quickConceptNotes: string; oneMinuteRevision: string };
  topics: string[];
  facts: NormalizedFact[];
  memoryTricks: NormalizedTrick[];
  mcqs: NormalizedMcq[];
};

export type ParsedStudyPack = {
  ok: true;
  pack: NormalizedStudyPack;
  warnings: string[];
  normalizations: string[];
} | {
  ok: false;
  errors: ImportIssue[];
  warnings: string[];
};

const sourceSchema = z
  .object({
    fileName: z.string().optional(),
    page: z.union([z.number(), z.string()]).optional(),
    pageEnd: z.number().optional(),
    pages: z.string().optional(),
  })
  .partial();

const loosePackSchema = z.object({
  schemaVersion: z.string({ error: 'Add "schemaVersion": "1.0" at the top of the file.' }),
  subject: z.object({ name: z.string().optional() }).partial().optional(),
  class: z
    .object({
      title: z.string().optional(),
      number: z.union([z.number().int(), z.string().regex(/^\d+$/)]).nullable().optional(),
    })
    .partial()
    .optional(),
  topics: z.array(z.union([z.string(), z.object({ name: z.string() })])).optional(),
  notes: z
    .object({
      quickConceptNotes: z.string().optional(),
      oneMinuteRevision: z.string().optional(),
    })
    .partial()
    .optional(),
  facts: z.array(z.record(z.string(), z.unknown())).optional(),
  memoryTricks: z.array(z.record(z.string(), z.unknown())).optional(),
  mcqs: z.array(z.record(z.string(), z.unknown())).optional(),
});

export function parseStudyPack(raw: unknown): ParsedStudyPack {
  const canonical = canonicalize(raw);
  const parsed = loosePackSchema.safeParse(canonical);
  if (!parsed.success) {
    return { ok: false, errors: zodIssues(parsed.error), warnings: [] };
  }

  const errors: ImportIssue[] = [];
  const warnings: string[] = [];
  const normalizations: string[] = [];
  const data = parsed.data;

  if (data.schemaVersion !== SCHEMA_VERSION) {
    errors.push({
      path: "schemaVersion",
      message: `Unsupported schema version "${data.schemaVersion}". This app reads version ${SCHEMA_VERSION}.`,
    });
  }

  const factsInput = data.facts ?? [];
  const tricksInput = data.memoryTricks ?? [];
  const mcqsInput = data.mcqs ?? [];
  if (factsInput.length > MAX_IMPORT_FACTS) {
    errors.push({ path: "facts", message: `This pack has ${factsInput.length} facts. Split it so each file has at most ${MAX_IMPORT_FACTS}.` });
  }
  if (tricksInput.length > MAX_IMPORT_TRICKS) {
    errors.push({ path: "memoryTricks", message: `This pack has ${tricksInput.length} memory tricks. The limit is ${MAX_IMPORT_TRICKS}.` });
  }
  if (mcqsInput.length > MAX_IMPORT_MCQS) {
    errors.push({ path: "mcqs", message: `This pack has ${mcqsInput.length} MCQs. The limit is ${MAX_IMPORT_MCQS}.` });
  }

  const facts: NormalizedFact[] = [];
  factsInput.forEach((fact, index) => {
    const normalized = normalizeFact(fact, index, errors, normalizations);
    if (normalized) facts.push(normalized);
  });

  const memoryTricks: NormalizedTrick[] = [];
  tricksInput.forEach((trick, index) => {
    const normalized = normalizeTrick(trick, index, errors, normalizations);
    if (normalized) memoryTricks.push(normalized);
  });

  const mcqs: NormalizedMcq[] = [];
  mcqsInput.forEach((mcq, index) => {
    const normalized = normalizeMcq(mcq, index, errors, normalizations);
    if (normalized) mcqs.push(normalized);
  });

  const declaredTopics = (data.topics ?? [])
    .map((topic) => (typeof topic === "string" ? topic : topic.name))
    .map((name) => name.trim())
    .filter(Boolean);
  const topics = uniqueNames([
    ...declaredTopics,
    ...facts.map((fact) => fact.topic),
    ...memoryTricks.map((trick) => trick.topic),
    ...mcqs.map((mcq) => mcq.topic),
  ]);

  warnDuplicates(
    facts.map((fact) => `${fact.title.toLowerCase()}::${fact.value.toLowerCase()}`),
    "facts",
    warnings,
  );
  warnDuplicates(
    memoryTricks.map((trick) => trick.title.toLowerCase()),
    "memory tricks",
    warnings,
  );
  warnDuplicates(
    mcqs.map((mcq) => mcq.question.toLowerCase()),
    "MCQs",
    warnings,
  );

  const notes = {
    quickConceptNotes: data.notes?.quickConceptNotes?.trim() ?? "",
    oneMinuteRevision: data.notes?.oneMinuteRevision?.trim() ?? "",
  };
  const hasContent =
    notes.quickConceptNotes.length > 0 ||
    notes.oneMinuteRevision.length > 0 ||
    facts.length > 0 ||
    memoryTricks.length > 0 ||
    mcqs.length > 0;
  if (!hasContent) {
    warnings.push("This file has no notes, facts, memory tricks, or MCQs.");
  }

  if (errors.length > 0) return { ok: false, errors, warnings };

  return {
    ok: true,
    warnings,
    normalizations,
    pack: {
      schemaVersion: SCHEMA_VERSION,
      subjectName: data.subject?.name?.trim() || null,
      classTitle: data.class?.title?.trim() || null,
      classNumber:
        typeof data.class?.number === "string"
          ? Number(data.class.number)
          : (data.class?.number ?? null),
      notes,
      topics,
      facts,
      memoryTricks,
      mcqs,
    },
  };
}

export function packHasStudyContent(pack: NormalizedStudyPack): boolean {
  return (
    pack.notes.quickConceptNotes.length > 0 ||
    pack.notes.oneMinuteRevision.length > 0 ||
    pack.facts.length > 0 ||
    pack.memoryTricks.length > 0 ||
    pack.mcqs.length > 0
  );
}

function normalizeFact(
  fact: Record<string, unknown>,
  index: number,
  errors: ImportIssue[],
  notes: string[],
): NormalizedFact | null {
  const path = `facts[${index}]`;
  const title = text(fact.title);
  const value = text(fact.value);
  if (!title) {
    errors.push({ path: `${path}.title`, message: "Fact title is required." });
    return null;
  }
  const importance = readImportance(fact.importance, `${path}.importance`, errors, notes);
  const confidence = readConfidence(fact.confidence, `${path}.confidence`, errors, notes);
  const pages = readSource(fact.source, `${path}.source`, errors);
  const year = readYear(fact.year, `${path}.year`, errors);
  if (!importance || !confidence || !pages || year === undefined) return null;
  return {
    title,
    value,
    category: canonicalCategory(text(fact.category)),
    year,
    topic: text(fact.topic),
    importance,
    confidence,
    memoryTrick: text(fact.memoryTrick),
    sourceFileName: pages.fileName,
    pageStart: pages.pageStart,
    pageEnd: pages.pageEnd,
  };
}

function normalizeTrick(
  trick: Record<string, unknown>,
  index: number,
  errors: ImportIssue[],
  notes: string[],
): NormalizedTrick | null {
  const path = `memoryTricks[${index}]`;
  const title = text(trick.title);
  if (!title) {
    errors.push({ path: `${path}.title`, message: "Memory trick title is required." });
    return null;
  }
  const importance = readImportance(trick.importance, `${path}.importance`, errors, notes);
  const pages = readSource(trick.source, `${path}.source`, errors);
  const trickType = canonicalTrickType(text(trick.trickType));
  if (!importance || !pages || !trickType) {
    if (!trickType) errors.push({ path: `${path}.trickType`, message: "Trick type must be 40 characters or fewer." });
    return null;
  }
  const factTitles = Array.isArray(trick.factTitles)
    ? trick.factTitles.map((item) => text(item)).filter(Boolean)
    : [];
  return {
    title,
    trickType,
    mnemonic: text(trick.mnemonic),
    explanation: text(trick.explanation),
    factTitles,
    importance,
    topic: text(trick.topic),
    sourceFileName: pages.fileName,
    pageStart: pages.pageStart,
    pageEnd: pages.pageEnd,
  };
}

function normalizeMcq(
  mcq: Record<string, unknown>,
  index: number,
  errors: ImportIssue[],
  notes: string[],
): NormalizedMcq | null {
  const path = `mcqs[${index}]`;
  const question = text(mcq.question);
  if (!question) {
    errors.push({ path: `${path}.question`, message: "MCQ question is required." });
    return null;
  }
  const options = readOptions(mcq.options, path, errors);
  const correct = text(mcq.correctOption).toUpperCase();
  const difficulty = readDifficulty(mcq.difficulty, `${path}.difficulty`, errors, notes);
  const pages = readSource(mcq.source, `${path}.source`, errors);
  if (!options || !difficulty || !pages) return null;
  if (!OPTION_KEYS.includes(correct as OptionKey)) {
    errors.push({ path: `${path}.correctOption`, message: "correctOption must be A, B, C, or D." });
    return null;
  }
  const correctKey = correct as OptionKey;
  if (!options.some((option) => option.key === correctKey && option.text)) {
    errors.push({ path: `${path}.correctOption`, message: `Option ${correctKey} has no text.` });
    return null;
  }
  const tags = Array.isArray(mcq.tags) ? mcq.tags.map((tag) => text(tag)).filter(Boolean).slice(0, 12) : [];
  return {
    question,
    options,
    correctOption: correctKey,
    explanation: text(mcq.explanation),
    difficulty,
    topic: text(mcq.topic),
    tags,
    sourceFileName: pages.fileName,
    pageStart: pages.pageStart,
    pageEnd: pages.pageEnd,
  };
}

function readOptions(value: unknown, path: string, errors: ImportIssue[]): { key: OptionKey; text: string }[] | null {
  if (!Array.isArray(value) || value.length !== 4) {
    errors.push({ path: `${path}.options`, message: "Each MCQ needs exactly four options, A to D." });
    return null;
  }
  const parsed = value.map((option) => {
    const record = option && typeof option === "object" ? (option as Record<string, unknown>) : {};
    return { key: text(record.key).toUpperCase(), text: text(record.text) };
  });
  const keys = parsed.map((option) => option.key);
  const missing = OPTION_KEYS.filter((key) => !keys.includes(key));
  if (missing.length > 0 || new Set(keys).size !== 4) {
    errors.push({ path: `${path}.options`, message: "Option keys must be A, B, C, and D exactly once." });
    return null;
  }
  if (parsed.some((option) => !option.text)) {
    errors.push({ path: `${path}.options`, message: "Every option needs text." });
    return null;
  }
  return OPTION_KEYS.map((key) => {
    const found = parsed.find((option) => option.key === key);
    return { key, text: found?.text ?? "" };
  });
}

function readSource(
  value: unknown,
  path: string,
  errors: ImportIssue[],
): { fileName: string; pageStart: number | null; pageEnd: number | null } | null {
  if (value == null) return { fileName: "", pageStart: null, pageEnd: null };
  const parsed = sourceSchema.safeParse(value);
  if (!parsed.success) {
    errors.push({ path, message: "Source must be an object with fileName and page." });
    return null;
  }
  const pageInput = parsed.data.pages ?? parsed.data.page;
  const page = parsePageRange(pageInput);
  if (page.error) {
    errors.push({ path: `${path}.page`, message: page.error });
    return null;
  }
  let end = page.range.end;
  if (parsed.data.pageEnd != null) {
    if (!Number.isInteger(parsed.data.pageEnd) || parsed.data.pageEnd < 1) {
      errors.push({ path: `${path}.pageEnd`, message: "pageEnd must be a positive whole number." });
      return null;
    }
    end = parsed.data.pageEnd;
    if (page.range.start && end < page.range.start) {
      errors.push({ path: `${path}.pageEnd`, message: "Page range ends before it starts." });
      return null;
    }
  }
  return { fileName: parsed.data.fileName?.trim() ?? "", pageStart: page.range.start, pageEnd: end };
}

function readYear(value: unknown, path: string, errors: ImportIssue[]): number | null | undefined {
  if (value == null || value === "") return null;
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^-?\d+$/.test(value.trim())) return Number(value.trim());
  errors.push({ path, message: "Year must be a whole number." });
  return undefined;
}

function readImportance(value: unknown, path: string, errors: ImportIssue[], notes: string[]): Importance | null {
  const raw = text(value).toLowerCase();
  if (!raw || raw === "medium" || raw === "med") return "medium";
  if (raw === "high") return "high";
  if (raw === "low") return "low";
  if (raw === "normal") {
    notes.push(`${path}: treated "normal" as medium importance.`);
    return "medium";
  }
  errors.push({ path, message: "Importance must be high, medium, or low." });
  return null;
}

function readConfidence(value: unknown, path: string, errors: ImportIssue[], notes: string[]): Confidence | null {
  const raw = text(value).toLowerCase();
  if (!raw || raw === "not_rated" || raw === "not rated" || raw === "unrated") return "not_rated";
  if (raw === "easy") return "easy";
  if (raw === "moderate") return "moderate";
  if (raw === "difficult") return "difficult";
  if (raw === "medium" || raw === "normal") {
    notes.push(`${path}: treated "${raw}" as moderate confidence.`);
    return "moderate";
  }
  if (raw === "hard") {
    notes.push(`${path}: treated "hard" as difficult confidence.`);
    return "difficult";
  }
  errors.push({ path, message: "Confidence must be easy, moderate, difficult, or not rated." });
  return null;
}

function readDifficulty(value: unknown, path: string, errors: ImportIssue[], notes: string[]): McqDifficulty | null {
  const raw = text(value).toLowerCase();
  if (!raw || raw === "medium") return "medium";
  if (raw === "easy") return "easy";
  if (raw === "hard") return "hard";
  if (raw === "moderate" || raw === "normal") {
    notes.push(`${path}: treated "${raw}" as medium difficulty.`);
    return "medium";
  }
  if (raw === "difficult") {
    notes.push(`${path}: treated "difficult" as hard difficulty.`);
    return "hard";
  }
  errors.push({ path, message: "Difficulty must be easy, medium, or hard." });
  return null;
}

function canonicalCategory(value: string): string {
  if (!value) return "Other";
  const match = SUGGESTED_FACT_CATEGORIES.find((category) => category.toLowerCase() === value.toLowerCase());
  if (match) return match;
  return value.slice(0, 60);
}

function canonicalTrickType(value: string): string | null {
  if (!value) return "other";
  const match = SUGGESTED_TRICK_TYPES.find((type) => type === value.toLowerCase());
  if (match) return match;
  if (value.length > 40) return null;
  return value;
}

function uniqueNames(names: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const name of names) {
    const trimmed = name.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

function warnDuplicates(keys: string[], label: string, warnings: string[]): void {
  const seen = new Set<string>();
  let count = 0;
  for (const key of keys) {
    if (!key || key === "::") continue;
    if (seen.has(key)) count += 1;
    seen.add(key);
  }
  if (count > 0) warnings.push(`${count} duplicate ${label} inside this file.`);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : value == null ? "" : String(value).trim();
}

export function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => canonicalize(item));
  if (!value || typeof value !== "object") return value;
  const output: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    output[KEY_ALIASES[key] ?? key] = canonicalize(child);
  }
  return output;
}

function zodIssues(error: z.ZodError): ImportIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.join(".") || "file",
    message: issue.message,
  }));
}
