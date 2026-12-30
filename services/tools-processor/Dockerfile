# Build context is the repository root:
#   docker build -f services/tools-processor/Dockerfile -t nyrven-tools-processor .
# The processor depends on the local shared contract package at packages/tools-contract.

FROM node:22-bookworm-slim AS build
WORKDIR /app

COPY packages/tools-contract/package.json packages/tools-contract/package-lock.json packages/tools-contract/tsconfig.json ./packages/tools-contract/
COPY packages/tools-contract/src ./packages/tools-contract/src
RUN cd packages/tools-contract && npm ci --no-audit --no-fund && npm run build

COPY services/tools-processor/package.json services/tools-processor/package-lock.json ./services/tools-processor/
RUN cd services/tools-processor && npm ci --no-audit --no-fund

COPY services/tools-processor/tsconfig.json services/tools-processor/tsconfig.build.json ./services/tools-processor/
COPY services/tools-processor/heic-decode.worker.cjs ./services/tools-processor/heic-decode.worker.cjs
COPY services/tools-processor/src ./services/tools-processor/src
RUN cd services/tools-processor && npm run build
RUN cd services/tools-processor && npm prune --omit=dev --no-audit --no-fund

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production \
    PROCESSOR_HEALTH_HOST=0.0.0.0 \
    PROCESSOR_HEALTH_PORT=8080
WORKDIR /app

RUN useradd --system --uid 10001 --create-home processor

COPY --from=build /app/packages/tools-contract/package.json ./packages/tools-contract/package.json
COPY --from=build /app/packages/tools-contract/dist ./packages/tools-contract/dist
COPY --from=build /app/services/tools-processor/package.json ./services/tools-processor/package.json
COPY --from=build /app/services/tools-processor/node_modules ./services/tools-processor/node_modules
COPY --from=build /app/services/tools-processor/dist ./services/tools-processor/dist
COPY --from=build /app/services/tools-processor/heic-decode.worker.cjs ./services/tools-processor/heic-decode.worker.cjs

WORKDIR /app/services/tools-processor
USER processor
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PROCESSOR_HEALTH_PORT || 8080) + '/healthz').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist/index.js"]
