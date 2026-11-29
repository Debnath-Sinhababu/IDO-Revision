import { describe, expect, it } from "vitest";
import { summarizeAttempts } from "@/lib/revision/stats";

describe("attempt summary", () => {
  it("uses the latest attempts per class and counts repeated misses", () => {
    const questions = [
      { id: "q1", classId: "class-1", topicId: "topic-1", subjectId: "subject-1" },
      { id: "q2", classId: "class-1", topicId: "topic-1", subjectId: "subject-1" },
    ];
    const attempts = [
      { questionId: "q1", isCorrect: false, answeredAt: "2026-11-01T00:00:00.000Z" },
      { questionId: "q1", isCorrect: false, answeredAt: "2026-11-02T00:00:00.000Z" },
      { questionId: "q2", isCorrect: true, answeredAt: "2026-11-03T00:00:00.000Z" },
    ];
    const summary = summarizeAttempts({ questions, attempts });
    expect(summary.byClass.get("class-1")).toMatchObject({
      recentAttempted: 3,
      recentCorrect: 1,
      repeatedMisses: 1,
    });
    expect(summary.byTopic.get("topic-1")).toEqual({ attempted: 3, correct: 1 });
    expect(summary.frequentMisses[0]).toEqual({ questionId: "q1", misses: 2 });
  });
});
