import { saveExamScoring, saveSchedule } from "@/lib/actions/settings";
import { DEFAULT_EXAM_SCORING, DEFAULT_SCHEDULE } from "@/lib/domain/defaults";
import { APP_VERSION } from "@/lib/domain/version";
import { assertNoError } from "@/lib/errors";
import { requireUser } from "@/lib/supabase/server";
import { parseExamScoring, parseSchedule } from "@/lib/validation/settings";
import { PageHeader, Panel } from "@/components/shared/page-header";
import { RestoreForm } from "@/components/settings/restore-form";
import { ActionForm } from "@/components/ui/action-form";
import { inputClass } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { supabase } = await requireUser();
  const settings = await supabase.from("user_settings").select("revision_schedule, exam_scoring").maybeSingle();
  assertNoError(settings.error);
  const probe = await supabase.from("subjects").select("id").limit(1);
  const connected = !probe.error;
  const schedule = parseSchedule(settings.data?.revision_schedule ?? DEFAULT_SCHEDULE);
  const exam = parseExamScoring(settings.data?.exam_scoring ?? DEFAULT_EXAM_SCORING);

  return (
    <div>
      <PageHeader title="Settings" bn="সেটিংস" description={`IDO Study Hub ${APP_VERSION}. The interface runs on this Mac. Study rows live in your Supabase project.`} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Connection">
          <p className="text-sm">{connected ? "Supabase answered a subjects query." : "Supabase did not return the subjects table. Run the SQL file, then refresh."}</p>
          <p className="mt-2 text-sm text-muted">The anon key stays in .env.local and is not shown here. The service role key is never used.</p>
          <p className="mt-2 text-sm">Database setup: <code>supabase/migrations/20261126120000_init.sql</code></p>
        </Panel>
        <Panel title="Backup">
          <p className="text-sm">Export is the study rows for this account. PDFs are downloaded one by one from the source library.</p>
          <a className="mt-3 inline-block text-sm underline" href="/api/export/backup">Download full backup JSON</a>
          <div className="mt-4"><RestoreForm /></div>
        </Panel>
        <Panel title="Revision spacing">
          <ActionForm action={saveSchedule} className="grid gap-3">
            <Field label="Difficult, days" hint="Also used when recent quiz accuracy is low or the same question is missed again.">
              <input className={inputClass} name="difficultDays" defaultValue={schedule.difficultDays} inputMode="numeric" />
            </Field>
            <Field label="Moderate, days"><input className={inputClass} name="moderateDays" defaultValue={schedule.moderateDays} inputMode="numeric" /></Field>
            <Field label="Easy growth, comma separated" hint="Example: 7, 15, 30. Each later easy rating uses the next step.">
              <input className={inputClass} name="easyGrowth" defaultValue={schedule.easyGrowth.join(", ")} />
            </Field>
            <Field label="Low accuracy percent"><input className={inputClass} name="lowAccuracyPercent" defaultValue={schedule.lowAccuracyPercent} inputMode="decimal" /></Field>
            <Field label="High accuracy percent"><input className={inputClass} name="highAccuracyPercent" defaultValue={schedule.highAccuracyPercent} inputMode="decimal" /></Field>
            <Field label="Repeated misses before a short gap"><input className={inputClass} name="repeatedMissThreshold" defaultValue={schedule.repeatedMissThreshold} inputMode="numeric" /></Field>
            <SubmitButton>Save schedule</SubmitButton>
          </ActionForm>
        </Panel>
        <Panel title="Exam scoring">
          <p className="mb-3 text-sm text-muted">Used only when a quiz is started in exam simulation. Practice quizzes count correct answers.</p>
          <ActionForm action={saveExamScoring} className="grid gap-3">
            <Field label="Correct"><input className={inputClass} name="correct" defaultValue={exam.correct} inputMode="decimal" /></Field>
            <Field label="Incorrect"><input className={inputClass} name="incorrect" defaultValue={exam.incorrect} inputMode="decimal" /></Field>
            <Field label="Unanswered"><input className={inputClass} name="unanswered" defaultValue={exam.unanswered} inputMode="decimal" /></Field>
            <SubmitButton>Save exam scoring</SubmitButton>
          </ActionForm>
        </Panel>
      </div>
    </div>
  );
}
