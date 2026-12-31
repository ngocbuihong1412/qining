# Keep this file out of the repository root: Railway builds any root Dockerfile
# instead of using its own builder, and it rejects VOLUME.
FROM --platform=$BUILDPLATFORM oven/bun:1.3.14-slim AS build
WORKDIR /app
COPY package.json bun.lock ./
# All runtime dependencies are plain JavaScript, so one install works for every CPU.
RUN bun install --frozen-lockfile --production --ignore-scripts
COPY . .
RUN mkdir /empty

FROM oven/bun:1.3.14-slim
WORKDIR /app
ENV NODE_ENV=production
# The bun user owns only the data folder, not the code.
COPY --from=build /app ./
COPY --from=build --chown=bun:bun /empty ./data
USER bun
VOLUME /app/data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD ["bun", "-e", "const r = await fetch(`http://127.0.0.1:${process.env.PORT ?? 3000}/healthz`); process.exit(r.ok ? 0 : 1)"]
CMD ["bun", "src/server.ts"]
