"use client";

import { useEffect, useRef, useState } from "react";
import type { ActionState } from "@/lib/actions/state";
import { MarkdownView } from "@/components/markdown/markdown-view";

export function NotesEditor({
  classId,
  initial,
  save,
  label,
}: {
  classId: string;
  initial: string;
  save: (classId: string, markdown: string) => Promise<ActionState>;
  label: string;
}) {
  const [value, setValue] = useState(initial);
  const [preview, setPreview] = useState(false);
  const [state, setState] = useState<"Saved" | "Unsaved" | "Saving…" | "Could not save">("Saved");
  const dirty = useRef(false);
  const request = useRef(0);

  useEffect(() => {
    if (!dirty.current) return;
    const current = ++request.current;
    const handle = setTimeout(async () => {
      setState("Saving…");
      const result = await save(classId, value);
      if (current !== request.current) return;
      setState(result.status === "success" ? "Saved" : "Could not save");
    }, 700);
    return () => clearTimeout(handle);
  }, [value, classId, save]);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-sm text-muted" role="status">{label}: {state}</p>
        <button className="text-sm underline" type="button" onClick={() => setPreview((current) => !current)}>
          {preview ? "Edit" : "Preview"}
        </button>
      </div>
      {preview ? (
        <div className="min-h-48 rounded-lg border border-line bg-white p-4">
          <MarkdownView markdown={value} />
        </div>
      ) : (
        <textarea
          className="min-h-72 w-full rounded-lg border border-line bg-white p-3 text-sm outline-none focus:border-accent"
          dir="auto"
          value={value}
          aria-label={label}
          onChange={(event) => {
            dirty.current = true;
            setState("Unsaved");
            setValue(event.target.value);
          }}
        />
      )}
    </div>
  );
}
