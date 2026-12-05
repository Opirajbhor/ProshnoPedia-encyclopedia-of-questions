# AGENTS.md — permanent project instructions

## What this project is

**ProsnoPedia** — a single-user BCS & NTRCA preparation platform at `E:\Coding\exam-prep`.

Questions, syllabi and learning material live in **Supabase Postgres**; the app ships no question JSON. Auth is
required (Google or email).

## Stack

- Vite + React 19 + TypeScript (strict), Tailwind v4, shadcn-style Radix UI, React Router 7, Lucide
- Supabase: Postgres (content + personal data), Auth, Storage (figures)
- Node 22 scripts in `scripts/import` (never bundled)

Forbidden: Next.js, Drizzle/Prisma, a separate backend, new UI libraries.

## Commands

```bash
pnpm dev                 # http://localhost:5173
pnpm typecheck && pnpm lint && pnpm build
pnpm data:import         # sources -> public/data (transient artifact)
pnpm data:validate
pnpm data:load           # artifact -> Supabase (needs SUPABASE_SERVICE_ROLE_KEY)
pnpm data:load --syllabus | --counts
pnpm data:materials      # content/**/*.json -> learning_materials
```

## Architecture rules

1. **Content is rows, not files.** `questions`, `syllabus_*`, `learning_materials`, `exams`, `subjects`,
   `exam_patterns`, `exam_sets`. `public/data/**` is a git-ignored build artifact consumed by `pnpm data:load`.
2. **Read through RPCs / narrow selects.** `get_manifest`, `get_patterns`, `get_syllabus`, `get_track_questions`,
   `get_inventory`; learning material is queried by `topic_key`. One round-trip per view.
3. **Auth is mandatory** (`AuthGate`). Every personal table is keyed by `user_id` with RLS `auth.uid() = user_id`.
4. **The service key never enters the bundle.** `SUPABASE_SERVICE_ROLE_KEY` has no `VITE_` prefix and is used only
   by scripts.
5. **Scoring is pure and per-attempt** (`src/lib/exam/scoring.ts` reads `attempt.config`).
6. **No invented content.** Missing answers, explanations, notes or material are shown as missing. Learning notes
   must cite a source; never copy third-party textbook text verbatim.
7. **Learning material is data.** One file per exam+subject in `content/<track>/<subject>.json`; `pnpm data:materials`
   replaces that scope (delete + insert). Notes use a small markdown subset (`##`, `-`, `**bold**`).
8. **Authoring is gated in the database, not the UI.** The admin panel (`/admin*`) is only offered to
   `ADMIN_EMAIL` (see `src/lib/admin/config.ts`); every write is authorised again by `public.is_admin()` RLS
   policies from `supabase/04_admin.sql`. Client-side checks are a convenience, never the permission.
9. **A learned mark is not practice.** `progress.learned_at` (`supabase/03_learned.sql`) records that an answer
   was read; it must never increment attempts/correct/incorrect, and analytics count only attempted rows.

10. **Drafts are not content.** `questions.status` (`supabase/05_questions_status.sql`) is `draft` or `published`.
    Learner paths — Practice, Exams, Revision and the Question Bank — read published rows only; drafts are visible
    solely in the admin panel (`/admin/questions`). New and imported questions default to draft and the owner
    publishes them in bulk after review. A draft must never be counted in any figure shown to the learner.
11. **Ordinals come from one function.** Paper titles are hand-typed in the source datasets and several ordinals are
    wrong (`11st`, `102th`). Reads are repaired by `normalizeExamTitle`, filters match every plausible spelling via
    `examTitleVariants`, and the stored rows are repaired by `fix_ordinal_suffix` (`supabase/06_fix_ordinals.sql`).
    Never fix an ordinal in a single component.

## Conventions

- `@/…` alias; `import type` for types.
- Pages are thin: data via `useApp()` / `useTrackQuestions()` / `useTopicMaterials()`; logic in `src/lib`.
- Dense, quiet UI (12–15 px), `rounded-lg`, one accent colour, no gradients.
- Bangla text uses `isBangla()` + the `bn` class and `lang="bn"`.
- Topic keys are `exam:subject:topic` (e.g. `ntrca:bangla:bangla-c1-t1`); syllabus ids are
  `track:subject:chapter|topic` and appear in URLs and progress keys.
- NTRCA subject labels differ from BCS (see `src/lib/subject-labels.ts`).

## Data rules

- Sources live in `scripts/import/sources/` (git-ignored); the importer never mutates them and never invents
  answers — uncertain rows are flagged, not dropped.
- NTRCA School and School-2 share one syllabus; College has its own. Never copy topics across levels.
- Supabase's safe-update guard blocks `UPDATE` without `WHERE`; counters are computed with filtered updates
  (`refreshCounts()`).
- After content changes: `pnpm data:import && pnpm data:validate && pnpm data:load`, then update
  `DATA_INVENTORY.md` / `CHANGELOG.md`.

## Licences

- BCS data: copyright of the original publisher (uttoron.academy / BPSC); personal non-commercial study with
  attribution. NTRCA data: no licence — personal use only. Do not publish this data.
- Learning notes are original summaries with source links; external pages belong to their publishers.
