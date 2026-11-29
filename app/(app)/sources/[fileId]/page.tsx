import Link from "next/link";
import { notFound } from "next/navigation";
import { STORAGE_BUCKET } from "@/lib/domain/constants";
import { formatBytes, isUuid } from "@/lib/domain/text";
import { previewDocument } from "@/lib/sources/preview";
import { requireUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shared/page-header";

export const dynamic = "force-dynamic";

export default async function SourceFilePage({ params }: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await params;
  if (!isUuid(fileId)) notFound();
  const { supabase } = await requireUser();
  const file = await supabase
    .from("source_files")
    .select("id, file_name, mime_type, storage_path, size_bytes")
    .eq("id", fileId)
    .maybeSingle();
  if (file.error || !file.data) notFound();

  const links = await supabase
    .from("class_sources")
    .select("classes(id, title, subject_id)")
    .eq("source_file_id", fileId);
  const classes = (links.data ?? []).flatMap((row) => {
    const linked = row.classes as { id: string; title: string; subject_id: string } | { id: string; title: string; subject_id: string }[] | null;
    if (!linked) return [];
    return Array.isArray(linked) ? linked : [linked];
  });

  const downloaded = await supabase.storage.from(STORAGE_BUCKET).download(file.data.storage_path);
  const preview = downloaded.data
    ? await previewDocument(file.data.file_name, file.data.mime_type, Buffer.from(await downloaded.data.arrayBuffer()))
    : { kind: "download" as const, reason: "The file is listed, but the stored copy could not be opened." };

  return (
    <div>
      <PageHeader
        title={file.data.file_name}
        description={`${formatBytes(file.data.size_bytes)} · saved in the library`}
        actions={
          <a className="underline text-sm" href={`/api/sources/${file.data.id}?download=1`}>
            Download
          </a>
        }
      />
      {classes.length > 0 ? (
        <p className="mb-4 text-sm">
          Class:{" "}
          {classes.map((item, index) => (
            <span key={item.id}>
              {index > 0 ? ", " : ""}
              <Link className="underline" href={`/subjects/${item.subject_id}/classes/${item.id}?tab=sources`}>
                {item.title}
              </Link>
            </span>
          ))}
        </p>
      ) : null}
      {preview.kind === "html" ? (
        <article className="markdown rounded-xl border border-line bg-card p-5 text-sm" dir="auto" dangerouslySetInnerHTML={{ __html: preview.html }} />
      ) : null}
      {preview.kind === "text" ? (
        <pre className="whitespace-pre-wrap rounded-xl border border-line bg-card p-5 text-sm" dir="auto">
          {preview.text}
        </pre>
      ) : null}
      {preview.kind === "pdf" ? (
        <iframe className="h-[75vh] w-full rounded-xl border border-line bg-card" title={file.data.file_name} src={`/api/sources/${file.data.id}?inline=1`} />
      ) : null}
      {preview.kind === "download" ? (
        <div className="rounded-xl border border-dashed border-line bg-card px-5 py-8">
          <p className="text-sm">{preview.reason}</p>
        </div>
      ) : null}
    </div>
  );
}
