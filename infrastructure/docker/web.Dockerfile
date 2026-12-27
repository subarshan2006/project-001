FROM node:22-alpine AS build
WORKDIR /app
COPY package.json tsconfig.base.json ./
COPY packages ./packages
COPY apps/web ./apps/web
RUN npm install --workspace=@codelens/web --workspace=@codelens/shared-types --workspace=@codelens/trace-schema --workspace=@codelens/visualization-core --include-workspace-root
RUN npm run build --workspace=@codelens/shared-types && npm run build --workspace=@codelens/trace-schema && npm run build --workspace=@codelens/visualization-core && npm run build --workspace=@codelens/web

FROM nginx:alpine
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
