/** Attempts inside this window are "recent" for class priority and scheduling. */
export const RECENT_ATTEMPT_WINDOW = 20;

/** A question counts as repeatedly missed after this many incorrect answers. */
export const REPEATED_WRONGS_PER_QUESTION = 2;

export type AttemptFact = {
  questionId: string;
  isCorrect: boolean;
  answeredAt: string;
};

export type QuestionRef = {
  id: string;
  classId: string;
  topicId: string | null;
  subjectId: string;
};

export type ClassAttemptStats = {
  recentAttempted: number;
  recentCorrect: number;
  repeatedMisses: number;
};

export type AttemptSummary = {
  byClass: Map<string, ClassAttemptStats>;
  byTopic: Map<string, { attempted: number; correct: number }>;
  bySubject: Map<string, { attempted: number; correct: number }>;
  recentOverall: { attempted: number; correct: number };
  frequentMisses: { questionId: string; misses: number }[];
};

export function summarizeAttempts(input: {
  questions: QuestionRef[];
  attempts: AttemptFact[];
}): AttemptSummary {
  const questions = new Map(input.questions.map((question) => [question.id, question]));
  const known = input.attempts.filter((attempt) => questions.has(attempt.questionId));
  const byClass = new Map<string, ClassAttemptStats>();
  const byTopic = new Map<string, { attempted: number; correct: number }>();
  const bySubject = new Map<string, { attempted: number; correct: number }>();

  const ensureClass = (classId: string) => {
    const existing = byClass.get(classId);
    if (existing) return existing;
    const created = { recentAttempted: 0, recentCorrect: 0, repeatedMisses: 0 };
    byClass.set(classId, created);
    return created;
  };

  const recent = [...known].sort((a, b) => b.answeredAt.localeCompare(a.answeredAt)).slice(0, RECENT_ATTEMPT_WINDOW);
  const recentOverall = {
    attempted: recent.length,
    correct: recent.filter((attempt) => attempt.isCorrect).length,
  };

  const recentByClass = new Map<string, AttemptFact[]>();
  for (const attempt of [...known].sort((a, b) => b.answeredAt.localeCompare(a.answeredAt))) {
    const question = questions.get(attempt.questionId);
    if (!question) continue;
    const bucket = recentByClass.get(question.classId) ?? [];
    if (bucket.length < RECENT_ATTEMPT_WINDOW) {
      bucket.push(attempt);
      recentByClass.set(question.classId, bucket);
    }
    const topicStats = question.topicId
      ? (byTopic.get(question.topicId) ?? { attempted: 0, correct: 0 })
      : null;
    if (question.topicId && topicStats) {
      topicStats.attempted += 1;
      if (attempt.isCorrect) topicStats.correct += 1;
      byTopic.set(question.topicId, topicStats);
    }
    const subjectStats = bySubject.get(question.subjectId) ?? { attempted: 0, correct: 0 };
    subjectStats.attempted += 1;
    if (attempt.isCorrect) subjectStats.correct += 1;
    bySubject.set(question.subjectId, subjectStats);
  }

  for (const [classId, attempts] of recentByClass) {
    const stats = ensureClass(classId);
    stats.recentAttempted = attempts.length;
    stats.recentCorrect = attempts.filter((attempt) => attempt.isCorrect).length;
  }

  const misses = new Map<string, number>();
  for (const attempt of known) {
    if (attempt.isCorrect) continue;
    misses.set(attempt.questionId, (misses.get(attempt.questionId) ?? 0) + 1);
  }

  const frequentMisses: { questionId: string; misses: number }[] = [];
  for (const [questionId, count] of misses) {
    if (count < REPEATED_WRONGS_PER_QUESTION) continue;
    frequentMisses.push({ questionId, misses: count });
    const question = questions.get(questionId);
    if (!question) continue;
    ensureClass(question.classId).repeatedMisses += 1;
  }
  frequentMisses.sort((a, b) => b.misses - a.misses || a.questionId.localeCompare(b.questionId));

  return { byClass, byTopic, bySubject, recentOverall, frequentMisses };
}
