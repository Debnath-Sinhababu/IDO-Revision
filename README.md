# IDO Study Hub

Personal study app for WBPSC Industrial Development Officer preparation. The screens run on your Mac. Notes, facts, MCQs, and files live in a Supabase project you create. There is no bundled study material and no AI call.

The three opening subjects are inserted once, the first time the library opens. Add, rename, archive, or delete subjects in the app after that. A new subject uses the same classes, import, quiz, and revision screens. Nothing in the app assumes the list stays at three. There is no sign-in page.

## Run it

```bash
cd ido-study-hub
cp .env.example .env.local
npm install
npm run dev
```

`npm run dev` and `npm run build` set `NODE_OPTIONS=--experimental-require-module`. This Node 22.9 install needs that flag so Tailwind can load its helper. Node 22.12 or newer can run `next dev` and `next build` without it.

Open http://localhost:3000. The setup page lists the remaining steps if `.env.local` is empty.

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

## Supabase, done once

1. Create a project.
2. In Project Settings → API, copy the project URL and the anon (or publishable) key into `.env.local` as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Do not put the service role key in this app.
3. In the SQL Editor, run `supabase/migrations/20261126120000_init.sql` once. It creates tables, row security, the private `ido-study-files` bucket, and the import and backup functions.
4. If that file was already run when the app required a user, also run `supabase/migrations/20261126190000_local_access.sql` once.
5. Open the app. The three default subjects appear. Deleting one does not create it again.

The interface is not an offline copy of the database. Without a network connection to Supabase, pages that read study rows cannot load.

## Where to change behaviour

| Change | Where |
| --- | --- |
| Add a subject | Subjects page. No code change. |
| Suggested fact category or trick type | `lib/domain/constants.ts` |
| Class status, importance, recall, or MCQ difficulty | The same constants, a new SQL `CHECK` in a migration, and `lib/validation/study-pack.ts` if import should accept it |
| Revision spacing and the “why this class” score | `lib/revision/schedule.ts` and `lib/revision/plan.ts`. Settings stores the day counts. |
| Study pack shape | `docs/STUDY_PACK_JSON_SCHEMA.md` and `lib/validation/study-pack.ts` |
| A sidebar item | `NAV_ITEMS` in `lib/domain/constants.ts`, plus a page under `app/(app)/` |
| A new table | Checklist at the top of `supabase/migrations/20261126120000_init.sql` |

## Import, export, backup

Import a class JSON from the class page. Preview runs before anything is written. Merge keeps existing rows. Replace rewrites notes, facts, tricks, and MCQs for that class and deletes quiz history for removed questions.

Export a class from the class page and a subject from the subject page. Fact Bank downloads `facts.csv`. MCQs download from `/api/export/mcqs`. Settings downloads the full JSON backup.

Restore asks you to type `MERGE` or `REPLACE`. Merge inserts rows whose ids are new and leaves existing ids untouched. A name that already exists stops the merge. Replace deletes this account’s study rows and inserts the backup. Files already in storage are not deleted by restore.

## What is intentionally absent

No demo questions. No sign-in. No ZIP of PDFs. Topic-level due dates can be stored later; the planner schedules classes, and topics appear when quiz accuracy on them is low.
