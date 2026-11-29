import { describe, expect, it } from "vitest";
import { DEFAULT_SCHEDULE } from "@/lib/domain/defaults";
import { buildRevisionPlan, type ClassSnapshot } from "@/lib/revision/plan";

const now = new Date(2026, 10, 26, 9, 0, 0);

function snapshot(overrides: Partial<ClassSnapshot> & Pick<ClassSnapshot, "classId" | "classTitle">): ClassSnapshot {
  return {
    subjectId: "subject-1",
    subjectName: "Environmental Issues, Energy & Renewable Energy",
    hasStudyContent: true,
    highFactCount: 0,
    mediumFactCount: 0,
    firstStudiedAt: "2026-11-01T00:00:00.000Z",
    lastRevisedAt: "2026-11-01T00:00:00.000Z",
    nextDueAt: new Date(2026, 11, 20).toISOString(),
    recentAttempted: 0,
    recentCorrect: 0,
    repeatedMisses: 0,
    linkedFiles: [],
    ...overrides,
  };
}

describe("revision plan", () => {
  it("keeps empty classes out of the revision queue", () => {
    const plan = buildRevisionPlan({
      subjects: [{ id: "subject-1", name: "Environmental Issues, Energy & Renewable Energy" }],
      classes: [
        snapshot({
          classId: "empty",
          classTitle: "Class 01",
          hasStudyContent: false,
          firstStudiedAt: null,
          lastRevisedAt: null,
          nextDueAt: null,
          linkedFiles: [{ id: "pdf", fileName: "unused.pdf" }],
        }),
      ],
      topics: [],
      config: DEFAULT_SCHEDULE,
      now,
    });
    expect(plan.needsContent.map((item) => item.classTitle)).toEqual(["Class 01"]);
    expect(plan.recommended).toBeNull();
    expect(plan.pdfGroups).toEqual([]);
    expect(plan.dueCountsBySubject[0]).toMatchObject({ dueToday: 0, overdue: 0 });
  });

  it("ranks a longer overdue class ahead of one due today", () => {
    const plan = buildRevisionPlan({
      subjects: [{ id: "subject-1", name: "Environmental Issues, Energy & Renewable Energy" }],
      classes: [
        snapshot({
          classId: "today",
          classTitle: "Due today",
          nextDueAt: new Date(2026, 10, 26).toISOString(),
        }),
        snapshot({
          classId: "late",
          classTitle: "Overdue",
          nextDueAt: new Date(2026, 10, 19).toISOString(),
          highFactCount: 2,
        }),
      ],
      topics: [],
      config: DEFAULT_SCHEDULE,
      now,
    });
    expect(plan.recommended?.classId).toBe("late");
    expect(plan.recommended?.reasons.some((reason) => reason.includes("overdue"))).toBe(true);
    expect(plan.recommended?.reasons).toContain("Contains high-priority facts");
    expect(plan.overdue).toHaveLength(1);
    expect(plan.dueToday).toHaveLength(1);
  });

  it("recommends a PDF only for due or weak linked classes", () => {
    const plan = buildRevisionPlan({
      subjects: [{ id: "subject-1", name: "Environmental Issues, Energy & Renewable Energy" }],
      classes: [
        snapshot({
          classId: "due",
          classTitle: "Due class",
          nextDueAt: new Date(2026, 10, 20).toISOString(),
          linkedFiles: [{ id: "due-file", fileName: "due.pdf" }],
        }),
        snapshot({
          classId: "weak",
          classTitle: "Weak class",
          nextDueAt: new Date(2026, 11, 20).toISOString(),
          recentAttempted: 10,
          recentCorrect: 3,
          linkedFiles: [{ id: "weak-file", fileName: "weak.pdf" }],
        }),
        snapshot({
          classId: "fine",
          classTitle: "Fine class",
          nextDueAt: new Date(2026, 11, 20).toISOString(),
          recentAttempted: 10,
          recentCorrect: 10,
          linkedFiles: [{ id: "fine-file", fileName: "fine.pdf" }],
        }),
      ],
      topics: [],
      config: DEFAULT_SCHEDULE,
      now,
    });
    expect(plan.pdfGroups.map((group) => group.fileName).sort()).toEqual(["due.pdf", "weak.pdf"]);
    expect(plan.weakTopics).toEqual([]);
  });

  it("lists a ready pack separately from revision", () => {
    const plan = buildRevisionPlan({
      subjects: [{ id: "subject-1", name: "Industrial Scenario & Industrial Potential" }],
      classes: [
        snapshot({
          classId: "ready",
          classTitle: "Class 04",
          subjectName: "Industrial Scenario & Industrial Potential",
          firstStudiedAt: null,
          lastRevisedAt: null,
          nextDueAt: null,
        }),
      ],
      topics: [
        {
          topicId: "topic-1",
          topicName: "Ecology",
          subjectId: "subject-1",
          subjectName: "Environmental Issues, Energy & Renewable Energy",
          classId: "ready",
          classTitle: "Class 04",
          attempted: 8,
          correct: 3,
        },
      ],
      config: DEFAULT_SCHEDULE,
      now,
    });
    expect(plan.readyToStudy.map((item) => item.classTitle)).toEqual(["Class 04"]);
    expect(plan.recommended).toBeNull();
    expect(plan.weakTopics[0]?.topicName).toBe("Ecology");
    expect(plan.weakTopics[0]?.reasons[0]).toContain("38%");
  });
});
