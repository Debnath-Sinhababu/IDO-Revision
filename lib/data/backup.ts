import "server-only";
import { SCHEMA_VERSION } from "@/lib/domain/constants";
import { APP_VERSION } from "@/lib/domain/version";
import { assertNoError } from "@/lib/errors";
import { requireUser } from "@/lib/supabase/server";

const TABLES = [
  "subjects",
  "topics",
  "classes",
  "class_topics",
  "source_files",
  "class_sources",
  "study_notes",
  "facts",
  "memory_tricks",
  "memory_trick_facts",
  "mcq_questions",
  "mcq_options",
  "revision_items",
  "revision_sessions",
  "quiz_sessions",
  "quiz_attempts",
] as const;

export async function exportBackup() {
  const { supabase } = await requireUser();
  const backup: Record<string, unknown> = {
    schemaVersion: SCHEMA_VERSION,
    exportType: "full-backup",
    exportedAt: new Date().toISOString(),
    appVersion: APP_VERSION,
  };
  for (const table of TABLES) {
    const { data, error } = await supabase.from(table).select("*");
    assertNoError(error);
    backup[table] = data ?? [];
  }
  const settings = await supabase.from("user_settings").select("*").maybeSingle();
  assertNoError(settings.error);
  backup.settings = settings.data;
  return backup;
}

export function backupCounts(backup: Record<string, unknown>) {
  return TABLES.map((table) => ({
    table,
    count: Array.isArray(backup[table]) ? backup[table].length : 0,
  }));
}
