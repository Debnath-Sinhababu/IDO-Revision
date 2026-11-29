"use server";

import { z } from "zod";
import { refreshStudy } from "@/lib/data/refresh";
import { backupCounts } from "@/lib/data/backup";
import { assertNoError, DataError, friendlyDbError } from "@/lib/errors";
import { field } from "@/lib/forms";
import { requireUser } from "@/lib/supabase/server";
import { parseExamForm, parseScheduleForm } from "@/lib/validation/settings";
import { failed, run, succeeded } from "@/lib/actions/run";
import type { ActionState } from "@/lib/actions/state";

const backupEnvelope = z.object({
  schemaVersion: z.literal("1.0"),
  exportType: z.literal("full-backup"),
  subjects: z.array(z.unknown()).optional(),
  classes: z.array(z.unknown()).optional(),
  facts: z.array(z.unknown()).optional(),
  mcq_questions: z.array(z.unknown()).optional(),
});

export async function saveSchedule(_state: ActionState, formData: FormData): Promise<ActionState> {
  return run(async () => {
    const easyGrowth = field(formData, "easyGrowth")
      .split(",")
      .map((part) => Number(part.trim()))
      .filter((value) => Number.isInteger(value));
    const parsed = parseScheduleForm({
      difficultDays: Number(field(formData, "difficultDays")),
      moderateDays: Number(field(formData, "moderateDays")),
      easyGrowth,
      lowAccuracyPercent: Number(field(formData, "lowAccuracyPercent")),
      highAccuracyPercent: Number(field(formData, "highAccuracyPercent")),
      repeatedMissThreshold: Number(field(formData, "repeatedMissThreshold")),
    });
    if (!parsed.ok) return failed(parsed.message);
    const { supabase, user } = await requireUser();
    const saved = await supabase.from("user_settings").upsert({ user_id: user.id, revision_schedule: parsed.config });
    assertNoError(saved.error);
    refreshStudy();
    return succeeded("Revision schedule saved. It applies the next time you rate a class.");
  });
}

export async function saveExamScoring(_state: ActionState, formData: FormData): Promise<ActionState> {
  return run(async () => {
    const parsed = parseExamForm({
      correct: Number(field(formData, "correct")),
      incorrect: Number(field(formData, "incorrect")),
      unanswered: Number(field(formData, "unanswered")),
    });
    if (!parsed.ok) return failed(parsed.message);
    const { supabase, user } = await requireUser();
    const saved = await supabase.from("user_settings").upsert({ user_id: user.id, exam_scoring: parsed.scoring });
    assertNoError(saved.error);
    refreshStudy();
    return succeeded("Exam scoring saved. Practice quizzes stay unmarked by negatives.");
  });
}

export async function previewBackup(jsonText: string) {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    return { ok: false as const, message: "This file is not valid JSON.", counts: [] as { table: string; count: number }[] };
  }
  const parsed = backupEnvelope.safeParse(raw);
  if (!parsed.success) return { ok: false as const, message: "This file is not an IDO Study Hub 1.0 full backup.", counts: [] };
  return { ok: true as const, message: "Backup file looks usable.", counts: backupCounts(raw as Record<string, unknown>) };
}

export async function restoreBackup(input: { jsonText: string; mode: "merge" | "replace"; confirmation: string }): Promise<ActionState> {
  return run(async () => {
    const expected = input.mode === "replace" ? "REPLACE" : "MERGE";
    if (input.confirmation !== expected) return failed(`Type ${expected} to confirm.`);
    let raw: unknown;
    try {
      raw = JSON.parse(input.jsonText);
    } catch {
      return failed("This file is not valid JSON.");
    }
    const parsed = backupEnvelope.safeParse(raw);
    if (!parsed.success) return failed("This file is not an IDO Study Hub 1.0 full backup.");
    const { supabase } = await requireUser();
    const restored = await supabase.rpc("restore_backup", { p_mode: input.mode, p_backup: raw });
    if (restored.error) {
      console.error(restored.error.message);
      throw new DataError(
        /unique|duplicate/i.test(restored.error.message)
          ? "Restore stopped because a name in the backup conflicts with your library. Rename that item, or use replace."
          : friendlyDbError(restored.error.message),
      );
    }
    refreshStudy();
    return succeeded(input.mode === "replace" ? "Backup replaced your study library." : "Backup merged into your study library.");
  });
}
