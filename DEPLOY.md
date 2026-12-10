# Hosted demo

Two free pieces: the API on **Render** (free plan) and the web app on **Vercel**.
No database: the hosted API keeps nothing (`ELLE_CACHE=off`).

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

## Updates

Push to `main`: Vercel redeploys the web app; Render redeploys the API when `backend/` changed.
If you change `NEXT_PUBLIC_ELLE_API`, redeploy on Vercel (Deployments → ⋯ → Redeploy).

## Never on the hosted demo

Leave `ELLE_LLM_*` unset: uploads to a public demo must not be forwarded to a free LLM API.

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
