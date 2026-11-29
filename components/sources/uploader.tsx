"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { finalizeUpload, prepareUpload, replaceSourceFile } from "@/lib/actions/sources";
import { createBrowserSupabase } from "@/lib/supabase/browser";
import { STORAGE_BUCKET } from "@/lib/domain/constants";
import { Button, inputClass } from "@/components/ui/button";

export function Uploader({
  classOptions,
  lockedClassId,
  replaceFileId,
}: {
  classOptions: { id: string; label: string }[];
  lockedClassId?: string;
  replaceFileId?: string;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [duplicateId, setDuplicateId] = useState("");

  async function onSubmit(formData: FormData) {
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      setMessage("Choose a file.");
      return;
    }
    setBusy(true);
    setMessage("");
    const checksum = await sha256(file);
    const prepared = await prepareUpload({ fileName: file.name, mimeType: file.type, size: file.size, checksum });
    if (prepared.status !== "ready" && prepared.status !== "duplicate") {
      setBusy(false);
      setMessage(prepared.message);
      return;
    }
    if (prepared.status === "duplicate") {
      setBusy(false);
      setDuplicateId(prepared.fileId);
      setMessage(`${prepared.fileName} is already in the library.`);
      return;
    }
    const supabase = createBrowserSupabase();
    const uploaded = await supabase.storage.from(STORAGE_BUCKET).upload(prepared.storagePath, file, {
      contentType: prepared.mimeType,
      upsert: false,
    });
    if (uploaded.error) {
      setBusy(false);
      setMessage("The upload did not finish. Check the private storage bucket and try again.");
      return;
    }
    const classIds = lockedClassId ? [lockedClassId] : formData.getAll("classId").map(String);
    const saved = replaceFileId
      ? await replaceSourceFile({
          fileId: replaceFileId,
          storagePath: prepared.storagePath,
          fileName: file.name,
          mimeType: prepared.mimeType,
          size: file.size,
          checksum,
        })
      : await finalizeUpload({
          fileId: prepared.fileId,
          storagePath: prepared.storagePath,
          fileName: file.name,
          mimeType: prepared.mimeType,
          size: file.size,
          checksum,
          notes: String(formData.get("notes") ?? ""),
          classIds,
        });
    setBusy(false);
    setMessage(saved.message);
    if (saved.status === "success") router.refresh();
  }

  return (
    <form action={onSubmit} className="space-y-3">
      <input name="file" type="file" accept=".pdf,.doc,.docx,.txt,.md,application/pdf,text/plain" aria-label="Source file" />
      {replaceFileId ? null : (
        <textarea name="notes" className={inputClass} rows={2} placeholder="Optional note about this file" aria-label="File note" />
      )}
      {!lockedClassId && !replaceFileId && classOptions.length > 0 ? (
        <fieldset>
          <legend className="text-sm font-medium">Link to classes</legend>
          <div className="mt-2 max-h-36 space-y-1 overflow-auto">
            {classOptions.map((item) => (
              <label key={item.id} className="flex gap-2 text-sm">
                <input type="checkbox" name="classId" value={item.id} /> {item.label}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <Button type="submit" disabled={busy}>{busy ? "Uploading…" : replaceFileId ? "Replace file" : "Upload"}</Button>
      {message ? <p className="text-sm" role="status">{message}</p> : null}
      {duplicateId && lockedClassId ? (
        <p className="text-sm">Use “Link an existing file” on this class if you want to attach it without uploading again.</p>
      ) : null}
    </form>
  );
}

async function sha256(file: File) {
  const bytes = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
