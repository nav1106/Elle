# Hosted demo

Three free pieces: the API on **Render** (free plan), the web app on **Vercel**, and **Supabase**
for sign-in and the database that keeps signed-in users' documents, versions and comparisons.
Anonymous comparisons are never stored (`ELLE_CACHE=off`). Parts 1-3 give a working demo without
accounts; part 4 adds them.

The free API uses `backend/Dockerfile.slim`: no matching models (Render free has 512 MB RAM).
Renamed or moved clauses are paired by text similarity instead. On the eval set this changes
nothing (same scores on all 187 labelled edits); the models only raise confidence on renamed clauses.

Deploy the API first: the web app needs its address when it is built.

## 1. API on Render

1. Sign up at https://render.com with GitHub.
2. **New → Blueprint**, connect the `elle` repo. Render reads `render.yaml` and proposes the `elle-api` web service (free plan).
3. It asks for `ELLE_CORS`: leave it empty for now (step 3 fills it in). Click **Apply / Deploy Blueprint**.
4. Wait for **Live** (about 3-5 minutes). The address is shown at the top, e.g. `https://elle-api.onrender.com`.
5. Check `https://elle-api.onrender.com/api/health` shows `{"ok":true,"explainer":"rules","aligner":"difflib"}`.

Without Blueprint: **New → Web Service**, the repo, Language **Docker**, Instance **Free**,
then under Advanced: Dockerfile Path `./backend/Dockerfile.slim`, Docker Build Context `./backend`,
Health Check Path `/api/health`.

Free Render services sleep after 15 minutes without requests; the next request waits about a minute while it wakes.

## 2. Web app on Vercel

1. Sign up at https://vercel.com with GitHub, then https://vercel.com/new and import the `elle` repo.
2. **Root Directory:** `web`. Framework: Next.js (detected).
3. **Environment Variables:** `NEXT_PUBLIC_ELLE_API` = `https://elle-api.onrender.com` (your step 1.4 address, no trailing slash).
   It is built into the page, so set it before deploying.
4. **Deploy.** Copy the site address from **Project → Domains**, e.g. `https://elle-xyz.vercel.app`.

## 3. Connect them

On Render: the `elle-api` service → **Environment** → `ELLE_CORS` = your Vercel address (no trailing slash) → **Save, rebuild and deploy**.
Comma-separate several addresses if needed.

Then open the Vercel site and click **Try the demo pair**.

## 4. Accounts and saved history (Supabase)

Without these settings the app runs as before: compare and forget, no sign-in link.

### 4.1 Create the project
1. Sign up at https://supabase.com (GitHub works), **New project**, free plan. Pick a region near your Render region.
   Save the **database password** it asks for.
2. **Project Settings → API** (or **Connect**): copy the **Project URL** (`https://<ref>.supabase.co`) and the
   **anon / publishable key** (public, goes to Vercel) and the **service_role / secret key** (secret, goes to Render only).
3. **Connect → Connection string → Session pooler**: copy the URI and put your database password into it.
   Use the session pooler, not "Direct connection": Render can't reach Supabase's IPv6-only direct address.

### 4.2 Sign-in settings
1. **Authentication → URL Configuration**: Site URL = your Vercel address. Redirect URLs: add
   `https://elle-rho.vercel.app/auth/callback**` (your address) and `http://localhost:3000/auth/callback**`.
2. **Email link**: on by default. Supabase's built-in mailer only sends to members of your Supabase
   organisation, at a few emails an hour. For anyone else to get a link, add your own SMTP under
   **Authentication → Emails → SMTP settings** (for example Resend or Brevo; they need a domain you own).
3. **Google** (works for anyone with no mailer):
   - https://console.cloud.google.com → new project → **APIs & Services → OAuth consent screen**: External, app name Elle,
     your email; then **Publish app** (in "Testing" only listed test users can sign in).
   - **Credentials → Create credentials → OAuth client ID → Web application**. Authorised redirect URI:
     `https://<ref>.supabase.co/auth/v1/callback` (Supabase shows the exact one on its Google provider page).
   - Paste the client ID and secret into Supabase **Authentication → Sign In / Providers → Google**, enable, save.

### 4.3 Render (API)
`elle-api` → **Environment** → add:
- `DATABASE_URL` = the session pooler URI from 4.1.3
- `SUPABASE_URL` = `https://<ref>.supabase.co`
- `SUPABASE_SERVICE_ROLE_KEY` = the secret key (lets "Delete my account" remove the sign-in too; optional)
- If sign-in fails with "no shared secret for HS256 tokens", your project still uses the legacy JWT secret:
  also add `SUPABASE_JWT_SECRET` from **Project Settings → JWT Keys**.

Save, rebuild and deploy. On start the API creates its tables in a schema named `elle` (not `public`, so
Supabase's public REST API with the anon key can't read uploaded contracts) and turns on row level security.
`/api/health` then shows `"database":"postgres"`. It also turns on the `vector` extension (pgvector, in Supabase's
`extensions` schema) for **Search**, and `/api/health` shows `"search":"words + bge-small-en-v1.5 (pgvector)"`.
The search model is baked into the image; it peaks around 375 MB of the free plan's 512 MB. If the service
runs out of memory, set `ELLE_SEARCH_EMBED=off` on Render: search then matches words only.

### 4.4 Vercel (web)
**Settings → Environment Variables**: add `NEXT_PUBLIC_SUPABASE_URL` (the project URL) and
`NEXT_PUBLIC_SUPABASE_ANON_KEY` (the anon / publishable key), then **Deployments → ⋯ → Redeploy**.

### 4.5 Check
Open the site → **Sign in** → Google (or an email link) → you land on **Documents**. Create a document,
add V1 and V2; the comparison opens and appears under **History**. **Account** shows storage used and deletes everything.

Limits on the free plans: Supabase pauses a project after 7 days without activity (restore it from the dashboard)
and has 500 MB of database; each Elle account may keep `ELLE_USER_QUOTA_MB` (default 50 MB). Original PDFs are
kept so saved comparisons can show the page view; other formats keep their text only.

## Updates

Push to `main`: Vercel redeploys the web app; Render redeploys the API when `backend/` changed.
If you change `NEXT_PUBLIC_ELLE_API`, redeploy on Vercel (Deployments → ⋯ → Redeploy).

## Never on the hosted demo

Leave `ELLE_LLM_*` unset: uploads to a public demo must not be forwarded to a free LLM API.
Signed-in users' contracts are stored in your Supabase project: tell users so (the sign-in page does),
and don't invite people to upload documents they may not share with a hosted service.

## Full image (with the matching models)

`backend/Dockerfile` bakes in both models (~5 GB image, ~4.5 GB RAM in use). It needs a host with
8 GB+ RAM: a Hugging Face Space on a paid plan (Docker Spaces need PRO since July 2026), or an
Oracle Cloud Always Free ARM VM. It listens on `$PORT` (default 7860).

Test either image locally:
```powershell
docker build -f backend/Dockerfile.slim -t elle-api-slim backend
```
```powershell
docker run --rm -p 10000:10000 -e ELLE_CORS=http://localhost:3000 elle-api-slim
```
