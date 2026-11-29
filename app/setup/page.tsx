import { getSupabaseEnv } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";
export const metadata = { title: "Setup" };

export default function SetupPage() {
  const configured = Boolean(getSupabaseEnv());
  return (
    <main className="mx-auto max-w-2xl px-5 py-12">
      <p className="text-sm text-muted">IDO Study Hub</p>
      <h1 className="mt-2 text-3xl font-semibold">Connect your Supabase project</h1>
      <p className="mt-3 text-sm text-muted">
        The app runs on this MacBook. Your notes, facts, quizzes, and PDFs live in your own Supabase project. The database does not work offline.
      </p>
      {configured ? (
        <p className="mt-4 rounded-lg bg-ok-soft px-3 py-2 text-sm text-ok">
          A project URL and anon key were found. <a className="underline" href="/dashboard">Open the study library.</a>
        </p>
      ) : (
        <ol className="mt-6 list-decimal space-y-3 pl-5 text-sm">
          <li>Create a project at supabase.com. The free project is enough.</li>
          <li>Open Project Settings → API. Copy the Project URL and the anon or publishable key. Do not copy the service-role or secret key.</li>
          <li>In the project folder, copy <code>.env.example</code> to <code>.env.local</code> and paste those two values.</li>
          <li>In the Supabase SQL Editor, paste and run <code>supabase/migrations/20261126120000_init.sql</code> once. That creates every table, the private file bucket, and the access rules. There is no sign-in.</li>
          <li>If that file was already run for an earlier version that asked you to create a user, also run <code>supabase/migrations/20261126190000_local_access.sql</code> once.</li>
          <li>Restart <code>npm run dev</code> and open the app. The three IDO subjects are added on that first visit. You can add more subjects afterwards.</li>
        </ol>
      )}
    </main>
  );
}
