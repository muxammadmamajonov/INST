# --- builder ---
FROM python:3.12-slim AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never

RUN apt-get update && apt-get install -y --no-install-recommends \
        build-essential curl ca-certificates \
        # WeasyPrint (PDF generation, Round 19) build deps:
        # pango + cairo render glyphs; libffi + shared objects for cffi.
        libpango-1.0-0 libpangoft2-1.0-0 libcairo2 libffi-dev \
        # Fonts — DejaVu has comprehensive Cyrillic + Latin (Uzbek lotin/kirill),
        # Noto for fallback glyphs. Keeps the PDF render deterministic across
        # builds (no "font not found" defaults).
        fonts-dejavu fonts-noto-core fonts-noto-cjk-extra \
    && rm -rf /var/lib/apt/lists/*

# Install uv (fast Python package manager).
COPY --from=ghcr.io/astral-sh/uv:0.5 /uv /uvx /usr/local/bin/

WORKDIR /app
COPY pyproject.toml uv.lock* ./
RUN uv sync --frozen --no-dev --no-install-project || uv sync --no-dev --no-install-project

COPY . .
RUN uv sync --frozen --no-dev || uv sync --no-dev

# --- runtime ---
FROM python:3.12-slim AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/app/.venv/bin:${PATH}"

RUN apt-get update && apt-get install -y --no-install-recommends \
        libpq5 ca-certificates curl \
        # WeasyPrint runtime libs — mirrored from builder so the compiled
        # cffi extensions in the venv can dlopen pango/cairo.
        libpango-1.0-0 libpangoft2-1.0-0 libcairo2 \
        fonts-dejavu fonts-noto-core \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --from=builder /app /app

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD curl -fsS http://localhost:8000/health || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers"]
