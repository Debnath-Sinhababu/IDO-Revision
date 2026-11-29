import Link from "next/link";
import { getOverview } from "@/lib/data/overview";
import { formatWhen } from "@/lib/domain/text";
import { PageHeader, Panel } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/ui/badge";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const overview = await getOverview();
  const { plan, counts, classes, subjects } = overview;
  const factTotal = [...counts.values()].reduce((sum, row) => sum + Number(row.fact_count), 0);
  const mcqTotal = [...counts.values()].reduce((sum, row) => sum + Number(row.mcq_count), 0);
  const completed = classes.filter((item) => item.status === "completed").length;

  return (
    <div>
      <PageHeader title="Dashboard" bn="ড্যাশবোর্ড" description="Counts come from your library. An empty database stays empty until you add or import study material." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Classes" value={classes.length} hint={`${completed} completed`} />
        <Stat label="Need study content" value={plan.needsContent.length} hint="No notes, facts, tricks, or MCQs" />
        <Stat label="Facts" value={factTotal} />
        <Stat label="MCQs" value={mcqTotal} />
        <Stat label="Due today" value={plan.dueToday.length} />
        <Stat label="Overdue" value={plan.overdue.length} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-[1.3fr_0.7fr]">
        <Panel title="Recommended revision">
          {plan.recommended ? (
            <div>
              <p className="text-lg font-medium">{plan.recommended.classTitle}</p>
              <p className="text-sm text-muted">{plan.recommended.subjectName} · score {plan.recommended.score}</p>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
                {plan.recommended.reasons.map((reason) => <li key={reason}>{reason}</li>)}
              </ul>
              <Link className="mt-4 inline-block text-sm text-accent underline" href={`/subjects/${plan.recommended.subjectId}/classes/${plan.recommended.classId}`}>
                Open class
              </Link>
            </div>
          ) : (
            <p className="text-sm text-muted">Nothing is due. Add a class and mark it studied when you finish, or import a study pack.</p>
          )}
        </Panel>
        <Panel title="Ready to study">
          {plan.readyToStudy.length === 0 ? <p className="text-sm text-muted">No study pack is waiting for a first session.</p> : (
            <ul className="space-y-2 text-sm">
              {plan.readyToStudy.slice(0, 6).map((item) => (
                <li key={item.classId}><Link className="underline" href={`/subjects/${item.subjectId}/classes/${item.classId}`}>{item.classTitle}</Link></li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Subject progress">
          {subjects.length === 0 ? <p className="text-sm text-muted">No subjects yet. Add one from Subjects.</p> : (
            <ul className="space-y-3">
              {subjects.map((subject) => {
                const subjectClasses = classes.filter((item) => item.subjectId === subject.id);
                const done = subjectClasses.filter((item) => item.status === "completed").length;
                const due = plan.dueCountsBySubject.find((item) => item.subjectId === subject.id);
                return (
                  <li key={subject.id}>
                    <div className="flex justify-between gap-3 text-sm">
                      <Link className="font-medium underline" href={`/subjects/${subject.id}`}>{subject.name}</Link>
                      <span className="text-muted">{done}/{subjectClasses.length} completed</span>
                    </div>
                    <p className="text-xs text-muted">{due?.dueToday ?? 0} due today · {due?.overdue ?? 0} overdue</p>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
        <Panel title="Recently opened">
          {overview.recentClasses.length === 0 ? <p className="text-sm text-muted">Open a class and it will show up here.</p> : (
            <ul className="space-y-2 text-sm">
              {overview.recentClasses.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3">
                  <Link className="underline" href={`/subjects/${item.subjectId}/classes/${item.id}`}>{item.title}</Link>
                  <StatusBadge status={item.status} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Needs study content">
        {plan.needsContent.length === 0 ? <p className="text-sm text-muted">Every class has some notes or questions.</p> : (
          <ul className="space-y-1 text-sm">
            {plan.needsContent.slice(0, 8).map((item) => (
              <li key={item.classId}>{item.subjectName} · <Link className="underline" href={`/subjects/${item.subjectId}/classes/${item.classId}`}>{item.classTitle}</Link></li>
            ))}
          </ul>
        )}
      </Panel>
      <p className="mt-4 text-xs text-muted">Last opened times update when you open a class. {overview.recentClasses[0]?.lastOpenedAt ? `Latest: ${formatWhen(overview.recentClasses[0].lastOpenedAt, true)}` : ""}</p>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="rounded-xl border border-line bg-card p-4">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
      {hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}
