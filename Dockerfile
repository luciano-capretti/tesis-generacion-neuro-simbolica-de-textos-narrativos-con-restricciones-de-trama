# syntax=docker/dockerfile:1

# ─────────────────────────────────────────────────────────────────────
# Stage 1 — Build del frontend (Vite/React → frontend/dist)
# ─────────────────────────────────────────────────────────────────────
FROM node:20-bookworm-slim AS frontend-builder
WORKDIR /app/frontend
RUN corepack enable && corepack prepare pnpm@10.29.2 --activate
COPY frontend/package.json frontend/pnpm-lock.yaml ./
# Sin cache mount de BuildKit: el builder Metal de Railway exige prefijar el `id`
# con la service-id (id=s/<service-id>-...), lo que acopla el Dockerfile a un
# servicio concreto. El layer cache de Railway ya evita reinstalar si no cambia el
# lockfile, así que el cache mount aportaba poco. Portabilidad > esa ganancia.
RUN pnpm install --frozen-lockfile
COPY frontend/ ./
RUN pnpm build

# ─────────────────────────────────────────────────────────────────────
# Stage 2 — Base de Python con deps de RUNTIME (compartida por dev y prod)
# ─────────────────────────────────────────────────────────────────────
FROM python:3.11-slim AS python-base

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        build-essential gcc \
        # WeasyPrint runtime deps (HTML → PDF server-side).
        libpango-1.0-0 libpangoft2-1.0-0 libharfbuzz0b \
        libpangocairo-1.0-0 libcairo2 libffi-dev \
        libgdk-pixbuf-2.0-0 libfontconfig1 shared-mime-info \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./
# `--no-cache-dir`: sin el cache de pip dentro de la capa, la imagen no se infla.
# El layer cache de Railway/Docker ya saltea este RUN entero si requirements.txt
# no cambió (que es el caso común).
RUN python -m pip install --upgrade pip \
    && pip install --no-cache-dir -r requirements.txt

# ─────────────────────────────────────────────────────────────────────
# Stage 3 — Imagen de DESARROLLO/TEST (base + dev deps)
# La usa el compose local (target: dev): trae pytest/ruff/mypy. En el override
# docker-compose.dev.yml el código se bind-montea y uvicorn corre con --reload.
# ─────────────────────────────────────────────────────────────────────
FROM python-base AS dev

COPY requirements-dev.txt ./
RUN pip install --no-cache-dir -r requirements-dev.txt

# Sync: este bloque de ensamblado (COPY código/dist, appuser, ENV/EXPOSE/CMD)
# está duplicado a propósito en el stage `prod` (no se puede compartir sin invertir
# el orden de stages y forzar --target en Railway). Si tocás puerto o CMD, cambialo
# en AMBOS stages o dev y prod divergen sin aviso.
COPY . .
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

RUN adduser --disabled-password --gecos "" appuser \
    && chown -R appuser:appuser /app
USER appuser

ENV PORT=8000
EXPOSE 8000
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn src.main:create_app --factory --host 0.0.0.0 --port ${PORT:-8000}"]

# ─────────────────────────────────────────────────────────────────────
# Stage 4 — Imagen de PRODUCCIÓN (base, SIN dev deps). Último stage =
# el que buildea Railway por defecto (sin pasar --target). Más liviana y
# rápida que la antigua imagen única que metía pytest+cov en prod.
# ─────────────────────────────────────────────────────────────────────
FROM python-base AS prod

# Sync: bloque de ensamblado duplicado del stage `dev` (ver nota allá). Mantener
# COPY/appuser/ENV/EXPOSE/CMD igual en ambos para que prod y dev no diverjan.
COPY . .
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

RUN adduser --disabled-password --gecos "" appuser \
    && chown -R appuser:appuser /app
USER appuser

ENV PORT=8000
EXPOSE 8000
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn src.main:create_app --factory --host 0.0.0.0 --port ${PORT:-8000}"]
