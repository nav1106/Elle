# Elle API for a hosted demo (Hugging Face Spaces "Docker" SDK, Render, or any Docker host).
# CPU only. The matching models are baked into the image so a cold start needs no download.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    MALLOC_ARENA_MAX=2 \
    HF_HOME=/opt/hf \
    ELLE_CACHE=off \
    ELLE_MAX_JOBS=1 \
    PORT=7860

WORKDIR /srv
COPY requirements.txt requirements-semantic.txt ./
RUN pip install -r requirements.txt -r requirements-semantic.txt

# Pull both models now (~3.5 GB) instead of on the first comparison.
# Set ELLE_SEMANTIC=off at run time to skip them on hosts with < 4 GB RAM.
RUN python -c "from huggingface_hub import snapshot_download as d; \
d('Qwen/Qwen3-Embedding-0.6B'); d('BAAI/bge-reranker-v2-m3')" \
 && chmod -R a+rX /opt/hf

# The search model (bge-small, 67 MB) is baked in too, so search works offline after a cold start
ENV ELLE_MODEL_DIR=/opt/search-model
RUN python -c "from fastembed import TextEmbedding; TextEmbedding('BAAI/bge-small-en-v1.5', cache_dir='/opt/search-model')" \
 && chmod -R a+rX /opt/search-model

COPY app ./app

# Spaces run the container as uid 1000
RUN useradd -m -u 1000 elle && mkdir -p /srv/.cache && chown elle /srv/.cache  # local SQLite when DATABASE_URL is unset
USER elle

EXPOSE 7860
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
