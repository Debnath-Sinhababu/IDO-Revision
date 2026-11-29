"use client";

import { useState } from "react";
import { previewBackup, restoreBackup } from "@/lib/actions/settings";
import { Button, inputClass } from "@/components/ui/button";

export function RestoreForm() {
  const [jsonText, setJsonText] = useState("");
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [counts, setCounts] = useState<{ table: string; count: number }[]>([]);
  const [busy, setBusy] = useState(false);

  async function onFile(file: File | undefined) {
    if (!file) return;
    const text = await file.text();
    setJsonText(text);
    setBusy(true);
    const preview = await previewBackup(text);
    setBusy(false);
    setMessage(preview.message);
    setCounts(preview.counts);
  }

  async function restore() {
    setBusy(true);
    const result = await restoreBackup({ jsonText, mode, confirmation });
    setBusy(false);
    setMessage(result.message);
  }

  const expected = mode === "replace" ? "REPLACE" : "MERGE";

  return (
    <div className="space-y-3 text-sm">
      <input type="file" accept="application/json,.json" aria-label="Backup file" onChange={(event) => onFile(event.target.files?.[0])} />
      <label className="flex gap-2"><input type="radio" checked={mode === "merge"} onChange={() => setMode("merge")} /> Merge. New ids are added. Existing ids are left as they are. A matching name stops the restore.</label>
      <label className="flex gap-2"><input type="radio" checked={mode === "replace"} onChange={() => setMode("replace")} /> Replace. Study rows for this account are deleted, then the backup is inserted. Files in storage stay.</label>
      {counts.length > 0 ? (
        <ul className="grid grid-cols-2 gap-1 text-xs text-muted">
          {counts.filter((row) => row.count > 0).map((row) => <li key={row.table}>{row.table}: {row.count}</li>)}
        </ul>
      ) : null}
      <label className="block">
        Type {expected} to confirm
        <input className={`${inputClass} mt-1`} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} aria-label="Confirmation" />
      </label>
      <Button type="button" variant={mode === "replace" ? "danger" : "primary"} disabled={busy || !jsonText || confirmation !== expected} onClick={restore}>
        {busy ? "Working…" : mode === "replace" ? "Replace library" : "Merge backup"}
      </Button>
      {message ? <p role="status">{message}</p> : null}
    </div>
  );
}
