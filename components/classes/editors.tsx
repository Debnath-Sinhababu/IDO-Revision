import { deleteFact, deleteMcq, deleteTrick, saveFact, saveMcq, saveTrick } from "@/lib/actions/content";
import { CONFIDENCE_LEVELS, CONFIDENCE_LABELS, IMPORTANCE_LABELS, IMPORTANCE_LEVELS, MCQ_DIFFICULTIES, OPTION_KEYS, SUGGESTED_FACT_CATEGORIES, SUGGESTED_TRICK_TYPES } from "@/lib/domain/constants";
import { formatPages } from "@/lib/domain/pages";
import type { FactRecord, McqRecord, TrickRecord } from "@/lib/data/workspace";
import { ActionForm } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { inputClass } from "@/components/ui/button";
import { ConfirmForm } from "@/components/ui/confirm-form";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

type Shared = {
  classId: string;
  topics: { id: string; name: string }[];
  library: { id: string; fileName: string }[];
  categories: string[];
};

export function FactEditor({ fact, shared }: { fact?: FactRecord; shared: Shared }) {
  return (
    <ActionForm action={saveFact} className="grid gap-3 md:grid-cols-2">
      <input type="hidden" name="classId" value={shared.classId} />
      {fact ? <input type="hidden" name="id" value={fact.id} /> : null}
      <Field label="Title"><input className={inputClass} name="title" defaultValue={fact?.title} required /></Field>
      <Field label="Value"><input className={inputClass} name="value" defaultValue={fact?.value} /></Field>
      <Field label="Category">
        <input className={inputClass} name="category" list="fact-categories" defaultValue={fact?.category ?? "Other"} />
        <datalist id="fact-categories">
          {[...SUGGESTED_FACT_CATEGORIES, ...shared.categories].map((category) => <option key={category} value={category} />)}
        </datalist>
      </Field>
      <Field label="Year"><input className={inputClass} name="year" defaultValue={fact?.year ?? ""} inputMode="numeric" /></Field>
      <TopicFields topics={shared.topics} topicId={fact?.topicId} />
      <Field label="Importance">
        <select className={inputClass} name="importance" defaultValue={fact?.importance ?? "medium"}>
          {IMPORTANCE_LEVELS.map((level) => <option key={level} value={level}>{IMPORTANCE_LABELS[level]}</option>)}
        </select>
      </Field>
      <Field label="Confidence">
        <select className={inputClass} name="confidence" defaultValue={fact?.confidence ?? "not_rated"}>
          {CONFIDENCE_LEVELS.map((level) => <option key={level} value={level}>{CONFIDENCE_LABELS[level]}</option>)}
        </select>
      </Field>
      <Field label="Memory trick"><textarea className={inputClass} name="memoryTrick" defaultValue={fact?.memoryTrick} rows={2} /></Field>
      <SourceFields library={shared.library} sourceFileId={fact?.sourceFileId} sourceFileName={fact?.sourceFileName} pageStart={fact?.pageStart} pageEnd={fact?.pageEnd} />
      <div className="md:col-span-2"><SubmitButton>{fact ? "Update fact" : "Add fact"}</SubmitButton></div>
    </ActionForm>
  );
}

export function FactRow({ fact, shared }: { fact: FactRecord; shared: Shared }) {
  return (
    <article className="rounded-lg border border-line p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium" dir="auto">{fact.title}</p>
          <p dir="auto">{fact.value}</p>
          <p className="mt-1 text-xs text-muted">{fact.category} · {formatPages(fact.pageStart, fact.pageEnd)} {fact.sourceFileName}</p>
        </div>
        <Badge tone={fact.importance}>{IMPORTANCE_LABELS[fact.importance]}</Badge>
      </div>
      <details className="mt-2">
        <summary className="cursor-pointer text-sm">Edit</summary>
        <div className="mt-3"><FactEditor fact={fact} shared={shared} /></div>
      </details>
      <ConfirmForm action={deleteFact} message="Delete this fact?" className="mt-2">
        <input type="hidden" name="id" value={fact.id} />
        <input type="hidden" name="classId" value={shared.classId} />
        <button className="text-sm text-danger underline" type="submit">Delete</button>
      </ConfirmForm>
    </article>
  );
}

export function TrickEditor({ trick, facts, shared }: { trick?: TrickRecord; facts: FactRecord[]; shared: Shared }) {
  return (
    <ActionForm action={saveTrick} className="grid gap-3">
      <input type="hidden" name="classId" value={shared.classId} />
      {trick ? <input type="hidden" name="id" value={trick.id} /> : null}
      <Field label="Title"><input className={inputClass} name="title" defaultValue={trick?.title} required /></Field>
      <Field label="Type">
        <input className={inputClass} name="trickType" list="trick-types" defaultValue={trick?.trickType ?? "other"} />
        <datalist id="trick-types">{SUGGESTED_TRICK_TYPES.map((type) => <option key={type} value={type} />)}</datalist>
      </Field>
      <Field label="Mnemonic"><textarea className={inputClass} name="mnemonic" defaultValue={trick?.mnemonic} rows={2} /></Field>
      <Field label="How to decode it"><textarea className={inputClass} name="explanation" defaultValue={trick?.explanation} rows={2} /></Field>
      <TopicFields topics={shared.topics} topicId={trick?.topicId} />
      <Field label="Importance">
        <select className={inputClass} name="importance" defaultValue={trick?.importance ?? "medium"}>
          {IMPORTANCE_LEVELS.map((level) => <option key={level} value={level}>{IMPORTANCE_LABELS[level]}</option>)}
        </select>
      </Field>
      <fieldset>
        <legend className="text-sm font-medium">Related facts</legend>
        <div className="mt-2 max-h-40 space-y-1 overflow-auto">
          {facts.map((fact) => (
            <label key={fact.id} className="flex gap-2 text-sm">
              <input type="checkbox" name="factId" value={fact.id} defaultChecked={trick?.factIds.includes(fact.id)} />
              <span>{fact.title}: {fact.value}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <SourceFields library={shared.library} sourceFileId={trick?.sourceFileId} sourceFileName={trick?.sourceFileName} pageStart={trick?.pageStart} pageEnd={trick?.pageEnd} />
      <SubmitButton>{trick ? "Update trick" : "Add trick"}</SubmitButton>
    </ActionForm>
  );
}

export function McqEditor({ mcq, shared }: { mcq?: McqRecord; shared: Shared }) {
  return (
    <ActionForm action={saveMcq} className="grid gap-3">
      <input type="hidden" name="classId" value={shared.classId} />
      {mcq ? <input type="hidden" name="id" value={mcq.id} /> : null}
      <Field label="Question"><textarea className={inputClass} name="question" defaultValue={mcq?.question} required rows={3} /></Field>
      {OPTION_KEYS.map((key) => (
        <Field key={key} label={`Option ${key}`}>
          <input className={inputClass} name={`option${key}`} defaultValue={mcq?.options.find((option) => option.key === key)?.text} required />
        </Field>
      ))}
      <Field label="Correct option">
        <select className={inputClass} name="correctOption" defaultValue={mcq?.correctOption ?? "A"}>
          {OPTION_KEYS.map((key) => <option key={key}>{key}</option>)}
        </select>
      </Field>
      <Field label="Explanation"><textarea className={inputClass} name="explanation" defaultValue={mcq?.explanation} rows={2} /></Field>
      <Field label="Difficulty">
        <select className={inputClass} name="difficulty" defaultValue={mcq?.difficulty ?? "medium"}>
          {MCQ_DIFFICULTIES.map((level) => <option key={level} value={level}>{level}</option>)}
        </select>
      </Field>
      <Field label="Tags"><input className={inputClass} name="tags" defaultValue={mcq?.tags.join(", ")} placeholder="comma separated" /></Field>
      <TopicFields topics={shared.topics} topicId={mcq?.topicId} />
      <SourceFields library={shared.library} sourceFileId={mcq?.sourceFileId} sourceFileName={mcq?.sourceFileName} pageStart={mcq?.pageStart} pageEnd={mcq?.pageEnd} />
      <SubmitButton>{mcq ? "Update MCQ" : "Add MCQ"}</SubmitButton>
    </ActionForm>
  );
}

export function DeleteMcq({ id, classId }: { id: string; classId: string }) {
  return (
    <ConfirmForm action={deleteMcq} message="Delete this MCQ?">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="classId" value={classId} />
      <button className="text-sm text-danger underline" type="submit">Delete</button>
    </ConfirmForm>
  );
}

export function DeleteTrick({ id, classId }: { id: string; classId: string }) {
  return (
    <ConfirmForm action={deleteTrick} message="Delete this memory trick?">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="classId" value={classId} />
      <button className="text-sm text-danger underline" type="submit">Delete</button>
    </ConfirmForm>
  );
}

function TopicFields({ topics, topicId }: { topics: { id: string; name: string }[]; topicId?: string | null }) {
  return (
    <>
      <Field label="Topic">
        <select className={inputClass} name="topicId" defaultValue={topicId ?? ""}>
          <option value="">None</option>
          {topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}</option>)}
        </select>
      </Field>
      <Field label="Or a new topic" hint="Saved on this subject and linked to the class.">
        <input className={inputClass} name="newTopic" />
      </Field>
    </>
  );
}

function SourceFields({
  library,
  sourceFileId,
  sourceFileName,
  pageStart,
  pageEnd,
}: {
  library: { id: string; fileName: string }[];
  sourceFileId?: string | null;
  sourceFileName?: string;
  pageStart?: number | null;
  pageEnd?: number | null;
}) {
  return (
    <>
      <Field label="Linked file">
        <select className={inputClass} name="sourceFileId" defaultValue={sourceFileId ?? ""}>
          <option value="">None</option>
          {library.map((file) => <option key={file.id} value={file.id}>{file.fileName}</option>)}
        </select>
      </Field>
      <Field label="Citation file name"><input className={inputClass} name="sourceFileName" defaultValue={sourceFileName} /></Field>
      <Field label="Page start"><input className={inputClass} name="pageStart" defaultValue={pageStart ?? ""} inputMode="numeric" /></Field>
      <Field label="Page end"><input className={inputClass} name="pageEnd" defaultValue={pageEnd ?? ""} inputMode="numeric" /></Field>
    </>
  );
}
