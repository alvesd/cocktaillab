# CocktailLab Frontend (`alvesd/cocktaillab-frontend`)

**CocktailLab** is a dark-speakeasy web client, public guest menu host, and mobile companion stack built as a fork of [karlomikus/bar-assistant](https://github.com/karlomikus/bar-assistant).

- **GitHub Repository:** [github.com/alvesd/cocktaillab](https://github.com/alvesd/cocktaillab)
- **Upstream API Server:** [barassistant/server](https://hub.docker.com/r/barassistant/server)
- **License:** MIT

---

## What's Included in This Image

`alvesd/cocktaillab-frontend` bundles the React 19 / TypeScript / Tailwind CSS v4 frontend served by **Chainguard Nginx** (`cgr.dev/chainguard/nginx:latest`) with:

- **Speakeasy Web Client** — Lounge dashboard, cocktail library & recipe editor, URL/AI recipe importer, cellar/shelf inventory, shopping list, collections, live guest menu editor/publisher, and Mixology Lab batch calculator.
- **AI Shelf Photo Confirmation** — Upload or snap a photo of your liquor shelf (`/api/generate/shelf-from-photo`) and review/confirm detected bottles before stocking them.
- **Hardened Public Guest Menu Host (`menu.*`)** — Requests matching `menu.*` render the read-only guest menu without authentication, and Nginx hard-blocks all non-public `/api/*` endpoints with `403`.
- **Security Hardening** — Non-root Chainguard image, `server_tokens off`, TLS 1.3 with post-quantum hybrid key exchange (`X25519MLKEM768` / `SecP256r1MLKEM768`), HSTS, `X-Frame-Options: SAMEORIGIN`, and `X-Content-Type-Options: nosniff`.

---

## Screenshots

| Lounge Dashboard | AI Shelf Scan Confirmation |
| :---: | :---: |
| ![Lounge Dashboard](https://raw.githubusercontent.com/alvesd/cocktaillab/develop/docs/screenshots/web-lounge.png) | ![AI Shelf Scan Confirmation](https://raw.githubusercontent.com/alvesd/cocktaillab/develop/docs/screenshots/web-shelf-scan-confirm.png) |

| Public Guest Menu | Mobile Companion App |
| :---: | :---: |
| ![Public Guest Menu](https://raw.githubusercontent.com/alvesd/cocktaillab/develop/docs/screenshots/web-guest-menu.png) | ![Mobile Companion App](https://raw.githubusercontent.com/alvesd/cocktaillab/develop/docs/screenshots/mobile-showcase.png) |

---

## Quick Start (`docker-compose.yml`)

```yaml
services:
  cocktaillab-meilisearch:
    image: getmeili/meilisearch:v1.56
    container_name: cocktaillab-meilisearch
    restart: unless-stopped
    environment:
      - MEILI_MASTER_KEY=${MEILI_MASTER_KEY:-replace-with-long-random-key}
      - MEILI_NO_ANALYTICS=true
      - MEILI_UPGRADE_DB=true
    volumes:
      - cocktaillab_meili:/meili_data
    networks:
      - cocktaillab_net

  cocktaillab-redis:
    image: cgr.dev/chainguard/redis:latest
    container_name: cocktaillab-redis
    restart: unless-stopped
    command: ["--save", "", "--appendonly", "no"]
    read_only: true
    tmpfs:
      - /tmp
    security_opt:
      - no-new-privileges:true
    networks:
      - cocktaillab_net

  cocktaillab-api:
    image: barassistant/server:v6
    container_name: cocktaillab-api
    restart: unless-stopped
    depends_on:
      - cocktaillab-meilisearch
      - cocktaillab-redis
    environment:
      - APP_URL=https://bar.example.com
      - LOG_CHANNEL=stderr
      - MEILISEARCH_HOST=http://cocktaillab-meilisearch:7700
      - MEILISEARCH_KEY=${MEILI_MASTER_KEY:-replace-with-long-random-key}
      - REDIS_HOST=cocktaillab-redis
      - CACHE_DRIVER=redis
      - SESSION_DRIVER=redis
      - ALLOW_REGISTRATION=true
      - MAIL_REQUIRE_CONFIRMATION=false
      - GEN_AI_PROVIDER=${GEN_AI_PROVIDER:-gemini}
      - GEN_AI_MODEL=${GEN_AI_MODEL:-gemini-2.5-flash}
      - GEN_AI_IMAGE_PROVIDER=${GEN_AI_IMAGE_PROVIDER:-gemini}
      - GEN_AI_CLASSIFICATION_PROVIDER=${GEN_AI_CLASSIFICATION_PROVIDER:-gemini}
      - GEMINI_API_KEY=${GEMINI_API_KEY:-}
    volumes:
      - cocktaillab_data:/var/www/cocktails/storage/bar-assistant
    networks:
      - cocktaillab_net

  cocktaillab-frontend:
    image: alvesd/cocktaillab-frontend:latest
    container_name: cocktaillab-frontend
    restart: unless-stopped
    depends_on:
      - cocktaillab-api
    read_only: true
    tmpfs:
      - /tmp
    security_opt:
      - no-new-privileges:true
    volumes:
      - /opt/cocktaillab/certs:/etc/nginx/certs:ro
    ports:
      - "3100:8080"
      - "3443:8443"
    networks:
      - cocktaillab_net

volumes:
  cocktaillab_data:
  cocktaillab_meili:

networks:
  cocktaillab_net:
    driver: bridge
```

Start the stack:

```bash
docker compose up -d
```

---

## Container Configuration

### Ports

| Container Port | Protocol | Purpose |
| :--- | :--- | :--- |
| `8080` | HTTP | LAN / reverse-proxy listener (proxies `/api/` and `/uploads/` to `cocktaillab-api:8080`) |
| `8443` | HTTPS (TLS 1.3) | Origin CA listener for main app and `menu.*` public guest menu host |

### Required Mounts (for HTTPS on `:8443`)

Mount your TLS certificate and private key read-only to `/etc/nginx/certs`:
- `/etc/nginx/certs/origin.pem`
- `/etc/nginx/certs/origin.key`

*(If terminating TLS upstream at a reverse proxy and using `:8080` only, update or omit the `:8443` server block in [`frontend/nginx.chainguard.conf`](https://github.com/alvesd/cocktaillab/blob/develop/frontend/nginx.chainguard.conf).)*

### Upstream Service Requirement

The Nginx upstream expects the Bar Assistant API container to be reachable on the shared Docker network as **`cocktaillab-api:8080`**.

---

## Building from Source

```bash
git clone https://github.com/alvesd/cocktaillab.git
cd cocktaillab

# Single-arch local build
docker build -t alvesd/cocktaillab-frontend:latest ./frontend

# Multi-arch build & push
docker buildx build \
  --platform linux/amd64,linux/arm64 \
  -t alvesd/cocktaillab-frontend:latest \
  --push \
  ./frontend
```

---

## Mobile Companion App

CocktailLab also includes an Expo React Native mobile app ([`mobile/`](https://github.com/alvesd/cocktaillab/tree/develop/mobile)) with live camera AI shelf scanning and **Cloudflare Access Service Token** authentication (`CF-Access-Client-Id` / `CF-Access-Client-Secret`). See the [GitHub README](https://github.com/alvesd/cocktaillab#4-mobile-app-expo--testflight--google-play) for setup and EAS build instructions.
