# CHANGELOG.md

## 0.5.0 — 2026-12-05

### Admin authoring without database access

- Bulk import (`/admin/import`): CSV/JSON files are parsed, validated and checked for duplicates (same id or same
  question text, including repeats inside one file) against the live bank before anything is saved; a preview table
  flags each row new / duplicate-id / duplicate-text and only the selected rows are written. Imported rows land as
  drafts. Downloadable CSV and JSON templates carry the exact columns.
- Export (`/admin/export`): track / subject / paper scope, flags-only and include-drafts toggles, JSON + CSV download
  (UTF-8 BOM) with an on-screen preview — one paper per file for comparing against the source datasets.
- Flag review (`/admin/flags`): every flagged question with its flags, the recorded answer highlighted and an
  explanation warning; approve clears the flags without touching the source answer, delete asks for confirmation.
- Import defaults now follow the selected track, persist in `localStorage`, and the paper field lists that track's papers.

### Draft → publish

- `questions.status` (draft/published) with rewrite of the counters and RPCs so drafts never reach practice, exams,
  analytics, exports or any count. Question Management gained a status column, a status filter, row checkboxes and
  bulk publish / move-to-draft, plus a "৯০০ প্রশ্ন · ৩৭ খসড়া" count line; the overview links to the draft view.

### Correctness

- Admin paper count now counts `exam_sets` rows (71) instead of summing year arrays (56).
- The daily goal counted an exam *created*, not questions answered; it counts answered questions, deduplicated.
- Wrong ordinals ("11st BCS", "102th NTRCA") are repaired on read, in filters and in the stored rows.
- UI language made consistent: stray Devanagari text removed, English glosses dropped from Bangla labels, and all
  counts in the new screens render Bangla digits.

## 0.4.0 — 2026-12-03

### Renamed to ProsnoPedia

- The app is now **ProsnoPedia** (Bangla প্রশ্নপিডিয়া): sidebar brand, sign-in screen, page title,
  `package.json` name and the docs. The subtitle "বিসিএস ও এনটিআরসি প্রস্তুতি" is unchanged — there it means
  "preparation", not the product name.

### Admin panel (authoring inside the app)

- New `/admin` area for the admin account (`src/lib/admin/config.ts`): overview, question editor
  (create / edit / delete, with the four-option and answer constraints enforced before saving), subjects,
  syllabus chapters + topics, and topic notes/links.
- Permissions live in the database: `supabase/04_admin.sql` adds `admin_users`, `public.is_admin()` and
  admin-only write policies. Content tables remain read-only for every other account, and the client-side
  email check is only used to decide whether to show the panel.
- Until that SQL is run the panel shows its setup instructions instead of the editors; failed writes are
  reported in Bangla rather than as raw Postgres errors.
- Every write refreshes the denormalised counters (`refresh_counts()`), so question bank counts stay true.

### Learned questions

- Reading an answer — the answer button is now a larger green button — marks the question learned
  (`progress.learned_at`, `supabase/03_learned.sql`) and shows a "শেখা হয়েছে" badge on the card.
- Learned is deliberately separate from practice: the mark never touches attempts/correct/incorrect, only
  attempted rows count as practised, and a learned-but-unattempted question still counts as unanswered.
- Before `03_learned.sql` is applied the app falls back to the old columns instead of failing to load.

### Question bank

- Topic filter built from the real syllabus (567 topics): choose a subject, then one or more topics, with
  per-topic counts computed from the loaded questions. It works with "all examinations" selected too.
- The imported datasets carry no topic field (0 of 8,350 rows), so the filter matches the topic's name
  against question text, options and explanation; the panel says so rather than implying a classification
  that does not exist. Topics with no matches are dimmed.

### Typography and density

- Whole app is larger: root font 17px plus 1.5px on every hard-coded size.
- New global spacing knob (`--spacing: 0.27rem`) and roomier listings/tables — taller table cells, wider
  list rows, more card padding, and a three-column subject grid on the dashboard.

## 0.3.0 — 2026-11-05

### Learning material (NTRCA School — Bangla)

- New `learning_materials` table (`supabase/02_materials.sql`) with RLS read access and a `topic_key` of
  `exam:subject:topic` so School and School-2 share one set of notes.
- 30 items across all 10 Bangla topics: one written note + two curated external links each, every note carrying
  its source (উইকিপিডিয়া, উইকিবই, শিক্ষা ওয়েব, চাকরি বাংলা, সাট অ্যাকাডেমি, শিক্ষক বাতায়ন).
- 16 items across all 8 English topics (Completing Sentences, Translation, Change of Parts of Speech, Right Forms
  of Verbs, Fill in the Blanks, Transformation, Synonyms/Antonyms, Idioms) — 46 materials in total.
- `pnpm data:materials` loads `content/ntrca-school/bangla.json`; editing the JSON and re-running replaces the
  rows for that exam+subject.
- Topic page renders the note (headings, bullets, bold) with its source link and a "Further reading" list,
  instead of the old "no notes" placeholder. A missing topic keeps an honest empty state.
- Added a minimal markdown renderer (no new dependency, no `dangerouslySetInnerHTML`).
- Fixed NTRCA subject labels: pages showed BCS names ("Bangla Language & Literature") instead of "Bangla",
  "General Mathematics", "General Knowledge".

## 0.2.0 — 2026-11-05

### Architecture: database-backed + authenticated

- **Content moved into Supabase.** `questions` (8,350 rows), `subjects`, `exams`, `exam_patterns`, `exam_sets`,
  `syllabus_chapters` (71), `syllabus_topics` (567) created by `supabase/01_schema.sql`.
- **No question JSON at runtime.** The client reads `get_manifest()`, `get_patterns()`, `get_syllabus()`,
  `get_track_questions()` and `get_inventory()`. `public/data` is now a git-ignored build artifact for
  `pnpm data:load` only.
- **Figures in Storage.** 808 images uploaded to the public `question-images` bucket; rows store public URLs.
- **Authentication.** `AuthGate` requires a session; Google OAuth button + email/password fallback; the sidebar
  shows the signed-in account. Every personal read/write goes through Supabase with RLS (`auth.uid() = user_id`).
- **Personal data repository** rewritten for Supabase (`src/lib/db/supabase-repo.ts`); IndexedDB retained only
  for the resumable practice session.
- **Loader** (`scripts/import/load-db.mjs`) with `--syllabus` and `--counts` modes; uploads, upserts, recomputes
  counters. Service key stays server-side (`SUPABASE_SERVICE_ROLE_KEY`, no `VITE_` prefix).

### NTRCA syllabus corrected

- Replaced the earlier editorial grouping with the official topic lists supplied by the candidate.
- School and School-2 share 76 topics across 8 chapters; College has its own 62 topics across 9 chapters
  (Bangla title selection + practical grammar, English composition/articles/title, Mathematics adds Mensuration
  and Trigonometry).

### Verified against the live project

- 8,350 rows, 4 tracks (5,350 / 900 / 900 / 1,200), 71 exam sets, 479 topic+chapter ids per level.
- Signed-in browser run: dashboard counts, BCS overview, Bangla subject syllabus, NTRCA College syllabus,
  question bank, 20-question practice (3 answered → dashboard 3 practised, 33.3% accuracy), 5-question exam
  (0 correct, 2 wrong, 3 unanswered → −1/5 marks, correct with −0.5 per wrong).
- Rows confirmed in Postgres (`progress`, `attempts`), then the temporary test account was deleted and its rows
  cascaded away.

## 0.1.0 — 2026-11-05

- Initial JSON-backed build: import pipeline, 8,350 questions, practice, exam engine, analytics, revision.
