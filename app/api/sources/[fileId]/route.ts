import { STORAGE_BUCKET } from "@/lib/domain/constants";
import { isUuid } from "@/lib/domain/text";
import { requireUser } from "@/lib/supabase/server";

export async function GET(request: Request, context: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await context.params;
  if (!isUuid(fileId)) return new Response("File not found.", { status: 404 });
  const { supabase } = await requireUser();
  const file = await supabase.from("source_files").select("storage_path, file_name, mime_type").eq("id", fileId).maybeSingle();
  if (file.error || !file.data) return new Response("That file is not in your library.", { status: 404 });
  const url = new URL(request.url);
  const download = url.searchParams.get("download") === "1";
  if (url.searchParams.get("inline") === "1") {
    const stored = await supabase.storage.from(STORAGE_BUCKET).download(file.data.storage_path);
    if (stored.error || !stored.data) return new Response("The file could not be opened. It may have been removed from storage.", { status: 404 });
    const bytes = await stored.data.arrayBuffer();
    const filename = file.data.file_name.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_");
    return new Response(bytes, {
      headers: {
        "Content-Type": file.data.mime_type || "application/octet-stream",
        "Content-Disposition": `inline; filename="${filename}"`,
        "Cache-Control": "private, max-age=60",
      },
    });
  }
  const signed = await supabase.storage.from(STORAGE_BUCKET).createSignedUrl(
    file.data.storage_path,
    60,
    download ? { download: file.data.file_name } : undefined,
  );
  if (signed.error || !signed.data) {
    return new Response("The file could not be opened. It may have been removed from storage.", { status: 404 });
  }
  return Response.redirect(signed.data.signedUrl);
}
