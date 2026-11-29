import Link from "next/link";
import { notFound } from "next/navigation";
import { archiveClass, archiveTopic, createClass, createTopic, deleteClass, deleteTopic, moveClass, updateTopic } from "@/lib/actions/subjects";
import { getSubjectDetail } from "@/lib/data/subjects";
import { CLASS_STATUSES } from "@/lib/domain/constants";
import { classLabel, firstParam, formatWhen, isUuid } from "@/lib/domain/text";
import { PageHeader } from "@/components/shared/page-header";
import { ActionForm } from "@/components/ui/action-form";
import { StatusBadge } from "@/components/ui/badge";
import { inputClass } from "@/components/ui/button";
import { ConfirmForm } from "@/components/ui/confirm-form";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

export async function generateMetadata({ params }: { params: Promise<{ subjectId: string }> }) {
  const { subjectId } = await params;
  return { title: isUuid(subjectId) ? "Subject" : "Subject" };
}

export default async function SubjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ subjectId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { subjectId } = await params;
  if (!isUuid(subjectId)) notFound();
  const query = await searchParams;
  const showArchived = firstParam(query.archived) === "1";
  const text = firstParam(query.q).toLowerCase();
  const status = firstParam(query.status);
  const detail = await getSubjectDetail(subjectId, showArchived);
  if (!detail) notFound();
  const classes = detail.classes.filter((item) => {
    const matchesText = !text || item.title.toLowerCase().includes(text) || item.topicNames.some((name) => name.toLowerCase().includes(text));
    const matchesStatus = !status || item.status === status;
    return matchesText && matchesStatus;
  });

  return (
    <div>
      <PageHeader
        title={detail.subject.name}
        description={detail.subject.description || "Add classes in any order. Class numbers are optional and do not have to be equal across subjects."}
        actions={
          <>
            <a className="text-sm underline" href={`/api/export/subject/${subjectId}`}>Export JSON</a>
            <Link className="text-sm underline" href="/subjects">All subjects</Link>
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[16rem_1fr]">
        <section>
          <h2 className="font-medium">Topics</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {detail.topics.map((topic) => (
              <li key={topic.id} className="rounded-lg border border-line bg-card p-2">
                <p>{topic.name}</p>
                <div className="mt-1 flex gap-2 text-xs">
                  <form action={archiveTopic}>
                    <input type="hidden" name="id" value={topic.id} />
                    <input type="hidden" name="subjectId" value={subjectId} />
                    <input type="hidden" name="restore" value={topic.archivedAt ? "true" : "false"} />
                    <button className="underline" type="submit">{topic.archivedAt ? "Restore" : "Archive"}</button>
                  </form>
                  <ConfirmForm action={deleteTopic} message="Delete this topic? Facts stay, but they lose this topic label.">
                    <input type="hidden" name="id" value={topic.id} />
                    <input type="hidden" name="subjectId" value={subjectId} />
                    <button className="text-danger underline" type="submit">Delete</button>
                  </ConfirmForm>
                </div>
                <form action={updateTopic} className="mt-2 flex gap-2">
                  <input type="hidden" name="id" value={topic.id} />
                  <input type="hidden" name="subjectId" value={subjectId} />
                  <input className={inputClass} name="name" defaultValue={topic.name} aria-label={`Rename ${topic.name}`} />
                  <button className="text-xs underline" type="submit">Save</button>
                </form>
              </li>
            ))}
          </ul>
          <ActionForm action={createTopic} className="mt-3 space-y-2">
            <input type="hidden" name="subjectId" value={subjectId} />
            <Field label="New topic"><input className={inputClass} name="name" required /></Field>
            <SubmitButton>Add topic</SubmitButton>
          </ActionForm>
        </section>
        <section>
          <form className="mb-4 flex flex-wrap gap-2" method="get">
            <input className={inputClass} style={{ maxWidth: 240 }} name="q" defaultValue={firstParam(query.q)} placeholder="Search classes" aria-label="Search classes" />
            <select className={inputClass} style={{ maxWidth: 200 }} name="status" defaultValue={status} aria-label="Filter by status">
              <option value="">Any status</option>
              {CLASS_STATUSES.map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}
            </select>
            {showArchived ? <input type="hidden" name="archived" value="1" /> : null}
            <button className="rounded-lg border border-line px-3 text-sm" type="submit">Filter</button>
            <Link className="self-center text-sm underline" href={showArchived ? `/subjects/${subjectId}` : `/subjects/${subjectId}?archived=1`}>{showArchived ? "Hide archived" : "Show archived"}</Link>
          </form>
          <div className="overflow-x-auto rounded-xl border border-line bg-card">
            <table className="w-full min-w-[46rem] text-left text-sm">
              <thead className="border-b border-line text-xs text-muted">
                <tr>
                  <th className="px-3 py-2">Class</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Pack</th>
                  <th className="px-3 py-2">Next revision</th>
                  <th className="px-3 py-2">Order</th>
                </tr>
              </thead>
              <tbody>
                {classes.map((item, index) => (
                  <tr key={item.id} className="border-b border-line last:border-0">
                    <td className="px-3 py-3">
                      <Link className="font-medium underline" href={`/subjects/${subjectId}/classes/${item.id}`}>{classLabel(item.title, item.classNumber)}</Link>
                      <p className="text-xs text-muted">{item.topicNames.join(", ") || "No topic"} · last studied {formatWhen(item.lastStudiedAt)}</p>
                    </td>
                    <td className="px-3 py-3"><StatusBadge status={item.status} /></td>
                    <td className="px-3 py-3 text-xs">{item.factCount} facts · {item.mcqCount} MCQs · {item.trickCount} tricks{item.hasNotes ? " · notes" : ""}</td>
                    <td className="px-3 py-3">{formatWhen(item.nextDueAt)}</td>
                    <td className="px-3 py-3">
                      <form action={moveClass} className="inline"><input type="hidden" name="id" value={item.id} /><input type="hidden" name="subjectId" value={subjectId} /><input type="hidden" name="direction" value="up" /><button className="text-xs underline" disabled={index === 0} type="submit">Up</button></form>
                      <form action={moveClass} className="ml-2 inline"><input type="hidden" name="id" value={item.id} /><input type="hidden" name="subjectId" value={subjectId} /><input type="hidden" name="direction" value="down" /><button className="text-xs underline" type="submit">Down</button></form>
                      <form action={archiveClass} className="ml-2 inline"><input type="hidden" name="id" value={item.id} /><input type="hidden" name="subjectId" value={subjectId} /><input type="hidden" name="restore" value={item.archivedAt ? "true" : "false"} /><button className="text-xs underline" type="submit">{item.archivedAt ? "Restore" : "Archive"}</button></form>
                      <ConfirmForm className="ml-2 inline" action={deleteClass} message="Delete this class and its notes, facts, memory tricks, MCQs, and revision history? Source PDFs stay in the library.">
                        <input type="hidden" name="id" value={item.id} />
                        <input type="hidden" name="subjectId" value={subjectId} />
                        <button className="text-xs text-danger underline" type="submit">Delete</button>
                      </ConfirmForm>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {classes.length === 0 ? <p className="p-4 text-sm text-muted">No classes match this filter.</p> : null}
          </div>
          <PanelAddClass subjectId={subjectId} />
        </section>
      </div>
    </div>
  );
}

function PanelAddClass({ subjectId }: { subjectId: string }) {
  return (
    <ActionForm action={createClass} className="mt-4 grid gap-3 rounded-xl border border-line bg-card p-4 md:grid-cols-2">
      <input type="hidden" name="subjectId" value={subjectId} />
      <Field label="Class title"><input className={inputClass} name="title" required /></Field>
      <Field label="Number, optional"><input className={inputClass} name="classNumber" inputMode="numeric" /></Field>
      <Field label="Description"><input className={inputClass} name="description" /></Field>
      <Field label="Estimated minutes"><input className={inputClass} name="estimatedMinutes" inputMode="numeric" /></Field>
      <div className="md:col-span-2"><SubmitButton>Add class</SubmitButton></div>
    </ActionForm>
  );
}
