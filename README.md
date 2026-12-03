# ProsnoPedia — BCS & NTRCA preparation platform

Single-user study workspace backed by **Supabase** (Postgres + Auth + Storage). Questions, syllabi, progress and
exam attempts all live in the database; the app ships no question JSON.

## Stack

Vite · React 19 · TypeScript · Tailwind CSS v4 · shadcn-style Radix UI · React Router · Lucide · Supabase
(Postgres, Google/email auth, Storage).

## Setup

1. Run `supabase/01_schema.sql` in the project's SQL editor.
2. Put credentials in `.env.local`:
   ```dotenv
   VITE_SUPABASE_URL=https://<ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=sb_publishable_…
   SUPABASE_SERVICE_ROLE_KEY=sb_secret_…      # scripts only, never shipped
   ```
3. Load the content: `pnpm data:load`.
4. `pnpm dev` → http://localhost:5173, sign in with Google (or email).

Details: `supabase/README.md`.

## What is inside

| Area | Detail |
|---|---|
| Question bank | 5,350 BCS (10th–50th, 10 subjects) + 3,000 NTRCA (7th–18th, School / School-2 / College) |
| Syllabus | 353 BCS topics; NTRCA School (76 topics) and College (62 topics) kept strictly separate |
| Learning material | Sourced notes + curated links per topic (NTRCA School: Bangla 10 topics + English 8, 46 items) |
| Practice | all / unanswered / wrong / bookmarked / random, instant explanation |
| Exams | full mock, subject, custom — editable count, duration, negative marking, shuffles, review |
| Analytics | coverage, accuracy, streak, weak subjects, exam trend |
| Revision | wrong answers, spaced repeats, bookmarks, never-answered |
| Auth | Google + email/password, RLS on every personal row |
| Data | Postgres source of truth; JSON export/import as a personal backup |

## Honest limitations

- Neither source classifies questions below subject level, so topic tests stay disabled and topic pages say so.
  Subject-level practice and exams work fully.
- 1,100 imported rows carry a quality flag (duplicate, answer conflict, image-only, missing key); they are kept,
  labelled and skipped by default.
- Google sign-in requires the provider to be enabled in Supabase (steps in `supabase/README.md`).
- No service worker, so the UI itself is not available offline.

## Deploy

See [DEPLOYMENT.md](DEPLOYMENT.md). Short version: run the four SQL files in `supabase/` (01 schema, 02 materials,
03 learned, 04 admin), set the deployed origin as the Supabase Site URL + redirect, then host the built bundle with
`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` set — `vercel.json` already handles SPA rewrites, asset caching
and security headers. Never set `SUPABASE_SERVICE_ROLE_KEY` on the host.

## Documents

`AGENTS.md` (engineering rules — awaiting an approved rewrite), `IMPLEMENTATION_PLAN.md`, `DATA_SCHEMA.md`,
`DATA_INVENTORY.md`, `CHANGELOG.md`, `supabase/README.md`, `docs/import-report.json`.

## Licences

Question content belongs to its original publishers. BCS data: personal, non-commercial study with attribution.
NTRCA data: no licence — personal use only. Do not publish this data.
