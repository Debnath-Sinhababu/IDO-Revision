export function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

/** Whole calendar days from the earlier day to the later day, in local time. */
export function calendarDaysBetween(earlier: Date, later: Date): number {
  const ms = startOfDay(later).getTime() - startOfDay(earlier).getTime();
  return Math.round(ms / 86_400_000);
}

/** Due at local midnight, `days` calendar days after `from`. */
export function dueOnDay(from: Date, days: number): Date {
  return addDays(startOfDay(from), days);
}

export type DueBand = "overdue" | "today" | "upcoming" | "later";

/**
 * Upcoming is the next 7 calendar days after today.
 * A missing date is not classified here; the planner treats that separately.
 */
export function classifyDue(nextDueAt: string, now: Date): DueBand {
  const due = new Date(nextDueAt);
  const start = startOfDay(now);
  const tomorrow = addDays(start, 1);
  const upcomingEnd = addDays(start, 8);
  if (due < start) return "overdue";
  if (due < tomorrow) return "today";
  if (due < upcomingEnd) return "upcoming";
  return "later";
}
