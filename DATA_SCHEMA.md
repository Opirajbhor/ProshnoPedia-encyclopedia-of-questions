# DATA_SCHEMA.md — database schema and content conventions

Question content lives in Supabase Postgres. The pipeline is:
sources → `public/data` (transient) → `pnpm data:load` → database → RPCs → app.

## Tables (content, read-only for clients)

| Table | Purpose | Key columns |
|---|---|---|
| `exams` | Exam tracks | `id`, `exam`, `name`, `name_bn`, `pattern_id`, `years int[]`, `question_count`, `position` |
| `subjects` | 11 subjects across both exams | `id`, `name`, `name_bn`, `topic_count` |
| `exam_patterns` | Marking rules per exam | `question_count`, `duration_minutes`, `marks_per_question`, `negative_mark_per_wrong`, `pass_percent` |
| `exam_sets` | One row per paper | `id`, `track_id`, `title`, `year`, `question_count` |
| `questions` | 8,350 MCQs | see below |
| `syllabus_chapters` | Chapter per track+subject | `id` (`track:subject:chapter`), `name`, `position` |
| `syllabus_topics` | Topic per chapter | `id` (`track:subject:topic`), `chapter_id`, `name`, `position` |
| `learning_materials` | Notes + curated links per topic | `topic_key` (`exam:subject:topic`), `kind` (`note`/`link`), `title`, `summary`, `content` (markdown subset), `source_name`, `source_url`, `position` |

### `questions`

```sql
id text pk,                 -- bcs-35-012 / ntrca-school-18-007
exam text,                  -- BCS | NTRCA
track_id text,              -- bcs | ntrca-school | ntrca-school2 | ntrca-college
exam_set text,              -- "35th BCS" / "18th NTRCA — School"
exam_number int, year int,
subject text, topic text,   -- topic is null: sources classify at subject level only
question text,              -- "" only for image-only questions
options text[4],            -- exactly four
answer int,                 -- 0..3, null when the source has no key (never guessed)
answer_letter text,         -- original A–D / a–d
explanation text,           -- verbatim source text, "" allowed
images text[], explanation_images text[],   -- public Storage URLs
difficulty text, flags text[], duplicate_of text, source jsonb
```

Constraints: `array_length(options,1)=4`; `answer` in 0..3 or null.

Indexes: `(track_id, subject)`, `exam_set`, `year`, `subject`, GIN on `flags`, GIN `tsvector(question||explanation)`,
GIN `pg_trgm(question)` (Bangla substring search).

## Personal tables (RLS: `auth.uid() = user_id`)

`progress`, `bookmarks`, `topic_progress`, `topic_notes`, `attempts` (JSONB payload), `settings` (JSONB payload).

## RPCs

- `get_manifest()` → tracks/subjects/counts/flags/duplicates/sources for the whole app.
- `get_patterns()` → marking patterns.
- `get_syllabus(p_track)` → nested subjects → chapters → topics.
- `get_track_questions(p_track)` → full question array for one track (one request, no row cap).
- `get_inventory()` → compact `{id, track, subject, examSet, year, topic, flags}` for analytics.
- `refresh_counts()` → denormalised counters (blocked by the safe-update guard; use the loader's REST version).

## Import pipeline

### Learning material

`content/<track>/<subject>.json` holds per-topic notes and links. `pnpm data:materials` replaces the rows for that
exam+subject (delete then insert), so editing a file and re-running is safe. Notes are short summaries written for
this app, each with a `source_url`; textbook text is not copied. Rendering uses a small markdown subset
(`## heading`, `- bullet`, `**bold**`) — no HTML injection.

`scripts/import/build-dataset.mjs` normalises the two source datasets into `public/data`:

1. Unknown/malformed rows are rejected with a recorded reason in `docs/import-report.json` — never dropped silently.
2. Mojibake (`à¦`, `à§`, `â€`, `Â`, `�`) rejects the row.
3. BCS `A–D` and NTRCA `a–d` become a 0-based index; blank keys become `null` + `missing-answer`.
4. NTRCA subject comes from each paper's own subject `range` (ranges differ per paper).
5. `year` only from real metadata (BCS `exam.date`, NTRCA subtitle); never inferred.
6. Duplicates compare normalised text; stems shorter than 24 chars also compare the sorted option set. A
   `answer-conflict` flag is raised only when the correct option **text** differs (option order is irrelevant).

`scripts/import/load-db.mjs` uploads figures to the public `question-images` bucket, upserts all rows, then
recomputes counters with filtered updates.

## Flags

`missing-answer`, `missing-explanation`, `image-question`, `duplicate`, `answer-conflict`, `empty-option`,
`empty-question-text`, `answer-out-of-range`.

## NTRCA syllabus structure

- `ntrca-school` and `ntrca-school2` share the official School topic list (10 Bangla, 8 English, 21 Mathematics,
  37 General Knowledge topics).
- `ntrca-college` uses the College list (Bangla adds title selection + practical grammar; English shifts to
  composition/articles/title; Mathematics adds Mensuration and Trigonometry).

## Licensing

- **BCS**: `bcs-dataset` — code MIT, **data not MIT**; copyright uttoron.academy / BPSC, personal non-commercial
  use with attribution, no redistribution.
- **NTRCA**: `shemolroy/ntrc-questionsbank` — no licence file; personal use only.
- **BCS syllabus tree**: `9thgradeai/9th-grade-ai-next` `taxonomy.json`, MIT.
- **NTRCA syllabus**: official topic list supplied by the candidate; College list from the published college
  syllabus.
