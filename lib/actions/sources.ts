"use server";

import { ALLOWED_UPLOADS, MAX_UPLOAD_BYTES, STORAGE_BUCKET } from "@/lib/domain/constants";
import { isUuid, safeFileName } from "@/lib/domain/text";
import { refreshStudy } from "@/lib/data/refresh";
import { assertNoError } from "@/lib/errors";
import { requireUser } from "@/lib/supabase/server";
import { failed } from "@/lib/actions/run";

export async function prepareUpload(input: { fileName: string; mimeType: string; size: number; checksum: string }) {
  if (!input.fileName || input.size <= 0) return failed("Choose a file.");
  if (input.size > MAX_UPLOAD_BYTES) return failed("Files must be 50 MB or smaller.");
  const mime = allowedMime(input.fileName, input.mimeType);
  if (!mime) return failed("Upload a PDF, Word document, or text file.");
  const { supabase, user } = await requireUser();
  if (input.checksum) {
    const existing = await supabase.from("source_files").select("id, file_name").eq("checksum", input.checksum).maybeSingle();
    assertNoError(existing.error);
    if (existing.data) {
      return { status: "duplicate" as const, message: "This file is already in your library.", fileId: existing.data.id as string, fileName: existing.data.file_name as string };
    }
  }
  const fileId = crypto.randomUUID();
  return {
    status: "ready" as const,
    message: "",
    fileId,
    storagePath: `${user.id}/${fileId}/${safeFileName(input.fileName)}`,
    mimeType: mime,
  };
}

export async function finalizeUpload(input: {
  fileId: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
  size: number;
  checksum: string;
  notes: string;
  classIds: string[];
}) {
  const { supabase, user } = await requireUser();
  if (!input.storagePath.startsWith(`${user.id}/`)) return failed("The upload path was not accepted.");
  const inserted = await supabase.from("source_files").insert({
    id: input.fileId,
    user_id: user.id,
    file_name: safeFileName(input.fileName),
    storage_path: input.storagePath,
    mime_type: input.mimeType,
    size_bytes: input.size,
    checksum: input.checksum || null,
    notes: input.notes,
  });
  if (inserted.error) {
    await supabase.storage.from(STORAGE_BUCKET).remove([input.storagePath]);
    assertNoError(inserted.error);
  }
  const classIds = input.classIds.filter(isUuid);
  if (classIds.length > 0) {
    const linked = await supabase.from("class_sources").insert(
      classIds.map((classId) => ({ class_id: classId, source_file_id: input.fileId, user_id: user.id })),
    );
    assertNoError(linked.error);
  }
  refreshStudy();
  return { status: "success" as const, message: "File added to the library." };
}

export async function replaceSourceFile(input: {
  fileId: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
  size: number;
  checksum: string;
}) {
  const { supabase, user } = await requireUser();
  if (!isUuid(input.fileId) || !input.storagePath.startsWith(`${user.id}/`)) return failed("The file could not be replaced.");
  const existing = await supabase.from("source_files").select("id, storage_path").eq("id", input.fileId).maybeSingle();
  assertNoError(existing.error);
  if (!existing.data) return failed("That file is no longer in the library.");
  const updated = await supabase
    .from("source_files")
    .update({
      file_name: safeFileName(input.fileName),
      storage_path: input.storagePath,
      mime_type: input.mimeType,
      size_bytes: input.size,
      checksum: input.checksum || null,
    })
    .eq("id", input.fileId);
  assertNoError(updated.error);
  if (existing.data.storage_path !== input.storagePath) {
    await supabase.storage.from(STORAGE_BUCKET).remove([existing.data.storage_path]);
  }
  refreshStudy();
  return { status: "success" as const, message: "File replaced. Existing links still point at this library item." };
}

export async function deleteSource(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!isUuid(id)) return;
  const { supabase } = await requireUser();
  const existing = await supabase.from("source_files").select("storage_path").eq("id", id).maybeSingle();
  assertNoError(existing.error);
  if (!existing.data) return;
  const deleted = await supabase.from("source_files").delete().eq("id", id);
  assertNoError(deleted.error);
  await supabase.storage.from(STORAGE_BUCKET).remove([existing.data.storage_path]);
  refreshStudy();
}

export async function updateSourceNotes(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!isUuid(id)) return;
  const { supabase } = await requireUser();
  const updated = await supabase.from("source_files").update({ notes: String(formData.get("notes") ?? "") }).eq("id", id);
  assertNoError(updated.error);
  refreshStudy();
}

function allowedMime(fileName: string, mimeType: string): string | null {
  const extension = fileName.toLowerCase().match(/\.[a-z0-9]+$/)?.[0] ?? "";
  const match = ALLOWED_UPLOADS.find((item) => item.extensions.some((ext) => ext === extension));
  if (!match) return null;
  if (!mimeType || mimeType === "application/octet-stream") return match.mime;
  return match.mime === mimeType ? mimeType : match.mime;
}
