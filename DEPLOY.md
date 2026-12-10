# Hosted demo

Two free pieces: the API as a Docker Space on Hugging Face, the web app on Vercel.
No database is needed: the hosted API keeps nothing (`ELLE_CACHE=off`).

## 1. API on Hugging Face Spaces

Free "CPU basic" hardware (2 vCPU, 16 GB RAM) runs both matching models.
The image bakes them in (~3.5 GB), so the first build takes 10-15 minutes.

1. Create a Space at https://huggingface.co/new-space: SDK **Docker**, template **Blank**, hardware **CPU basic**, public.
2. Create a token with write access (https://huggingface.co/settings/tokens) and log in once:
   ```powershell
   pip install -U huggingface_hub
   hf auth login
   ```
3. Upload the backend from the repo root (replace `YOUR_NAME/elle-api`):
   ```powershell
   hf upload YOUR_NAME/elle-api backend . --repo-type space --exclude ".venv/*" "eval/*" ".cache/*" "**/__pycache__/*" "space/*"
   ```
   ```powershell
   hf upload YOUR_NAME/elle-api backend/space/README.md README.md --repo-type space
   ```
4. In the Space's **Settings → Variables**, add `ELLE_CORS` = your Vercel URL (step 2), e.g. `https://elle-yourname.vercel.app`. Comma-separate several.
5. Check `https://YOUR_NAME-elle-api.hf.space/api/health` returns `{"ok": true, ...}`.

Free Spaces sleep after 48 hours without visits; the first request then takes a minute or two
while it wakes, and the app shows its "can't reach" page until it is up.

Optional settings (Space variables): `ELLE_SEMANTIC=off` to skip the models on a smaller host,
`ELLE_MAX_JOBS` (default 1 in the image) for comparisons run at once, `ELLE_MAX_BYTES` for upload size.
Leave `ELLE_LLM_*` unset: the demo uses rule explanations, and uploads to a public demo must never
be forwarded to a free LLM API.

## 2. Web app on Vercel

1. Push the repo to GitHub, then import it at https://vercel.com/new.
2. **Root Directory:** `web`. Framework: Next.js (detected).
3. **Environment variable:** `NEXT_PUBLIC_ELLE_API` = `https://YOUR_NAME-elle-api.hf.space` (no trailing slash).
   Set it before the first deploy: it is built into the page.
4. Deploy, then put the Vercel URL into the Space's `ELLE_CORS` (step 1.4) and restart the Space.

With `NEXT_PUBLIC_ELLE_API` set, the browser calls the API directly (no proxy timeout on long
contracts) and the upload form shows a "public demo, don't upload confidential contracts" note.

## Other hosts

The same `backend/Dockerfile` runs on Render, Fly or an Oracle Always Free VM: it listens on `$PORT`
(default 7860). Hosts with under 4 GB RAM need `ELLE_SEMANTIC=off`.

Test the image locally:
```powershell
docker build -t elle-api backend
```
```powershell
docker run --rm -p 7860:7860 -e ELLE_CORS=http://localhost:3000 elle-api
```
