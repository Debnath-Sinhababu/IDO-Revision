import { describe, expect, it } from "vitest";
import { DEFAULT_SCHEDULE } from "@/lib/domain/defaults";
import { calendarDaysBetween, classifyDue, dueOnDay } from "@/lib/revision/dates";
import { consecutiveEasyCount, nextIntervalDays } from "@/lib/revision/schedule";

const config = DEFAULT_SCHEDULE;

describe("revision dates", () => {
  it("puts the next review on a local midnight", () => {
    const studied = new Date(2026, 10, 26, 21, 30, 0);
    const due = dueOnDay(studied, 1);
    expect(due.getFullYear()).toBe(2026);
    expect(due.getMonth()).toBe(10);
    expect(due.getDate()).toBe(27);
    expect(due.getHours()).toBe(0);
  });

  it("classifies overdue, today, and the next 7 days", () => {
    const now = new Date(2026, 10, 26, 15, 0, 0);
    expect(classifyDue(new Date(2026, 10, 20).toISOString(), now)).toBe("overdue");
    expect(classifyDue(new Date(2026, 10, 26).toISOString(), now)).toBe("today");
    expect(classifyDue(new Date(2026, 11, 3).toISOString(), now)).toBe("upcoming");
    expect(classifyDue(new Date(2026, 11, 4).toISOString(), now)).toBe("later");
    expect(calendarDaysBetween(new Date(2026, 10, 20), now)).toBe(6);
  });
});

describe("next interval", () => {
  it("follows the default ladder for difficult, moderate, and easy", () => {
    expect(nextIntervalDays({ recall: "difficult", consecutiveEasy: 0, recentAccuracy: null, repeatedMisses: 0, config }).days).toBe(1);
    expect(nextIntervalDays({ recall: "moderate", consecutiveEasy: 0, recentAccuracy: null, repeatedMisses: 0, config }).days).toBe(3);
    expect(nextIntervalDays({ recall: "easy", consecutiveEasy: 1, recentAccuracy: null, repeatedMisses: 0, config }).days).toBe(7);
    expect(nextIntervalDays({ recall: "easy", consecutiveEasy: 2, recentAccuracy: 0.9, repeatedMisses: 0, config }).days).toBe(15);
    expect(nextIntervalDays({ recall: "easy", consecutiveEasy: 3, recentAccuracy: 1, repeatedMisses: 0, config }).days).toBe(30);
    expect(nextIntervalDays({ recall: "easy", consecutiveEasy: 5, recentAccuracy: 1, repeatedMisses: 0, config }).days).toBe(30);
  });

  it("does not defer a difficult or repeatedly missed class", () => {
    const hard = nextIntervalDays({
      recall: "easy",
      consecutiveEasy: 4,
      recentAccuracy: 0.4,
      repeatedMisses: 3,
      config,
    });
    expect(hard.days).toBe(1);
    expect(hard.explanation).toContain("under 60%");
    expect(nextIntervalDays({ recall: "moderate", consecutiveEasy: 0, recentAccuracy: 0.5, repeatedMisses: 0, config }).days).toBe(1);
    expect(nextIntervalDays({ recall: "easy", consecutiveEasy: 3, recentAccuracy: 0.95, repeatedMisses: 2, config }).days).toBe(1);
  });

  it("caps easy growth until accuracy is high", () => {
    expect(nextIntervalDays({ recall: "easy", consecutiveEasy: 3, recentAccuracy: 0.7, repeatedMisses: 0, config }).days).toBe(7);
  });

  it("counts consecutive easy ratings from newest history", () => {
    expect(consecutiveEasyCount(["easy", "easy", "moderate"], "easy")).toBe(3);
    expect(consecutiveEasyCount(["easy"], "moderate")).toBe(0);
  });
});
