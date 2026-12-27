FROM node:22-alpine AS base
WORKDIR /app
COPY package.json tsconfig.base.json ./
COPY packages ./packages
COPY apps/execution-worker ./apps/execution-worker
RUN npm install --workspace=@codelens/execution-worker --workspace=@codelens/shared-types --workspace=@codelens/trace-schema --include-workspace-root
RUN npm run build --workspace=@codelens/shared-types && npm run build --workspace=@codelens/trace-schema && npm run build --workspace=@codelens/execution-worker
EXPOSE 4010
CMD ["node", "apps/execution-worker/dist/index.js"]
