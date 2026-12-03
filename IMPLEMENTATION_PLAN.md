# IMPLEMENTATION_PLAN.md

Personal BCS & NTRCA preparation platform — roadmap and current state.

**Status: Phase 1–6 complete; Phase 7 (database + auth) complete and verified against the live project.**
Last updated 2026-11-05.

## Decisions taken (and why)

| Decision | Rationale |
|---|---|
| Local-first (IndexedDB) with optional Supabase sync | Works offline and without an account; Supabase mirrors the same bundle through RLS-protected tables. |
| Question content in static JSON, personal data in the DB | Keeps 8,350 questions out of Postgres, as required. |
| Subject-level drill-down; topics are a study checklist | Neither source classifies below subject level. Inventing topics was not acceptable, so topic pages are honest about it. |
| oxlint instead of ESLint | It is the Vite template's linter; same gate, no extra dependency tree. |
| Exam patterns are data (`patterns.json` + per-attempt config) | BCS and NTRCA rules differ and change between circulars. |
| Bangla-first typography | Noto Sans Bengali with taller line-height for question text. |

## Phase 1 — Foundation ✅

- Vite + React 19 + TS (strict) + Tailwind v4 + shadcn-style components (Radix).
- Router with all nine required sections plus Revision.
- App shell (sidebar, mobile sheet, header, theme toggle), design tokens, base UI kit.
- Supabase client, auth helpers, sync module, `supabase/schema.sql`.

## Phase 2 — Data and question bank ✅

- Inspected three required repositories + five NTRCA candidates (report: `docs/import-report.json`).
- Normalised schema (`DATA_SCHEMA.md`), importer with flags/dedupe/report, validator.
- 8,350 questions imported (5,350 BCS / 3,000 NTRCA), 825 images copied, 0 rejected.
- Manifest, patterns, inventory and two syllabus trees generated.
- Question bank with search + examination/subject/paper/year/bookmark/flag filters.

## Phase 3 — Learning and practice ✅

- Track overview, subject page (syllabus, notes, question list), topic page (status, notes, honest empty state).
- Practice: 5 modes (all, unanswered, wrong, bookmarked, random), immediate feedback, explanation, resumable
  session, mistake-only replay.
- Bookmarks and per-question history.

## Phase 4 — Examination engine ✅

- Topic / subject / custom / full-mock types (topic disabled until classification exists).
- Configurable count, duration, negative marking, marks per question, shuffles, review.
- Question palette, mark for review, prev/next, answered counters, countdown, autosave, resume, unload warning,
  auto-submit at zero.
- Pure scoring + result page with subject breakdown and full answer review.

## Phase 5 — Analytics and revision ✅

- Dashboard (progress, accuracy, streak, tracks, weak areas, recent results, today's goals).
- Performance page (subject accuracy, exam trend, history).
- Revision queue: wrong, due (spaced repetition), bookmarked, never answered, weak subjects.

## Phase 6 — Quality control

- [x] `tsc -b` clean
- [x] `oxlint` clean (warnings only, no errors)
- [x] production build succeeds (563 kB JS / 171 kB gzip)
- [x] dataset validation passes (8,350 questions)
- [x] browser run-through: dashboard, practice (20 questions, feedback, summary), exam (10 questions, marking,
      submit, scoring 1 correct − 0.5×2 = 0 marks), result review
- [x] timer expiry → auto-submit + attempt recovery after reload (backdated attempt lands on the result page)
- [x] mobile layout at 375 px (sidebar collapses to a sheet, no horizontal overflow)
- [ ] Supabase path against a live project (no project configured yet — code path types only)
- [ ] offline app shell (needs a service worker; data cache already works)
- [ ] topic classification / bulk re-classification tool

## Phase 7 — Database + authentication ✅ (direction changed by the user)

- `supabase/01_schema.sql`: content tables (`exams`, `subjects`, `exam_patterns`, `exam_sets`, `questions`,
  `syllabus_chapters`, `syllabus_topics`), personal tables, RLS, indexes (GIN flags + trigram search), RPCs.
- `scripts/import/load-db.mjs`: uploads 808 figures to Storage, upserts 8,350 questions + syllabi, recomputes
  counters (`--syllabus`, `--counts` modes).
- Client reads only from the database (RPCs); `public/data` is a git-ignored build artifact, never served.
- Auth: `AuthGate` + Google OAuth + email/password; every personal row under RLS.
- NTRCA syllabus replaced with the official topic lists, School/School-2 vs College kept separate.
- Verified live: counts per track, subject/syllabus pages, practice persistence, exam scoring, rows in Postgres;
  temporary test account deleted afterwards.

## Next steps (in order)

1. Approve the AGENTS.md rewrite (file is protected; the update is pending).
2. Topic classification tool so topic tests become usable.
3. Server-side search (trigram index exists; question bank still filters an in-memory track load).
4. Optional: cap the initial per-track payload (5,350 rows ≈ 5 MB) by paginating the bank view.
