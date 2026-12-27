FROM node:22-alpine AS base
WORKDIR /app
COPY package.json tsconfig.base.json ./
COPY packages ./packages
COPY apps/api ./apps/api
RUN npm install --workspace=@codelens/api --workspace=@codelens/shared-types --workspace=@codelens/trace-schema --include-workspace-root
RUN npm run build --workspace=@codelens/shared-types && npm run build --workspace=@codelens/trace-schema && npm run build --workspace=@codelens/api
EXPOSE 4000
CMD ["node", "apps/api/dist/server.js"]
