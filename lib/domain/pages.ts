export type PageRange = {
  start: number | null;
  end: number | null;
};

export function parsePageRange(input: unknown): { range: PageRange; error?: string } {
  if (input == null || input === "") {
    return { range: { start: null, end: null } };
  }

  if (typeof input === "number") {
    if (!Number.isInteger(input) || input < 1) {
      return {
        range: { start: null, end: null },
        error: "Page must be a positive whole number.",
      };
    }
    return { range: { start: input, end: input } };
  }

  const text = String(input)
    .trim()
    .replace(/^p(?:p|ages?)?\.?\s*/i, "");
  const match = text.match(/^(\d+)\s*(?:[-–—]|to)+\s*(\d+)$/i) ?? text.match(/^(\d+)$/);
  if (!match) {
    return {
      range: { start: null, end: null },
      error: `Could not read page "${String(input)}". Use 4 or 4-6.`,
    };
  }

  const start = Number(match[1]);
  const end = match[2] ? Number(match[2]) : start;
  if (start < 1 || end < 1) {
    return { range: { start: null, end: null }, error: "Page must be a positive whole number." };
  }
  if (end < start) {
    return { range: { start: null, end: null }, error: "Page range ends before it starts." };
  }
  return { range: { start, end } };
}

export function formatPages(start: number | null, end: number | null): string {
  if (!start) return "";
  if (!end || end === start) return `p. ${start}`;
  return `pp. ${start}–${end}`;
}
