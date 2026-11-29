# Study pack JSON, version 1.0

A study pack is one class. Import it from the class page. The checker accepts camelCase and a few snake_case aliases, then saves one transaction. Unknown fields are ignored.

`docs/examples/study-pack.sample.json` is a shape example. It is not exam content.

## Top level

| Field | Required | Notes |
| --- | --- | --- |
| `schemaVersion` | yes | Must be `"1.0"`. |
| `subject.name` | no | Compared with the open class. A mismatch is a warning. Used when you create a new subject from the import dialog. |
| `class.title` | no | Same warning behaviour. Used as the title when creating a class. |
| `class.number` | no | Whole number or numeric string. |
| `topics` | no | Strings, or `{ "name": "..." }`. Topics named on facts, tricks, and MCQs are added too. |
| `notes.quickConceptNotes` | no | Markdown. |
| `notes.oneMinuteRevision` | no | Markdown. Separate from the concept notes. |
| `facts` | no | At most 2,000. |
| `memoryTricks` | no | At most 500. |
| `mcqs` | no | At most 2,000. The whole file must be 2 MB or smaller. |

## Fact

`title` is required. `value`, `category`, `year`, `topic`, and `memoryTrick` are optional.

`importance` is `high`, `medium`, or `low`. `normal` is stored as `medium`.

`confidence` is `easy`, `moderate`, `difficult`, or omitted (`not_rated`). `normal` and `medium` become `moderate`. `hard` becomes `difficult`.

`source.fileName` is a citation. `source.page` may be `4`, `"4"`, `"4-6"`, or `"pp. 4-6"`. `source.pageEnd` can set the end when `page` is a single number. `source.pages` is an alias of `page`.

Categories are free text. Suggested values: Year, Person, Act/Law, Number/Percentage, Organisation, Location, First/Largest/Longest, Definition, Other.

## Memory trick

`title` is required. `trickType` is free text up to 40 characters. Suggested values: timeline, acronym, association, story, comparison, other.

`factTitles` is a list of fact titles in the same class. Matching is case-insensitive. A title that matches nothing is still stored; the trick then shows as unlinked until you attach a fact.

## MCQ

`question` is required. `options` must be exactly four objects with keys `A`, `B`, `C`, and `D`, in any order, and every option needs text. `correctOption` is `A`, `B`, `C`, or `D`.

`difficulty` is `easy`, `medium`, or `hard`. `moderate` and `normal` become `medium`. `difficult` becomes `hard`. This is separate from fact confidence.

`tags` is a list of up to 12 strings.

## Merge and replace

Merge keeps the class and appends notes after a `---` divider when both sides have text. With “skip likely duplicates”, a fact matches on title plus value, a trick on title, and an MCQ on the question.

Replace deletes facts, tricks, and MCQs for that class, including quiz attempts on the removed questions. Class title, status, revision history, and linked PDFs stay. An empty file cannot replace a pack.

A pack with no notes, facts, tricks, or MCQs imports as a warning and does not mark the class ready.

## Subject export

`/api/export/subject/:id` downloads `{ schemaVersion, exportType: "subject", subject, packs }`. Each item in `packs` is a class study pack and can be imported on its own. The bundle itself is not an import file.

## Adding a field later

1. Accept it in `lib/validation/study-pack.ts`.
2. Write it in `import_study_pack` in the SQL migration (or a new migration).
3. Add the column with a default so older backups still restore.
4. Include it in `lib/export/pack.ts`.
