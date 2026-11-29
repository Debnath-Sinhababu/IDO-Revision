import Link from "next/link";
import { notFound } from "next/navigation";
import { linkSource, saveQuickNotes, saveRevisionSheet, unlinkSource } from "@/lib/actions/content";
import { updateClass } from "@/lib/actions/subjects";
import { recordRecall } from "@/lib/actions/revision";
import { getWorkspace, touchClass } from "@/lib/data/workspace";
import { CLASS_STATUSES, CLASS_STATUS_LABELS, RECALL_LABELS, RECALL_RATINGS } from "@/lib/domain/constants";
import { classLabel, firstParam, formatBytes, formatWhen, isUuid } from "@/lib/domain/text";
import { ImportWizard } from "@/components/classes/import-wizard";
import { DeleteMcq, DeleteTrick, FactEditor, FactRow, McqEditor, TrickEditor } from "@/components/classes/editors";
import { NotesEditor } from "@/components/markdown/notes-editor";
import { Uploader } from "@/components/sources/uploader";
import { ActionForm } from "@/components/ui/action-form";
import { StatusBadge } from "@/components/ui/badge";
import { inputClass } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

const TABS = [
  ["notes", "Notes"],
  ["facts", "Facts"],
  ["tricks", "Memory tricks"],
  ["mcqs", "MCQs"],
  ["sheet", "One minute"],
  ["sources", "Sources"],
] as const;

export default async function ClassPage({
  params,
  searchParams,
}: {
  params: Promise<{ subjectId: string; classId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { subjectId, classId } = await params;
  if (!isUuid(subjectId) || !isUuid(classId)) notFound();
  const workspace = await getWorkspace(classId);
  if (!workspace || workspace.subject.id !== subjectId) notFound();
  await touchClass(classId);
  const query = await searchParams;
  const tab = TABS.some(([id]) => id === firstParam(query.tab)) ? firstParam(query.tab) : "notes";
  const notice = firstParam(query.notice);
  const shared = {
    classId,
    topics: workspace.topics.filter((topic) => !topic.archivedAt),
    library: workspace.library,
    categories: workspace.categories,
  };
  const activeTopics = workspace.topics.filter((topic) => !topic.archivedAt);

  return (
    <div>
      <p className="text-sm text-muted"><Link className="underline" href={`/subjects/${subjectId}`}>{workspace.subject.name}</Link></p>
      <div className="mt-1 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{classLabel(workspace.classItem.title, workspace.classItem.classNumber)}</h1>
          <p className="mt-1 text-sm text-muted">{workspace.classItem.description}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <StatusBadge status={workspace.classItem.status} />
            <span>Last studied {formatWhen(workspace.classItem.lastStudiedAt)}</span>
            <span>Next revision {formatWhen(workspace.revision?.nextDueAt ?? null)}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <ImportWizard classId={classId} subjectName={workspace.subject.name} />
          <a className="rounded-lg border border-line px-3 py-2 text-sm" href={`/api/export/class/${classId}`}>Export JSON</a>
          <Link className="rounded-lg border border-line px-3 py-2 text-sm" href={`/mcq?classId=${classId}&mode=class`}>Quiz this class</Link>
        </div>
      </div>
      {notice ? <p className="mt-3 rounded-lg bg-ok-soft px-3 py-2 text-sm text-ok" role="status">{notice}</p> : null}

      <section className="mt-4 rounded-xl border border-line bg-card p-4">
        <h2 className="font-medium">Mark studied</h2>
        <p className="text-sm text-muted">Rate how the class felt. The next date follows the rules in Revision, including quiz results for this class.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {RECALL_RATINGS.map((rating) => (
            <form key={rating} action={recordRecall}>
              <input type="hidden" name="classId" value={classId} />
              <input type="hidden" name="recall" value={rating} />
              <input type="hidden" name="returnTo" value={`/subjects/${subjectId}/classes/${classId}`} />
              <SubmitButton variant={rating === "difficult" ? "danger" : "secondary"}>{RECALL_LABELS[rating]}</SubmitButton>
            </form>
          ))}
        </div>
      </section>

      <nav className="mt-4 flex flex-wrap gap-2" aria-label="Study pack">
        {TABS.map(([id, label]) => (
          <Link key={id} href={`?tab=${id}`} className={`rounded-full px-3 py-1 text-sm ${tab === id ? "bg-accent text-white" : "bg-card border border-line"}`}>{label}</Link>
        ))}
      </nav>

      <div className="mt-4">
        {tab === "notes" ? <NotesEditor classId={classId} initial={workspace.notes.quick} save={saveQuickNotes} label="Concept notes" /> : null}
        {tab === "sheet" ? <NotesEditor classId={classId} initial={workspace.notes.sheet} save={saveRevisionSheet} label="One-minute revision" /> : null}
        {tab === "facts" ? (
          <div className="space-y-3">
            <details className="rounded-lg border border-line bg-card p-3" open={workspace.facts.length === 0}>
              <summary className="cursor-pointer font-medium">Add fact</summary>
              <div className="mt-3"><FactEditor shared={shared} /></div>
            </details>
            {workspace.facts.map((fact) => <FactRow key={fact.id} fact={fact} shared={shared} />)}
          </div>
        ) : null}
        {tab === "tricks" ? (
          <div className="space-y-3">
            <details className="rounded-lg border border-line bg-card p-3" open={workspace.tricks.length === 0}>
              <summary className="cursor-pointer font-medium">Add memory trick</summary>
              <div className="mt-3"><TrickEditor facts={workspace.facts} shared={shared} /></div>
            </details>
            {workspace.tricks.map((trick) => (
              <article key={trick.id} className="rounded-lg border border-line bg-card p-3">
                <h3 className="font-medium">{trick.title}</h3>
                <p className="text-xs text-muted">{trick.trickType}</p>
                <p className="mt-2" dir="auto">{trick.mnemonic}</p>
                <p className="text-sm text-muted" dir="auto">{trick.explanation}</p>
                {trick.facts.length > 0 ? (
                  <ul className="mt-2 list-disc pl-5 text-sm">
                    {trick.facts.map((fact) => <li key={fact.id}>{fact.title}: {fact.value}</li>)}
                  </ul>
                ) : <p className="mt-2 text-sm text-muted">No fact is linked yet, so this trick cannot be checked against the fact bank.</p>}
                <details className="mt-2"><summary className="cursor-pointer text-sm">Edit</summary><div className="mt-3"><TrickEditor trick={trick} facts={workspace.facts} shared={shared} /></div></details>
                <DeleteTrick id={trick.id} classId={classId} />
              </article>
            ))}
          </div>
        ) : null}
        {tab === "mcqs" ? (
          <div className="space-y-3">
            <details className="rounded-lg border border-line bg-card p-3" open={workspace.mcqs.length === 0}>
              <summary className="cursor-pointer font-medium">Add MCQ</summary>
              <div className="mt-3"><McqEditor shared={shared} /></div>
            </details>
            {workspace.mcqs.map((mcq) => (
              <article key={mcq.id} className="rounded-lg border border-line bg-card p-3">
                <p className="font-medium" dir="auto">{mcq.question}</p>
                <ul className="mt-2 text-sm">
                  {mcq.options.map((option) => <li key={option.key}>{option.key}. {option.text}{option.key === mcq.correctOption ? " · correct" : ""}</li>)}
                </ul>
                {mcq.explanation ? <p className="mt-2 text-sm text-muted">{mcq.explanation}</p> : null}
                <details className="mt-2"><summary className="cursor-pointer text-sm">Edit</summary><div className="mt-3"><McqEditor mcq={mcq} shared={shared} /></div></details>
                <DeleteMcq id={mcq.id} classId={classId} />
              </article>
            ))}
          </div>
        ) : null}
        {tab === "sources" ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-xl border border-line bg-card p-4">
              <h2 className="font-medium">Upload a document</h2>
              <div className="mt-3"><Uploader classOptions={[]} lockedClassId={classId} /></div>
              <form action={linkSource} className="mt-4 space-y-2">
                <input type="hidden" name="classId" value={classId} />
                <Field label="Link an existing file">
                  <select className={inputClass} name="sourceFileId" defaultValue="">
                    <option value="">Choose a file</option>
                    {workspace.library.map((file) => <option key={file.id} value={file.id}>{file.fileName}</option>)}
                  </select>
                </Field>
                <SubmitButton variant="secondary">Link file</SubmitButton>
              </form>
            </section>
            <ul className="space-y-2">
              {workspace.sources.length === 0 ? <li className="text-sm text-muted">No file is linked to this class.</li> : workspace.sources.map((file) => (
                <li key={file.id} className="rounded-lg border border-line bg-card p-3 text-sm">
                  <p className="font-medium">{file.fileName}</p>
                  <p className="text-xs text-muted">{formatBytes(file.sizeBytes)} · {formatWhen(file.createdAt)}</p>
                  <div className="mt-2 flex gap-3">
                    <a className="underline" href={`/sources/${file.id}`}>Open</a>
                    <a className="underline" href={`/api/sources/${file.id}?download=1`}>Download</a>
                    <form action={unlinkSource}>
                      <input type="hidden" name="classId" value={classId} />
                      <input type="hidden" name="sourceFileId" value={file.id} />
                      <button className="underline" type="submit">Unlink</button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <details className="mt-8 rounded-xl border border-line bg-card p-4">
        <summary className="cursor-pointer font-medium">Class details</summary>
        <ActionForm action={updateClass} className="mt-4 grid gap-3 md:grid-cols-2">
          <input type="hidden" name="id" value={classId} />
          <input type="hidden" name="subjectId" value={subjectId} />
          <Field label="Title"><input className={inputClass} name="title" defaultValue={workspace.classItem.title} required /></Field>
          <Field label="Number"><input className={inputClass} name="classNumber" defaultValue={workspace.classItem.classNumber ?? ""} /></Field>
          <Field label="Description"><input className={inputClass} name="description" defaultValue={workspace.classItem.description} /></Field>
          <Field label="Estimated minutes"><input className={inputClass} name="estimatedMinutes" defaultValue={workspace.classItem.estimatedMinutes ?? ""} /></Field>
          <Field label="Status">
            <select className={inputClass} name="status" defaultValue={workspace.classItem.status}>
              {CLASS_STATUSES.map((status) => <option key={status} value={status}>{CLASS_STATUS_LABELS[status]}</option>)}
            </select>
          </Field>
          <fieldset className="md:col-span-2">
            <legend className="text-sm font-medium">Topics</legend>
            <div className="mt-2 flex flex-wrap gap-3">
              {activeTopics.map((topic) => (
                <label key={topic.id} className="flex gap-2 text-sm">
                  <input type="checkbox" name="topicId" value={topic.id} defaultChecked={workspace.linkedTopicIds.includes(topic.id)} />
                  {topic.name}
                </label>
              ))}
            </div>
            <input className={`${inputClass} mt-2`} name="newTopic" placeholder="Or type a new topic" aria-label="New topic" />
          </fieldset>
          <div className="md:col-span-2"><SubmitButton>Save class</SubmitButton></div>
        </ActionForm>
      </details>
    </div>
  );
}
