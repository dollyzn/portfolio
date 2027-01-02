# Build e runtime em imagens Chainguard (Wolfi) - base quase sem CVEs.
# O scanner do IDE analisa CADA stage; por isso deps/builder também precisam
# sair do node oficial (Debian/Alpine), não só o runner.

# ── Dependências ────────────────────────────────────────────────
FROM cgr.dev/chainguard/node:latest-dev AS deps
USER root
WORKDIR /app

RUN npm install -g pnpm@9.15.9

COPY package.json pnpm-lock.yaml ./
COPY patches ./patches
RUN pnpm install --frozen-lockfile

# ── Build ───────────────────────────────────────────────────────
FROM cgr.dev/chainguard/node:latest-dev AS builder
USER root
WORKDIR /app

RUN npm install -g pnpm@9.15.9

COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG NEXT_PUBLIC_SITE_URL=https://nsantos.dev
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

RUN pnpm build

# O serviço de encontro é um arquivo só e uma dependência. A cópia troca o atalho do pnpm pela pasta de verdade.
RUN mkdir -p /encontro/src/lab/link /encontro/src/lab/fire /encontro/node_modules && cp -r servico /encontro/ && cp src/lab/link/protocol.ts /encontro/src/lab/link/ && cp src/lab/fire/protocol.ts /encontro/src/lab/fire/ && cp -rL node_modules/ws /encontro/node_modules/ws

# ── Arquivos das versões anteriores ─────────────────────────────
# Quem está com o site aberto na hora do deploy ainda pede o JS da versão que
# carregou. O workflow de release troca este stage pela pasta com eles; em um
# build local, fica vazio.
FROM cgr.dev/chainguard/node:latest-dev AS anteriores
USER root
RUN mkdir /static

# ── Runtime ─────────────────────────────────────────────────────
FROM cgr.dev/chainguard/node:latest AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=anteriores --chown=node:node /static ./.next/static
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
# Só roda se o `docker-compose.encontro.yml` pedir: o site não depende dele.
COPY --from=builder --chown=node:node /encontro /encontro

USER node

EXPOSE 3000

# Chainguard node já entra com ENTRYPOINT ["node"]
CMD ["server.js"]
