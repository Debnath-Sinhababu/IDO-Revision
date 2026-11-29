import { startQuiz } from "@/lib/actions/quiz";
import { listTopics } from "@/lib/data/browse";
import { getOverview } from "@/lib/data/overview";
import { QUIZ_MODE_LABELS, QUIZ_MODES, QUIZ_SIZE_OPTIONS, DEFAULT_QUIZ_SIZE } from "@/lib/domain/constants";
import { formatPercent, firstParam } from "@/lib/domain/text";
import { DEFAULT_EXAM_SCORING } from "@/lib/domain/defaults";
import { parseExamScoring } from "@/lib/validation/settings";
import { requireUser } from "@/lib/supabase/server";
import { PageHeader, Panel } from "@/components/shared/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { inputClass } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata = { title: "MCQ practice" };

export default async function McqPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const [overview, topics] = await Promise.all([getOverview(), listTopics()]);
  const { supabase } = await requireUser();
  const settings = await supabase.from("user_settings").select("exam_scoring").maybeSingle();
  const exam = parseExamScoring(settings.data?.exam_scoring ?? DEFAULT_EXAM_SCORING);
  const accuracy = overview.stats.recentOverall.attempted
    ? overview.stats.recentOverall.correct / overview.stats.recentOverall.attempted
    : null;

  return (
    <div>
      <PageHeader title="MCQ practice" bn="অনুশীলন" description="The answer key stays hidden until you submit. Practice has no negative marks. Exam simulation uses the scores below." actions={<a className="text-sm underline" href="/api/export/mcqs">Download CSV</a>} />
      <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
        <Panel title="Start a quiz">
          <ActionForm action={startQuiz} className="grid gap-3 md:grid-cols-2">
            <Field label="Mode">
              <select className={inputClass} name="mode" defaultValue={firstParam(query.mode) || "mixed"}>
                {QUIZ_MODES.map((mode) => <option key={mode} value={mode}>{QUIZ_MODE_LABELS[mode]}</option>)}
              </select>
            </Field>
            <Field label="Questions">
              <select className={inputClass} name="size" defaultValue={String(DEFAULT_QUIZ_SIZE)}>
                {QUIZ_SIZE_OPTIONS.map((size) => <option key={size}>{size}</option>)}
              </select>
            </Field>
            <Field label="Subject">
              <select className={inputClass} name="subjectId" defaultValue={firstParam(query.subjectId)}>
                <option value="">Any</option>
                {overview.subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
              </select>
            </Field>
            <Field label="Class">
              <select className={inputClass} name="classId" defaultValue={firstParam(query.classId)}>
                <option value="">Any</option>
                {overview.classes.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
              </select>
            </Field>
            <Field label="Topic">
              <select className={inputClass} name="topicId" defaultValue={firstParam(query.topicId)}>
                <option value="">Any</option>
                {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}{topic.subjectName ? ` · ${topic.subjectName}` : ""}</option>)}
              </select>
            </Field>
            <fieldset className="text-sm">
              <legend className="font-medium">Scoring</legend>
              <label className="mt-2 flex gap-2"><input type="radio" name="scoringMode" value="practice" defaultChecked /> Practice, no negative marking</label>
              <label className="mt-1 flex gap-2"><input type="radio" name="scoringMode" value="exam" /> Exam simulation: +{exam.correct} correct, {exam.incorrect} incorrect, {exam.unanswered} unanswered</label>
            </fieldset>
            <div className="md:col-span-2"><SubmitButton pendingLabel="Starting…">Start quiz</SubmitButton></div>
          </ActionForm>
        </Panel>
        <Panel title="Recent performance">
          <p className="text-2xl font-semibold">{formatPercent(accuracy)}</p>
          <p className="text-sm text-muted">Last {overview.stats.recentOverall.attempted} answers across the library.</p>
          <p className="mt-3 text-sm">Change the exam numbers in Settings. They are not applied to practice quizzes.</p>
        </Panel>
      </div>
      <p className="mt-3 text-xs text-muted">Wrong answers means any question you have missed at least once. Due revision uses classes whose next date is today or earlier.</p>
    </div>
  );
}
