/**
 * Shared vocabularies.
 *
 * Subjects are database rows. Add one in the app. Do not add a subject here.
 * The only hardcoded subject list is DEFAULT_SUBJECTS, used once on first sign-in.
 *
 * Fact categories and memory-trick types are free text. Add a suggestion below
 * and the forms will offer it. No migration is required.
 *
 * Importance, confidence, class status, recall, and MCQ difficulty are stored
 * as text and checked in SQL. To add a value: add it here, update the CHECK
 * constraint in a new migration, and accept it in lib/validation/study-pack.ts
 * if imports should allow it.
 */

export const APP_NAME = "IDO Study Hub";

/** One library on this Mac. Matches public.current_owner() when nobody is signed in. */
export const LOCAL_OWNER_ID = "00000000-0000-4000-8000-000000000001";

export const CLASS_STATUSES = [
  "not_started",
  "in_progress",
  "study_pack_ready",
  "completed",
] as const;
export type ClassStatus = (typeof CLASS_STATUSES)[number];

export const IMPORTANCE_LEVELS = ["high", "medium", "low"] as const;
export type Importance = (typeof IMPORTANCE_LEVELS)[number];

export const CONFIDENCE_LEVELS = ["easy", "moderate", "difficult", "not_rated"] as const;
export type Confidence = (typeof CONFIDENCE_LEVELS)[number];

export const MCQ_DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type McqDifficulty = (typeof MCQ_DIFFICULTIES)[number];

export const OPTION_KEYS = ["A", "B", "C", "D"] as const;
export type OptionKey = (typeof OPTION_KEYS)[number];

export const RECALL_RATINGS = ["difficult", "moderate", "easy"] as const;
export type RecallRating = (typeof RECALL_RATINGS)[number];

export const QUIZ_MODES = ["class", "topic", "subject", "mixed", "wrong", "due"] as const;
export type QuizMode = (typeof QUIZ_MODES)[number];

export const SCORING_MODES = ["practice", "exam"] as const;
export type ScoringMode = (typeof SCORING_MODES)[number];

export const SUGGESTED_FACT_CATEGORIES = [
  "Year",
  "Person",
  "Act/Law",
  "Number/Percentage",
  "Organisation",
  "Location",
  "First/Largest/Longest",
  "Definition",
  "Other",
] as const;

export const SUGGESTED_TRICK_TYPES = [
  "timeline",
  "acronym",
  "association",
  "story",
  "comparison",
  "other",
] as const;

export const FACT_QUICK_FILTERS = [
  { id: "Year", label: "Years" },
  { id: "Person", label: "Persons" },
  { id: "Act/Law", label: "Acts / laws" },
  { id: "Number/Percentage", label: "Numbers / percentages" },
  { id: "Organisation", label: "Organisations" },
  { id: "Location", label: "Locations" },
  { id: "first", label: "First in India / West Bengal" },
] as const;

export const PAGE_SIZE = 40;
export const SEARCH_MIN_LENGTH = 2;
export const SEARCH_LIMIT_PER_TYPE = 8;
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
export const MAX_IMPORT_FACTS = 2000;
export const MAX_IMPORT_MCQS = 2000;
export const MAX_IMPORT_TRICKS = 500;
export const QUIZ_SIZE_OPTIONS = [5, 10, 20, 40] as const;
export const DEFAULT_QUIZ_SIZE = 10;
export const STORAGE_BUCKET = "ido-study-files";
export const SCHEMA_VERSION = "1.0";

export const ALLOWED_UPLOADS = [
  { mime: "application/pdf", extensions: [".pdf"] },
  { mime: "application/msword", extensions: [".doc"] },
  { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", extensions: [".docx"] },
  { mime: "text/plain", extensions: [".txt"] },
  { mime: "text/markdown", extensions: [".md"] },
] as const;

export const CLASS_STATUS_LABELS: Record<ClassStatus, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  study_pack_ready: "Study pack ready",
  completed: "Completed",
};

export const IMPORTANCE_LABELS: Record<Importance, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

export const CONFIDENCE_LABELS: Record<Confidence, string> = {
  easy: "Easy",
  moderate: "Moderate",
  difficult: "Difficult",
  not_rated: "Not rated",
};

export const DIFFICULTY_LABELS: Record<McqDifficulty, string> = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};

export const RECALL_LABELS: Record<RecallRating, string> = {
  difficult: "Difficult",
  moderate: "Moderate",
  easy: "Easy",
};

export const QUIZ_MODE_LABELS: Record<QuizMode, string> = {
  class: "One class",
  topic: "One topic",
  subject: "One subject",
  mixed: "Mixed, all subjects",
  wrong: "Wrong answers",
  due: "Due revision",
};

export const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", bn: "ড্যাশবোর্ড" },
  { href: "/subjects", label: "Subjects", bn: "বিষয়" },
  { href: "/fact-bank", label: "Fact Bank", bn: "তথ্য" },
  { href: "/memory-tricks", label: "Memory Tricks", bn: "স্মৃতি কৌশল" },
  { href: "/mcq", label: "MCQ Practice", bn: "অনুশীলন" },
  { href: "/revision", label: "Revision", bn: "পুনরাবৃত্তি" },
  { href: "/sources", label: "Source Library", bn: "উৎস" },
  { href: "/settings", label: "Settings", bn: "সেটিংস" },
] as const;
