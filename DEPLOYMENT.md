# Deploying ProsnoPedia

Single-user study app: a static Vite bundle + Supabase (Postgres, Auth, Storage).
Nothing runs server-side except Supabase itself.

## 1. Supabase (do this first — the app is unusable without it)

Project: `rmxmpunvvjmqlgfhqgrt`.

Run these in **SQL Editor**, in order, once each:

| File | What it adds |
| --- | --- |
| `supabase/01_schema.sql` | content + personal tables, RLS, indexes, RPCs |
| `supabase/02_materials.sql` | `learning_materials` (topic notes/links) |
| `supabase/03_learned.sql` | `progress.learned_at` (learned marks persist) |
| `supabase/04_admin.sql` | `admin_users` + `is_admin()` + admin write policies (in-app admin panel) |

Load the question bank (needs the **secret** key, never the publishable one):

```bash
pnpm data:import      # sources -> public/data (artifact)
pnpm data:validate
pnpm data:load        # artifact -> Supabase (8,350 questions, 71 papers, syllabi)
pnpm data:materials   # content/**/*.json -> learning_materials
```

**Authentication → URL Configuration** — set the deployed origin:

- **Site URL**: `https://<your-domain>` (must not stay `http://localhost:5173`)
- **Redirect URLs**: add `https://<your-domain>/**`

Both matter: the Google redirect, email confirmation and the password-recovery link all come back through it.

**Authentication → Providers**

- *Email* is on. For password-reset/confirmation mail to actually arrive, configure **custom SMTP**
  (Resend, Brevo, Postmark…). Supabase's built-in mailer is rate-limited and unreliable in production.
- *Google* is currently **disabled** on this project. Enable it (Client ID + secret from Google Cloud, with
  `https://rmxmpunvvjmqlgfhqgrt.supabase.co/auth/v1/callback` as the authorised redirect URI) or simply hide
  the button: the sign-in screen only offers Google when the project reports the provider as enabled.

## 2. Host (Vercel)

The repo already carries `vercel.json`: `pnpm build`, `dist` output, SPA rewrites (deep links such as
`/admin/questions` resolve to `index.html`), immutable caching for `/assets/*` and security headers.

1. Import the repo in Vercel (framework preset: Vite, Node 22).
2. Environment variables (Production + Preview):

```dotenv
VITE_SUPABASE_URL=https://rmxmpunvvjmqlgfhqgrt.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_…
```

3. Deploy. `SUPABASE_SERVICE_ROLE_KEY` must **not** be set on the host — it is only for local scripts.

Other hosts: Netlify — equivalent settings, plus `/* /index.html 200` in `netlify.toml`; any static host needs
that SPA fallback. `pnpm preview` serves the built bundle locally for a check.

## 3. Post-deploy smoke test

1. Sign in (email/password or Google) — the dashboard shows your real counts, no placeholders.
2. Question bank: total count matches the manifest (8,350), a page shows 20 cards, পaging works, the topic
   filter lists the subject's topics, and the green উত্তর দেখুন button marks a question as শেখা হয়েছে.
3. Reload after marking learned — the badge survives (proves `03_learned.sql` ran).
4. `/admin` opens the editors (proves `04_admin.sql` ran); create a throwaway question, check it appears in the
   question bank, then delete it.
5. Exam flow: build a mock, submit, review the result page.
6. Check the browser console: no errors. Known-and-harmless: a `400` on `learned_at` while `03` has not run.

## 4. Known limits (honest list)

- **Exam building still loads a whole track** (`get_track_questions`, ~7 MB for BCS) because exam pools are
  assembled client-side. Browsing is paged; practice/exam generation is the next candidate for a paged RPC.
- **Topic matching is a name match.** The imported datasets carry no topic/difficulty field, so the topic
  filter searches question + explanation text; option text is not searchable in SQL.
- **Content is single-user data.** The datasets are personal-study licences (see AGENTS.md); do not publish
  the question bank publicly.
- **No automated backups on the free Supabase plan.** Use Settings → Export in-app for personal data.
