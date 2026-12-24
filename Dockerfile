FROM ghcr.io/astral-sh/uv:0.9-python3.12-bookworm-slim

# fiona, which reads shapefiles, needs libexpat
RUN apt-get update && apt-get install -y --no-install-recommends libexpat1 && rm -rf /var/lib/apt/lists/*

WORKDIR /srv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy PATH="/srv/.venv/bin:$PATH"

COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project

COPY alembic.ini ./
COPY migrations migrations
COPY scripts scripts
COPY app app

RUN useradd --create-home web
USER web

ENV PORT=8000
EXPOSE 8000
CMD ["sh", "-c", "exec uvicorn app.api.app:app --host 0.0.0.0 --port $PORT --proxy-headers"]
