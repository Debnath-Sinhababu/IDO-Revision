import Link from "next/link";
import { recordRecall } from "@/lib/actions/revision";
import { getOverview } from "@/lib/data/overview";
import { RECALL_LABELS, RECALL_RATINGS } from "@/lib/domain/constants";
import { formatWhen } from "@/lib/domain/text";
import { explainPriorityRules } from "@/lib/revision/plan";
import { explainSchedule } from "@/lib/revision/schedule";
import { parseSchedule } from "@/lib/validation/settings";
import { requireUser } from "@/lib/supabase/server";
import { PageHeader, Panel } from "@/components/shared/page-header";
import { SubmitButton } from "@/components/ui/submit-button";
import type { RankedRevision } from "@/lib/revision/plan";

export const metadata = { title: "Revision" };

export default async function RevisionPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const overview = await getOverview();
  const { plan } = overview;
  const notice = typeof (await searchParams).notice === "string" ? (await searchParams).notice : "";
  const { supabase } = await requireUser();
  const settings = await supabase.from("user_settings").select("revision_schedule").maybeSingle();
  const schedule = parseSchedule(settings.data?.revision_schedule);

  return (
    <div>
      <PageHeader title="Revision planner" bn="পুনরাবৃত্তি" description="Due dates are stored per class. Topics show up here when quizzes on them are weak. A new subject uses the same rules without a code change." />
      {notice ? <p className="mb-4 rounded-lg bg-ok-soft px-3 py-2 text-sm text-ok">{notice}</p> : null}
      <div className="mb-4 flex flex-wrap gap-3 text-sm">
        {plan.dueCountsBySubject.map((subject) => (
          <span key={subject.subjectId} className="rounded-full bg-card px-3 py-1">{subject.subjectName}: {subject.dueToday} due, {subject.overdue} overdue</span>
        ))}
      </div>
      {plan.recommended ? (
        <Panel title="Recommended next">
          <Item item={plan.recommended} />
        </Panel>
      ) : <p className="text-sm text-muted">No revision is waiting. Study a class and rate the recall when you finish.</p>}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Group title="Due today" items={plan.dueToday} empty="Nothing is due today." />
        <Group title="Overdue" items={plan.overdue} empty="Nothing is overdue." />
        <Group title="Upcoming, next 7 days" items={plan.upcoming} empty="Nothing is due in the next 7 days." />
        <Panel title="Weak topics">
          {plan.weakTopics.length === 0 ? <p className="text-sm text-muted">No topic has enough attempts below your accuracy line.</p> : (
            <ul className="space-y-2 text-sm">
              {plan.weakTopics.map((topic) => (
                <li key={topic.topicId}>
                  <span className="font-medium">{topic.topicName}</span>
                  <span className="text-muted"> · {topic.subjectName} · {topic.reasons[0]}</span>
                  {topic.classId ? <Link className="ml-2 underline" href={`/mcq?topicId=${topic.topicId}&mode=topic`}>Quiz</Link> : null}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      <Panel title="PDFs that need attention">
        {plan.pdfGroups.length === 0 ? <p className="text-sm text-muted">A PDF is listed only when a linked class is due, overdue, or weak.</p> : (
          <ul className="space-y-3 text-sm">
            {plan.pdfGroups.map((file) => (
              <li key={file.fileId} className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium">{file.fileName}</p>
                  <p className="text-muted">{file.subjectNames.join(", ")} · {file.classCount} classes · {file.topReason}</p>
                </div>
                <div className="flex gap-3">
                  <a className="underline" href={`/sources/${file.fileId}`}>Open file</a>
                  <Link className="underline" href={`/subjects/${plan.recommended && plan.recommended.classId === file.classId ? plan.recommended.subjectId : overview.classes.find((item) => item.id === file.classId)?.subjectId}/classes/${file.classId}`}>Open class</Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="How the dates are chosen">
        <ul className="list-disc space-y-1 pl-5 text-sm">{explainSchedule(schedule).map((line) => <li key={line}>{line}</li>)}</ul>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">{explainPriorityRules().map((line) => <li key={line}>{line}</li>)}</ul>
      </Panel>
    </div>
  );
}

function Group({ title, items, empty }: { title: string; items: RankedRevision[]; empty: string }) {
  return (
    <Panel title={title}>
      {items.length === 0 ? <p className="text-sm text-muted">{empty}</p> : <div className="space-y-4">{items.map((item) => <Item key={item.classId} item={item} />)}</div>}
    </Panel>
  );
}

function Item({ item }: { item: RankedRevision }) {
  return (
    <article>
      <p className="font-medium">{item.classTitle}</p>
      <p className="text-xs text-muted">{item.subjectName} · score {item.score} · {formatWhen(item.nextDueAt)}</p>
      <ul className="mt-1 list-disc pl-5 text-sm">{item.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
      <div className="mt-2 flex flex-wrap gap-2">
        <Link className="text-sm underline" href={`/subjects/${item.subjectId}/classes/${item.classId}`}>Open class</Link>
        <Link className="text-sm underline" href={`/mcq?classId=${item.classId}&mode=class`}>Quiz</Link>
        {item.linkedFiles[0] ? <a className="text-sm underline" href={`/sources/${item.linkedFiles[0].id}`}>Open file</a> : null}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {RECALL_RATINGS.map((rating) => (
          <form key={rating} action={recordRecall}>
            <input type="hidden" name="classId" value={item.classId} />
            <input type="hidden" name="recall" value={rating} />
            <input type="hidden" name="returnTo" value="/revision" />
            <SubmitButton variant="secondary" pendingLabel="Saving…">{RECALL_LABELS[rating]}</SubmitButton>
          </form>
        ))}
      </div>
    </article>
  );
}
