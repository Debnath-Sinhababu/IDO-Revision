import Link from "next/link";
import { archiveSubject, createSubject, deleteSubject, moveSubject, updateSubject } from "@/lib/actions/subjects";
import { getOverview } from "@/lib/data/overview";
import { listSubjects } from "@/lib/data/subjects";
import { firstParam } from "@/lib/domain/text";
import { PageHeader, Panel } from "@/components/shared/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { inputClass } from "@/components/ui/button";
import { ConfirmForm } from "@/components/ui/confirm-form";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata = { title: "Subjects" };

export default async function SubjectsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const showArchived = firstParam((await searchParams).archived) === "1";
  const [subjects, overview] = await Promise.all([listSubjects(showArchived), getOverview()]);

  return (
    <div>
      <PageHeader
        title="Subjects"
        bn="বিষয়"
        description="The first three IDO subjects are added once. Add, rename, reorder, archive, or delete any subject after that. Nothing else in the app assumes there are only three."
        actions={<Link className="text-sm underline" href={showArchived ? "/subjects" : "/subjects?archived=1"}>{showArchived ? "Hide archived" : "Show archived"}</Link>}
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
        <div className="space-y-3">
          {subjects.length === 0 ? <p className="text-sm text-muted">No subjects yet.</p> : subjects.map((subject, index) => {
            const counts = overview.plan.dueCountsBySubject.find((item) => item.subjectId === subject.id);
            const classes = overview.classes.filter((item) => item.subjectId === subject.id);
            const facts = classes.reduce((sum, item) => sum + (overview.counts.get(item.id)?.fact_count ?? 0), 0);
            const mcqs = classes.reduce((sum, item) => sum + (overview.counts.get(item.id)?.mcq_count ?? 0), 0);
            const withPack = classes.filter((item) => {
              const count = overview.counts.get(item.id);
              return count && (count.fact_count + count.mcq_count + count.trick_count > 0 || count.note_chars > 0);
            }).length;
            return (
              <Panel key={subject.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <Link className="text-lg font-medium underline" href={`/subjects/${subject.id}`}>{subject.name}</Link>
                    {subject.description ? <p className="text-sm text-muted">{subject.description}</p> : null}
                    <p className="mt-1 text-xs text-muted">
                      {classes.length} classes · {withPack} with a study pack · {facts} facts · {mcqs} MCQs · {counts?.dueToday ?? 0} due · {counts?.overdue ?? 0} overdue
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <form action={moveSubject}><input type="hidden" name="id" value={subject.id} /><input type="hidden" name="direction" value="up" /><button className="text-sm underline" disabled={index === 0} type="submit">Up</button></form>
                    <form action={moveSubject}><input type="hidden" name="id" value={subject.id} /><input type="hidden" name="direction" value="down" /><button className="text-sm underline" type="submit">Down</button></form>
                  </div>
                </div>
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm">Edit</summary>
                  <ActionForm action={updateSubject} className="mt-3 grid gap-3">
                    <input type="hidden" name="id" value={subject.id} />
                    <Field label="Name"><input className={inputClass} name="name" defaultValue={subject.name} required /></Field>
                    <Field label="Description"><textarea className={inputClass} name="description" defaultValue={subject.description} rows={2} /></Field>
                    <SubmitButton>Save subject</SubmitButton>
                  </ActionForm>
                  <div className="mt-3 flex gap-3">
                    <form action={archiveSubject}>
                      <input type="hidden" name="id" value={subject.id} />
                      <input type="hidden" name="archived" value={subject.archivedAt ? "true" : "false"} />
                      <button className="text-sm underline" type="submit">{subject.archivedAt ? "Restore" : "Archive"}</button>
                    </form>
                    <ConfirmForm action={deleteSubject} message="Delete this subject and its classes, notes, facts, MCQs, and revision history? Source PDFs stay in the library.">
                      <input type="hidden" name="id" value={subject.id} />
                      <button className="text-sm text-danger underline" type="submit">Delete</button>
                    </ConfirmForm>
                  </div>
                </details>
              </Panel>
            );
          })}
        </div>
        <Panel title="Add a subject">
          <ActionForm action={createSubject} className="space-y-3">
            <Field label="Name"><input className={inputClass} name="name" required /></Field>
            <Field label="Description"><textarea className={inputClass} name="description" rows={3} /></Field>
            <SubmitButton>Add subject</SubmitButton>
          </ActionForm>
        </Panel>
      </div>
    </div>
  );
}
