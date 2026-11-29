const BENGALI_RANGE = "\\u0980-\\u09FF";

export function classLabel(title: string, classNumber: number | null): string {
  if (classNumber == null) return title;
  const number = String(classNumber).padStart(2, "0");
  return `${number} · ${title}`;
}

export function fileSlug(value: string): string {
  const slug = value
    .normalize("NFKD")
    .replace(new RegExp(`[^\\w${BENGALI_RANGE}-]+`, "g"), "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return slug || "export";
}

export function safeFileName(name: string): string {
  const base = name.split(/[/\\]/).pop() ?? "file";
  const cleaned = base.replace(new RegExp(`[^\\w.${BENGALI_RANGE} ()-]+`, "g"), "_").slice(0, 120);
  return cleaned || "file";
}

export function escapeIlike(value: string): string {
  return value.replace(/[%_\\]/g, "\\$&").replace(/,/g, " ");
}

export function snippet(value: string, length = 140): string {
  const flat = value.replace(/\s+/g, " ").trim();
  if (flat.length <= length) return flat;
  return `${flat.slice(0, length - 1)}…`;
}

export function formatWhen(iso: string | null, withTime = false): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
  }).format(date);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatScore(score: number): string {
  return Number.isInteger(score) ? String(score) : score.toFixed(2);
}

export function formatPercent(value: number | null): string {
  if (value == null) return "—";
  return `${Math.round(value * 100)}%`;
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function firstParam(value: string | string[] | undefined): string {
  const found = Array.isArray(value) ? value[0] : value;
  return found?.trim() ?? "";
}

export function pageNumber(value: string | string[] | undefined): number {
  const parsed = Number(firstParam(value) || "1");
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.floor(parsed);
}
