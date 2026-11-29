import { DataError } from "@/lib/errors";
import { ensureDefaultSubjects } from "@/lib/seed/ensure-default-subjects";
import { requireUser } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/shell";

export const dynamic = "force-dynamic";

export default async function StudyLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user } = await requireUser();
  try {
    await ensureDefaultSubjects(supabase, user.id);
  } catch (error) {
    if (error instanceof DataError) {
      return (
        <main className="mx-auto max-w-2xl px-5 py-12">
          <h1 className="text-2xl font-semibold">The database needs one more update</h1>
          <p className="mt-3 text-sm text-muted">{error.message}</p>
        </main>
      );
    }
    throw error;
  }
  return <AppShell>{children}</AppShell>;
}
