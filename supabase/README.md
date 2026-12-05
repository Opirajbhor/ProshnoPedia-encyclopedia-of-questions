# Supabase setup — required (the app is database-backed)

Project ref: `rmxmpunvvjmqlgfhqgrt`

## 1. Create the tables

Open **<https://supabase.com/dashboard/project/rmxmpunvvjmqlgfhqgrt/sql/new>**, paste the whole of
`supabase/01_schema.sql`, press **Run**. It is idempotent, so re-running is safe.

It creates: `exams`, `subjects`, `exam_patterns`, `exam_sets`, `questions`, `syllabus_chapters`,
`syllabus_topics` + the six personal tables, RLS policies, indexes and four RPCs
(`get_manifest`, `get_patterns`, `get_syllabus`, `get_track_questions`, `get_inventory`, `refresh_counts`).

## 1b. Add-ons (run after 01, each once)

| File | Adds | Needed for |
| --- | --- | --- |
| `supabase/02_materials.sql` | `learning_materials` table | topic notes and source links |
| `supabase/03_learned.sql` | `progress.learned_at` | marking a question learned after reading its answer |
| `supabase/04_admin.sql` | `admin_users`, `public.is_admin()`, admin write policies | the in-app admin panel (`/admin`) |
| `supabase/05_questions_status.sql` | `questions.status`, draft-aware counters and RPCs | draft → review → publish workflow |
| `supabase/06_fix_ordinals.sql` | `public.fix_ordinal_suffix()` + repaired titles | correct "11th BCS", "102nd NTRCA", never "11st"/"102th" |

Until `03` runs the learned mark is simply not saved (the app falls back to the old columns). Until `04`
runs, every content table stays read-only and the admin panel shows its setup instructions instead of the
editors.

## 2. Auth URLs (needed for Google and for email links)

**Authentication → URL Configuration**

- **Site URL**: `http://localhost:5173`
- **Redirect URLs**: add `http://localhost:5173/**`

## 3. Google sign-in

### a. Google Cloud

1. <https://console.cloud.google.com/apis/credentials> → **Create credentials → OAuth client ID**.
2. Application type **Web application**.
3. *Authorised JavaScript origins*: `https://rmxmpunvvjmqlgfhqgrt.supabase.co`
4. *Authorised redirect URI*: `https://rmxmpunvvjmqlgfhqgrt.supabase.co/auth/v1/callback`
5. Copy the **Client ID** and **Client secret**.

### b. Supabase

**Authentication → Providers → Google** → enable → paste Client ID + Client secret → **Save**.

(If Google asks for a consent screen first: External, app name `ProsnoPedia`, your email, scopes `email`,
`profile`, `openid`. Test users are only needed while the app is in "Testing" mode.)

## 4. Load the questions (service key)

Bulk loading bypasses RLS, so it needs the **secret** key, never the publishable one.

**Project Settings → API → secret keys** → copy `sb_secret_…`, then put it in `.env.local`:

```dotenv
VITE_SUPABASE_URL=https://rmxmpunvvjmqlgfhqgrt.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_…
SUPABASE_SERVICE_ROLE_KEY=sb_secret_…
```

Then:

```bash
cd /e/Coding/exam-prep
pnpm data:load
```

The script uploads 825 figures to the public `question-images` bucket, inserts 8,350 questions, the syllabus
tables, patterns and exam sets, then calls `refresh_counts()`. Re-running it upserts, so it is safe.

`SUPABASE_SERVICE_ROLE_KEY` is **not** `VITE_`-prefixed on purpose: Vite only exposes `VITE_*` to the browser, so
the secret key never reaches the client bundle.

## 5. Run

```bash
pnpm dev      # http://localhost:5173
```

Sign in with Google. First sign-in creates your row in `auth.users`; personal data is keyed to your user id and
protected by RLS.

## Notes

- The app no longer ships question JSON. `public/data/` is only an intermediate artifact produced by
  `pnpm data:import` and consumed by `pnpm data:load`; it can be deleted afterwards.
- Re-importing new papers: `pnpm data:import && pnpm data:load`.
- If Google sign-in fails with `provider is not enabled`, step 3b was not saved.
- If it fails with `redirect_uri_mismatch`, step 3a's redirect URI does not match exactly.
