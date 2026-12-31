# syntax=docker/dockerfile:1

# --- Base Python 3.12 leggera ---
FROM python:3.12-slim AS python-base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

RUN groupadd --gid 1000 c64 \
    && useradd --uid 1000 --gid 1000 --create-home --shell /bin/bash c64

WORKDIR /app

# --- Stage dev: libreria c64lib + pytest/coverage/ruff ---
FROM python-base AS dev

COPY --chown=c64:c64 pyproject.toml README.md ./
COPY --chown=c64:c64 src ./src
COPY --chown=c64:c64 engine ./engine
COPY --chown=c64:c64 games ./games
COPY --chown=c64:c64 examples ./examples
COPY --chown=c64:c64 scripts ./scripts
COPY --chown=c64:c64 tests ./tests

RUN pip install --no-cache-dir -e ".[dev]" \
    && mkdir -p /app/dist \
    && chown c64:c64 /app/dist

USER c64
CMD ["python", "scripts/build.py"]

# --- Stage toolchain: aggiunge cross-assembler C64 (ACME e cc65/ca65) ---
FROM dev AS toolchain

USER root
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        acme \
        cc65 \
    && rm -rf /var/lib/apt/lists/*

USER c64
CMD ["python", "scripts/build.py"]

# --- Stage web-builder: compila la workbench React + Vite ---
FROM node:22-alpine AS web-builder

WORKDIR /web
COPY package.json ./
RUN npm install --no-audit --no-fund

COPY index.html vite.config.ts tsconfig.json metadata.json ./
COPY public ./public
COPY engine ./engine
COPY games ./games
COPY src ./src
RUN npm run build

# --- Stage web: serve la workbench statica come utente non-root ---
FROM nginxinc/nginx-unprivileged:1.27-alpine AS web

COPY --from=web-builder /web/dist /usr/share/nginx/html
EXPOSE 8080

# --- Stage vice (opzionale): VICE + noVNC per test interattivi (montare ROM proprie in /roms) ---
FROM toolchain AS vice

USER root
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        vice \
        xvfb \
        x11vnc \
        novnc \
        websockify \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /roms /dist \
    && chown c64:c64 /roms /dist

USER c64
EXPOSE 6080
CMD ["/bin/bash", "-c", "Xvfb :1 -screen 0 800x600x24 & DISPLAY=:1 x11vnc -display :1 -nopw -forever -shared -bg && websockify --web=/usr/share/novnc 6080 localhost:5900 & DISPLAY=:1 exec x64sc -kernal /roms/kernal -basic /roms/basic -chargen /roms/chargen -autostart /dist/game-v32.prg"]
