import type { ScheduleConfig } from "@/lib/domain/defaults";
import { calendarDaysBetween, classifyDue, type DueBand } from "@/lib/revision/dates";

/**
 * Priority weights. The revision page explains these in plain language.
 * Due and overdue classes are recommended ahead of a weak class that is not due.
 */
export const PRIORITY_WEIGHTS = {
  overdueDay: 4,
  overdueCap: 40,
  dueToday: 16,
  quizCap: 25,
  quizMinAttempts: 3,
  importanceHigh: 15,
  importanceMedium: 8,
  stalenessDivisor: 3,
  stalenessCap: 10,
  stalenessReasonDays: 7,
  repeatedMissEach: 3,
  repeatedMissCap: 10,
  topicMinAttempts: 4,
} as const;

export type LinkedFile = { id: string; fileName: string };

export type ClassSnapshot = {
  classId: string;
  classTitle: string;
  subjectId: string;
  subjectName: string;
  hasStudyContent: boolean;
  highFactCount: number;
  mediumFactCount: number;
  firstStudiedAt: string | null;
  lastRevisedAt: string | null;
  nextDueAt: string | null;
  recentAttempted: number;
  recentCorrect: number;
  repeatedMisses: number;
  linkedFiles: LinkedFile[];
};

export type TopicSnapshot = {
  topicId: string;
  topicName: string;
  subjectId: string;
  subjectName: string;
  classId: string | null;
  classTitle: string | null;
  attempted: number;
  correct: number;
};

export type SubjectRef = { id: string; name: string };

export type RankedRevision = {
  classId: string;
  classTitle: string;
  subjectId: string;
  subjectName: string;
  score: number;
  reasons: string[];
  band: DueBand | "ready";
  nextDueAt: string | null;
  overdueDays: number;
  linkedFiles: LinkedFile[];
  recentAccuracy: number | null;
  isWeak: boolean;
};

export type WeakTopic = TopicSnapshot & {
  accuracy: number;
  reasons: string[];
};

export type ContentGap = {
  classId: string;
  classTitle: string;
  subjectId: string;
  subjectName: string;
};

export type PdfRecommendation = {
  fileId: string;
  fileName: string;
  subjectNames: string[];
  classCount: number;
  topReason: string;
  score: number;
  classId: string;
  classTitle: string;
};

export type RevisionPlan = {
  dueToday: RankedRevision[];
  overdue: RankedRevision[];
  upcoming: RankedRevision[];
  readyToStudy: RankedRevision[];
  needsContent: ContentGap[];
  weakTopics: WeakTopic[];
  recommended: RankedRevision | null;
  dueCountsBySubject: {
    subjectId: string;
    subjectName: string;
    dueToday: number;
    overdue: number;
  }[];
  pdfGroups: PdfRecommendation[];
};

export function buildRevisionPlan(input: {
  subjects: SubjectRef[];
  classes: ClassSnapshot[];
  topics: TopicSnapshot[];
  config: ScheduleConfig;
  now?: Date;
}): RevisionPlan {
  const now = input.now ?? new Date();
  const ranked: RankedRevision[] = [];
  const readyToStudy: RankedRevision[] = [];
  const needsContent: ContentGap[] = [];

  for (const snapshot of input.classes) {
    if (!snapshot.hasStudyContent) {
      needsContent.push({
        classId: snapshot.classId,
        classTitle: snapshot.classTitle,
        subjectId: snapshot.subjectId,
        subjectName: snapshot.subjectName,
      });
      continue;
    }

    if (!snapshot.firstStudiedAt) {
      readyToStudy.push(readyItem(snapshot));
      continue;
    }

    const band: DueBand = snapshot.nextDueAt ? classifyDue(snapshot.nextDueAt, now) : "today";
    ranked.push(scoreClass(snapshot, band, now, input.config));
  }

  ranked.sort(byRank);
  readyToStudy.sort(byTitle);
  needsContent.sort((a, b) => a.classTitle.localeCompare(b.classTitle) || a.subjectName.localeCompare(b.subjectName));

  const weakTopics = input.topics
    .map((topic) => {
      if (topic.attempted < PRIORITY_WEIGHTS.topicMinAttempts) return null;
      const accuracy = topic.correct / topic.attempted;
      if (accuracy * 100 >= input.config.lowAccuracyPercent) return null;
      return {
        ...topic,
        accuracy,
        reasons: [`Quiz accuracy: ${Math.round(accuracy * 100)}%`],
      };
    })
    .filter((topic): topic is WeakTopic => Boolean(topic))
    .sort((a, b) => a.accuracy - b.accuracy || a.topicName.localeCompare(b.topicName));

  const dueCountsBySubject = input.subjects.map((subject) => {
    const items = ranked.filter((item) => item.subjectId === subject.id);
    return {
      subjectId: subject.id,
      subjectName: subject.name,
      dueToday: items.filter((item) => item.band === "today").length,
      overdue: items.filter((item) => item.band === "overdue").length,
    };
  });

  return {
    dueToday: ranked.filter((item) => item.band === "today"),
    overdue: ranked.filter((item) => item.band === "overdue"),
    upcoming: ranked.filter((item) => item.band === "upcoming"),
    readyToStudy,
    needsContent,
    weakTopics,
    recommended: pickRecommended(ranked),
    dueCountsBySubject,
    pdfGroups: groupPdfs(ranked),
  };
}

export function explainPriorityRules(): string[] {
  const weights = PRIORITY_WEIGHTS;
  return [
    `Each overdue day adds ${weights.overdueDay} points, up to ${weights.overdueCap}. Due today adds ${weights.dueToday}.`,
    `Weak recent quizzes add up to ${weights.quizCap} points after at least ${weights.quizMinAttempts} answers. Recent means the last attempts for that class.`,
    `High-priority facts add ${weights.importanceHigh} points. Medium-priority facts add ${weights.importanceMedium} when there is no high-priority fact.`,
    `Time since the last revision adds up to ${weights.stalenessCap} points. A class not revised for ${weights.stalenessReasonDays} days says so in the reasons.`,
    `Each question missed more than once adds ${weights.repeatedMissEach} points, up to ${weights.repeatedMissCap}.`,
    "The recommended item is the highest-scoring class that is overdue or due today. If nothing is due, a weak class or the next upcoming class is shown instead.",
    "A class with no notes, facts, tricks, or MCQs is listed as needing study content. It is not treated as revision.",
    "A PDF is listed only when a linked class is due, overdue, or weak in recent quizzes.",
  ];
}

function scoreClass(snapshot: ClassSnapshot, band: DueBand, now: Date, config: ScheduleConfig): RankedRevision {
  const reasons: string[] = [];
  let score = 0;
  const accuracy = snapshot.recentAttempted > 0 ? snapshot.recentCorrect / snapshot.recentAttempted : null;
  const isWeak =
    snapshot.recentAttempted >= PRIORITY_WEIGHTS.quizMinAttempts &&
    accuracy !== null &&
    accuracy * 100 < config.lowAccuracyPercent;
  let overdueDays = 0;

  if (band === "overdue" && snapshot.nextDueAt) {
    overdueDays = Math.max(1, calendarDaysBetween(new Date(snapshot.nextDueAt), now));
    score += Math.min(PRIORITY_WEIGHTS.overdueCap, overdueDays * PRIORITY_WEIGHTS.overdueDay);
    reasons.push(`${overdueDays} day${overdueDays === 1 ? "" : "s"} overdue`);
  } else if (band === "today") {
    score += PRIORITY_WEIGHTS.dueToday;
    reasons.push(snapshot.nextDueAt ? "Due today" : "No next review date set");
  }

  if (snapshot.recentAttempted >= PRIORITY_WEIGHTS.quizMinAttempts && accuracy !== null) {
    const points = Math.min(PRIORITY_WEIGHTS.quizCap, Math.round((1 - accuracy) * PRIORITY_WEIGHTS.quizCap));
    if (points > 0) {
      score += points;
      reasons.push(`Recent quiz accuracy: ${Math.round(accuracy * 100)}%`);
    }
  }

  if (snapshot.highFactCount > 0) {
    score += PRIORITY_WEIGHTS.importanceHigh;
    reasons.push("Contains high-priority facts");
  } else if (snapshot.mediumFactCount > 0) {
    score += PRIORITY_WEIGHTS.importanceMedium;
    reasons.push("Contains medium-priority facts");
  }

  const since = snapshot.lastRevisedAt ?? snapshot.firstStudiedAt;
  if (since) {
    const days = Math.max(0, calendarDaysBetween(new Date(since), now));
    score += Math.min(PRIORITY_WEIGHTS.stalenessCap, Math.floor(days / PRIORITY_WEIGHTS.stalenessDivisor));
    if (days >= PRIORITY_WEIGHTS.stalenessReasonDays) {
      reasons.push(`Not revised for ${days} days`);
    }
  }

  if (snapshot.repeatedMisses > 0) {
    score += Math.min(
      PRIORITY_WEIGHTS.repeatedMissCap,
      snapshot.repeatedMisses * PRIORITY_WEIGHTS.repeatedMissEach,
    );
    reasons.push(
      `${snapshot.repeatedMisses} question${snapshot.repeatedMisses === 1 ? "" : "s"} repeatedly answered incorrectly`,
    );
  }

  return {
    classId: snapshot.classId,
    classTitle: snapshot.classTitle,
    subjectId: snapshot.subjectId,
    subjectName: snapshot.subjectName,
    score: Math.min(100, score),
    reasons,
    band,
    nextDueAt: snapshot.nextDueAt,
    overdueDays,
    linkedFiles: snapshot.linkedFiles,
    recentAccuracy: accuracy,
    isWeak,
  };
}

function readyItem(snapshot: ClassSnapshot): RankedRevision {
  return {
    classId: snapshot.classId,
    classTitle: snapshot.classTitle,
    subjectId: snapshot.subjectId,
    subjectName: snapshot.subjectName,
    score: 0,
    reasons: ["Study pack is ready"],
    band: "ready",
    nextDueAt: null,
    overdueDays: 0,
    linkedFiles: snapshot.linkedFiles,
    recentAccuracy: null,
    isWeak: false,
  };
}

function pickRecommended(items: RankedRevision[]): RankedRevision | null {
  const due = items.filter((item) => item.band === "overdue" || item.band === "today").sort(byRank);
  if (due[0]) return due[0];
  const weak = items.filter((item) => item.isWeak).sort(byRank);
  if (weak[0]) return weak[0];
  const upcoming = items.filter((item) => item.band === "upcoming").sort(byRank);
  return upcoming[0] ?? null;
}

function groupPdfs(items: RankedRevision[]): PdfRecommendation[] {
  const groups = new Map<string, PdfRecommendation>();
  for (const item of items) {
    const attention = item.band === "overdue" || item.band === "today" || item.isWeak;
    if (!attention) continue;
    for (const file of item.linkedFiles) {
      const existing = groups.get(file.id);
      if (!existing) {
        groups.set(file.id, {
          fileId: file.id,
          fileName: file.fileName,
          subjectNames: [item.subjectName],
          classCount: 1,
          topReason: item.reasons[0] ?? "Linked study content needs attention",
          score: item.score,
          classId: item.classId,
          classTitle: item.classTitle,
        });
        continue;
      }
      existing.classCount += 1;
      if (!existing.subjectNames.includes(item.subjectName)) existing.subjectNames.push(item.subjectName);
      if (item.score > existing.score) {
        existing.score = item.score;
        existing.topReason = item.reasons[0] ?? existing.topReason;
        existing.classId = item.classId;
        existing.classTitle = item.classTitle;
      }
    }
  }
  return [...groups.values()].sort((a, b) => b.score - a.score || a.fileName.localeCompare(b.fileName));
}

function byRank(a: RankedRevision, b: RankedRevision): number {
  if (b.score !== a.score) return b.score - a.score;
  if (b.overdueDays !== a.overdueDays) return b.overdueDays - a.overdueDays;
  return a.classTitle.localeCompare(b.classTitle);
}

function byTitle(a: RankedRevision, b: RankedRevision): number {
  return a.classTitle.localeCompare(b.classTitle) || a.subjectName.localeCompare(b.subjectName);
}
