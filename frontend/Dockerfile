FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
ENV API_UPSTREAM=http://cocktaillab-api:8080
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY nginx-tls.conf.template /etc/nginx/nginx-tls.conf.template
COPY --chmod=755 docker-entrypoint-tls.sh /docker-entrypoint.d/99-tls.sh
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 80 443
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
CMD ["nginx", "-g", "daemon off;"]
