import { z } from "zod";
import { DEFAULT_EXAM_SCORING, DEFAULT_SCHEDULE, type ExamScoring, type ScheduleConfig } from "@/lib/domain/defaults";

const scheduleSchema = z
  .object({
    difficultDays: z.number().int().min(1).max(365),
    moderateDays: z.number().int().min(1).max(365),
    easyGrowth: z.array(z.number().int().min(1).max(365)).min(1).max(6),
    lowAccuracyPercent: z.number().int().min(1).max(99),
    highAccuracyPercent: z.number().int().min(2).max(100),
    repeatedMissThreshold: z.number().int().min(1).max(20),
  })
  .superRefine((value, ctx) => {
    if (value.difficultDays > value.moderateDays) {
      ctx.addIssue({
        code: "custom",
        path: ["difficultDays"],
        message: "The difficult gap should be shorter than or equal to the moderate gap.",
      });
    }
    if (value.moderateDays > value.easyGrowth[0]) {
      ctx.addIssue({
        code: "custom",
        path: ["easyGrowth"],
        message: "The first easy gap should be at least as long as the moderate gap.",
      });
    }
    const sorted = [...value.easyGrowth].sort((a, b) => a - b);
    if (sorted.some((step, index) => step !== value.easyGrowth[index])) {
      ctx.addIssue({
        code: "custom",
        path: ["easyGrowth"],
        message: "Easy gaps should stay the same or grow.",
      });
    }
    if (value.highAccuracyPercent <= value.lowAccuracyPercent) {
      ctx.addIssue({
        code: "custom",
        path: ["highAccuracyPercent"],
        message: "The high-accuracy line must be above the low-accuracy line.",
      });
    }
  });

const examSchema = z.object({
  correct: z.number().min(0).max(10),
  incorrect: z.number().min(-5).max(0),
  unanswered: z.number().min(-5).max(5),
});

export function parseSchedule(value: unknown): ScheduleConfig {
  const parsed = scheduleSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_SCHEDULE;
}

export function parseScheduleForm(value: unknown): { ok: true; config: ScheduleConfig } | { ok: false; message: string } {
  const parsed = scheduleSchema.safeParse(value);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the revision intervals." };
  return { ok: true, config: parsed.data };
}

export function parseExamScoring(value: unknown): ExamScoring {
  const parsed = examSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_EXAM_SCORING;
}

export function parseExamForm(value: unknown): { ok: true; scoring: ExamScoring } | { ok: false; message: string } {
  const parsed = examSchema.safeParse(value);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the exam scores." };
  return { ok: true, scoring: parsed.data };
}
