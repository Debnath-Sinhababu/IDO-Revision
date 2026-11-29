import Link from "next/link";
import { deleteSource, updateSourceNotes } from "@/lib/actions/sources";
import { listSourceFiles } from "@/lib/data/browse";
import { getOverview } from "@/lib/data/overview";
import { formatBytes, formatWhen } from "@/lib/domain/text";
import { EmptyState, PageHeader } from "@/components/shared/page-header";
import { Uploader } from "@/components/sources/uploader";
import { inputClass } from "@/components/ui/button";
import { ConfirmForm } from "@/components/ui/confirm-form";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata = { title: "Source library" };

export default async function SourcesPage() {
  const [files, overview] = await Promise.all([listSourceFiles(), getOverview()]);
  const classOptions = overview.classes.map((item) => ({ id: item.id, label: `${item.title}` }));

  return (
    <div>
      <PageHeader title="Source library" bn="উৎস" description="Files stay in a private bucket. Open shows the document in the app. Deleting a file removes it. Citation names typed on facts stay." />
      <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
        <section className="rounded-xl border border-line bg-card p-4">
          <h2 className="font-medium">Upload</h2>
          <div className="mt-3"><Uploader classOptions={classOptions} /></div>
        </section>
        {files.length === 0 ? (
          <EmptyState title="No source files" body="Upload a PDF, Word document, or text file. The same checksum is not stored twice." />
        ) : (
          <ul className="space-y-3">
            {files.map((file) => (
              <li key={file.id} className="rounded-xl border border-line bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">{file.fileName}</p>
                    <p className="text-xs text-muted">{formatBytes(file.sizeBytes)} · {formatWhen(file.createdAt, true)}</p>
                  </div>
                  <div className="flex gap-3 text-sm">
                    <a className="underline" href={`/sources/${file.id}`}>Open</a>
                    <a className="underline" href={`/api/sources/${file.id}?download=1`}>Download</a>
                  </div>
                </div>
                {file.classes.length > 0 ? (
                  <p className="mt-2 text-sm">
                    Linked: {file.classes.map((item, index) => (
                      <span key={item.id}>{index > 0 ? ", " : ""}<Link className="underline" href={`/subjects/${item.subjectId}/classes/${item.id}?tab=sources`}>{item.title}</Link></span>
                    ))}
                  </p>
                ) : <p className="mt-2 text-sm text-muted">Not linked to a class yet.</p>}
                <form action={updateSourceNotes} className="mt-3 flex gap-2">
                  <input type="hidden" name="id" value={file.id} />
                  <input className={inputClass} name="notes" defaultValue={file.notes} aria-label={`Notes for ${file.fileName}`} />
                  <SubmitButton variant="secondary">Save note</SubmitButton>
                </form>
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm">Replace this file</summary>
                  <p className="mt-2 text-xs text-muted">The library id stays the same, so facts and MCQs that point at it keep their link.</p>
                  <div className="mt-2"><Uploader classOptions={[]} replaceFileId={file.id} /></div>
                </details>
                <ConfirmForm className="mt-3" action={deleteSource} message="Delete this file from the library and from storage? Class links are removed. Citation names already typed on facts stay.">
                  <input type="hidden" name="id" value={file.id} />
                  <button className="text-sm text-danger underline" type="submit">Delete file</button>
                </ConfirmForm>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
