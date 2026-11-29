"use client";

import { useState } from "react";
import { commitStudyPack, previewStudyPack } from "@/lib/actions/import";
import type { ImportPreview } from "@/lib/import/types";
import { Button, inputClass } from "@/components/ui/button";

export function ImportWizard({ classId, subjectName }: { classId: string; subjectName: string }) {
  const [open, setOpen] = useState(false);
  const [jsonText, setJsonText] = useState("");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [destination, setDestination] = useState<"current" | "new-class" | "new-subject">("current");
  const [subjectId, setSubjectId] = useState("");
  const [subjectNameInput, setSubjectNameInput] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [href, setHref] = useState("");

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setMessage("");
    try {
      const text = await file.text();
      setJsonText(text);
      const result = await previewStudyPack(classId, text);
      setPreview(result);
      setTitle(result.classTitle ?? "");
      setSubjectId(result.subjects[0]?.id ?? "");
    } catch {
      setMessage("The file could not be checked. Confirm the database setup, then try again.");
    } finally {
      setBusy(false);
    }
  }

  async function commit() {
    if (!jsonText) return;
    setBusy(true);
    let result;
    try {
      result = await commitStudyPack({
      jsonText,
      mode: destination === "current" ? mode : "merge",
      skipDuplicates,
      target:
        destination === "current"
          ? { kind: "class", classId }
          : destination === "new-class"
            ? { kind: "new-class", subjectId, title, classNumber: preview?.classNumber ?? null }
            : { kind: "new-subject", subjectName: subjectNameInput, title, classNumber: preview?.classNumber ?? null },
    });
    } catch {
      setBusy(false);
      setMessage("The import did not finish.");
      return;
    }
    setBusy(false);
    setMessage(result.message);
    setHref(result.href ?? "");
  }

  return (
    <div>
      <Button type="button" onClick={() => setOpen(true)}>Import study pack</Button>
      {open ? (
        <div className="fixed inset-0 z-40 flex items-start justify-center overflow-auto bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="import-title">
          <div className="mt-8 w-full max-w-2xl rounded-xl bg-card p-5">
            <div className="flex items-start justify-between gap-3">
              <h2 id="import-title" className="text-lg font-semibold">Import study pack</h2>
              <button type="button" className="text-sm underline" onClick={() => setOpen(false)}>Close</button>
            </div>
            <p className="mt-1 text-sm text-muted">Current subject: {subjectName}. The file is checked before anything is saved.</p>
            <input className="mt-4 block text-sm" type="file" accept="application/json,.json" onChange={(event) => onFile(event.target.files?.[0])} />
            {busy ? <p className="mt-3 text-sm">Checking the file…</p> : null}
            {preview ? <Preview preview={preview} /> : null}
            {preview?.ok ? (
              <div className="mt-4 space-y-3 text-sm">
                <label className="flex gap-2"><input type="radio" checked={destination === "current"} onChange={() => setDestination("current")} /> Import into this class</label>
                {destination === "current" ? (
                  <label className="flex gap-2"><input type="radio" name="mode" checked={mode === "merge"} onChange={() => setMode("merge")} /> Merge, keep what is already here</label>
                ) : null}
                {destination === "current" ? (
                  <label className="flex gap-2">
                    <input type="radio" name="mode" checked={mode === "replace"} disabled={!preview.canReplace} onChange={() => setMode("replace")} />
                    Replace notes, facts, tricks, and MCQs. Class details and PDFs stay. Quiz history for removed questions is deleted.
                  </label>
                ) : null}
                <label className="flex gap-2"><input type="radio" checked={destination === "new-class"} onChange={() => setDestination("new-class")} /> Create a new class</label>
                <label className="flex gap-2"><input type="radio" checked={destination === "new-subject"} onChange={() => setDestination("new-subject")} /> Create a new subject and class</label>
                {destination === "new-class" ? (
                  <select className={inputClass} value={subjectId} onChange={(event) => setSubjectId(event.target.value)} aria-label="Subject for the new class">
                    {preview.subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
                  </select>
                ) : null}
                {destination === "new-subject" ? (
                  <input className={inputClass} value={subjectNameInput} onChange={(event) => setSubjectNameInput(event.target.value)} placeholder="New subject name" aria-label="New subject name" />
                ) : null}
                {destination !== "current" ? (
                  <input className={inputClass} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Class title" aria-label="Class title" />
                ) : null}
                <label className="flex gap-2"><input type="checkbox" checked={skipDuplicates} onChange={(event) => setSkipDuplicates(event.target.checked)} /> Skip likely duplicates when merging</label>
                <Button type="button" disabled={busy || (mode === "replace" && !preview.canReplace)} onClick={commit}>
                  {mode === "replace" && destination === "current" ? "Replace study pack" : "Import"}
                </Button>
              </div>
            ) : null}
            {message ? (
              <p className="mt-3 text-sm">
                {message} {href ? <a className="underline" href={href}>Open the class</a> : null}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Preview({ preview }: { preview: ImportPreview }) {
  return (
    <div className="mt-4 rounded-lg border border-line p-3 text-sm">
      <p>{preview.factCount} facts · {preview.trickCount} memory tricks · {preview.mcqCount} MCQs · {preview.topicCount} topics</p>
      {preview.notesPreview ? <p className="mt-2 text-muted">{preview.notesPreview}</p> : null}
      {preview.errors.map((error) => <p key={`${error.path}-${error.message}`} className="mt-2 text-danger">{error.path}: {error.message}</p>)}
      {preview.warnings.map((warning) => <p key={warning} className="mt-2 text-warn">{warning}</p>)}
      {preview.normalizations.slice(0, 4).map((note) => <p key={note} className="mt-1 text-muted">{note}</p>)}
    </div>
  );
}
