import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_SUBJECTS } from "@/lib/domain/defaults";
import { DataError, friendlyDbError, isMissingSchema } from "@/lib/errors";

export async function ensureDefaultSubjects(supabase: SupabaseClient, userId: string) {
  const existingSettings = await supabase
    .from("user_settings")
    .select("subjects_seeded")
    .eq("user_id", userId)
    .maybeSingle();

  if (existingSettings.error) {
    if (isMissingSchema(existingSettings.error)) {
      throw new DataError("missing-schema");
    }
    throw new DataError(friendlyDbError(existingSettings.error.message));
  }

  if (existingSettings.data?.subjects_seeded) return;

  if (!existingSettings.data) {
    const inserted = await supabase.from("user_settings").insert({ user_id: userId });
    if (inserted.error && !/duplicate|unique/i.test(inserted.error.message)) {
      if (isMissingSchema(inserted.error)) throw new DataError("missing-schema");
      throw new DataError(friendlyDbError(inserted.error.message));
    }
  }

  const current = await supabase.from("subjects").select("name").eq("user_id", userId);
  if (current.error) {
    throw new DataError(friendlyDbError(current.error.message));
  }

  const names = new Set((current.data ?? []).map((row) => String(row.name).trim().toLowerCase()));
  const missing = DEFAULT_SUBJECTS.filter((subject) => !names.has(subject.name.toLowerCase()));
  if (missing.length > 0) {
    const start = current.data?.length ?? 0;
    const inserted = await supabase.from("subjects").insert(
      missing.map((subject, index) => ({
        user_id: userId,
        name: subject.name,
        description: subject.description,
        sort_order: start + index,
      })),
    );
    if (inserted.error && !/duplicate|unique/i.test(inserted.error.message)) {
      console.error(inserted.error.message);
      throw new DataError(friendlyDbError(inserted.error.message));
    }
  }

  const marked = await supabase.from("user_settings").update({ subjects_seeded: true }).eq("user_id", userId);
  if (marked.error) {
    throw new DataError(friendlyDbError(marked.error.message));
  }
}
