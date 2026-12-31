FROM node:24.11.1-bookworm-slim
WORKDIR /workspace
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/mobile/patches/ apps/mobile/patches/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm install --global "$(node -p 'require("./package.json").packageManager')" \
    && pnpm --filter @fitness/web... install --frozen-lockfile
COPY apps/web/ apps/web/
COPY packages/shared/ packages/shared/
COPY tsconfig.json ./
RUN pnpm build:web
EXPOSE 5173
CMD ["pnpm", "--filter", "@fitness/web", "dev", "--host", "0.0.0.0"]
