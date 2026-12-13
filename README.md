<p align="center">
  <img src="mobile/assets/icon.png" alt="CocktailLab Icon" width="120" />
</p>

<h1 align="center">CocktailLab</h1>

<p align="center">
  <strong>Luxury Speakeasy Web Client, Public Guest Menu &amp; Expo Mobile Companion powered by Bar Assistant</strong>
</p>

<p align="center">
  <a href="https://github.com/karlomikus/bar-assistant"><img src="https://img.shields.io/badge/Fork%20of-bar--assistant-e2b86b?style=for-the-badge" alt="Fork of Bar Assistant"></a>
  <img src="https://img.shields.io/github/license/alvesd/cocktaillab?style=for-the-badge" alt="MIT License">
  <img src="https://img.shields.io/badge/Frontend-React%2019%20%2B%20Chainguard%20Nginx-34d399?style=for-the-badge" alt="Frontend Stack">
  <img src="https://img.shields.io/badge/Mobile-Expo%20%2F%20iOS%20%26%20Android-38bdf8?style=for-the-badge" alt="Mobile Stack">
</p>

---

## About This Fork

**CocktailLab** (`alvesd/cocktaillab`) is an extended fork of [karlomikus/bar-assistant](https://github.com/karlomikus/bar-assistant) (`v6`, MIT License).

While upstream **Bar Assistant** provides the Laravel 12 / PHP 8.4 API backend (and pairs separately with Salt Rim), this repository adds:

1. **Speakeasy Web Application (`frontend/`)** — A dark-obsidian & champagne-gold React 19 / Vite / Tailwind CSS v4 frontend with an interactive **Preview Mode** and live **Bar Assistant v6** API integration.
2. **Locked-Down Public Guest Menu (`menu.*` / `/menu/<slug>`)** — Read-only public menu micro-site with a dedicated Nginx allowlist (no auth endpoints exposed), bar switcher, and full cocktail detail modal.
3. **AI Shelf Photo Confirmation Flow (Backend + Web + Mobile)** — Supports `dry_run` shelf analysis (`POST /api/generate/shelf-from-photo`) and interactive confirmation modals so users review, select/deselect, and confirm detected bottles before adding them to bar inventory.
4. **Native iOS & Android Companion App (`mobile/`)** — Expo React Native app featuring an AI camera shelf scanner, recipe ledger, cellar management, multi-bar switching, and **Cloudflare Access Service Token** authentication (`CF-Access-Client-Id` / `CF-Access-Client-Secret` stored in iOS Keychain / Android Keystore).
5. **Hardened Chainguard Production Stack (`docker-compose.prod.yml`)** — Uses CVE-hardened Chainguard Nginx (non-root, read-only rootfs, TLS 1.3 with post-quantum hybrid key exchange), Chainguard Redis, Meilisearch, and `barassistant/server:v6`.

---

## Screenshots

### Web Application

| Lounge Dashboard | Cocktail Library |
| :---: | :---: |
| ![Lounge Dashboard](docs/screenshots/web-lounge.png) | ![Cocktail Library](docs/screenshots/web-cocktails.png) |

| Recipe Detail & Batch Scaling | AI Shelf Scan Confirmation |
| :---: | :---: |
| ![Recipe Detail](docs/screenshots/web-cocktail-detail.png) | ![AI Shelf Scan Confirmation](docs/screenshots/web-shelf-scan-confirm.png) |

| Public Guest Menu | Mixology Lab (Batch & Dilution) |
| :---: | :---: |
| ![Public Guest Menu](docs/screenshots/web-guest-menu.png) | ![Mixology Lab](docs/screenshots/web-mixology-lab.png) |

### Mobile Companion App (iOS & Android)

<p align="center">
  <img src="docs/screenshots/mobile-showcase.png" alt="CocktailLab Mobile Companion App Showcase" width="100%" />
</p>

> App Store (`1284×2778`) and Google Play (`1080×1920` + `1024×500` feature graphic) store assets are stored under [`docs/screenshots/store/`](docs/screenshots/store/).

---

## Fork Features

### Speakeasy Web UI (`frontend/`)
- **Lounge Dashboard** — KPIs (recipes, shelf bottles, makeable cocktails, average pour cost), "Next Bottle to Buy" unlock recommendations, AI shelf photo upload/camera capture, and a mobile guest menu preview.
- **Cocktail Library & Editor** — Filter by flavor tags, favorites, or **Can Make Now**; scale recipes (`1x` / `2x` / `4x`), switch units (`OZ` / `ML` / `CL`), create/edit recipes, or import from URL/freeform text.
- **My Shelf & Shopping List** — Search and toggle stocked bottles and shopping list items in real time.
- **AI Shelf Scanner with Confirmation** — Snap or upload a shelf photo, review **New Additions** vs. **Already on Shelf** and **Unmatched Labels**, and confirm before modifying inventory.
- **Live Guest Menu Publisher** — Customize menu sections, add/remove drinks with pricing, toggle **Public Menu Live** (`GET`/`POST /api/menu`), copy bar-specific share URLs, and print menus.
- **Mixology Lab** — Pre-dilution batch calculator (water volume + 750 ml bottle count) and spirit distribution analytics.

### Mobile Companion App (`mobile/`)
- **AI Camera Shelf Scanner (`expo-camera` & `expo-image-picker`)** — Capture live shelf photos with flash control or pick from your photo library, then confirm detected additions before stocking.
- **Cloudflare Access Service Token Support** — Connect securely to Zero Trust–protected Bar Assistant servers using `CF-Access-Client-Id` and `CF-Access-Client-Secret` stored in `expo-secure-store` (survives user sign-out).
- **Full Bar Sync** — Multi-bar switcher, makeable drink filtering, favorites, unit switching (`OZ` / `ML` / `CL`), and shelf toggles.

### Upstream Bar Assistant API Features
- Over 500 cocktail recipes and 250+ categorized ingredients via [`bar-assistant/data`](https://github.com/bar-assistant/data)
- Multi-bar & member role permissions, Sanctum personal access tokens, and SSO support
- Automatic ABV calculation, ingredient substitutes, variations, ratings, and collections
- Meilisearch full-text indexing, Prometheus metrics, and OpenAPI 3.1 contract (`docs/openapi-generated.yaml`)

---

## Installation & Deployment

### 1. Production Docker Compose (Recommended)

CocktailLab runs alongside the official `barassistant/server:v6` image, Meilisearch, and Chainguard Redis. See [DOCKER.md](DOCKER.md) for full Docker Hub documentation.

```bash
git clone https://github.com/alvesd/cocktaillab.git
cd cocktaillab
```

Create a `.env` file alongside `docker-compose.prod.yml`:

```env
MEILI_MASTER_KEY=change-me-to-a-long-random-master-key
GEN_AI_PROVIDER=gemini
GEN_AI_MODEL=gemini-2.5-flash
GEN_AI_IMAGE_PROVIDER=gemini
GEN_AI_CLASSIFICATION_PROVIDER=gemini
GEMINI_API_KEY=your-gemini-api-key
```

Place your TLS certificate/key (`origin.pem` and `origin.key`) at `/opt/cocktaillab/certs` (or adjust the volume mount in `docker-compose.prod.yml`), then start the stack:

```bash
docker compose -f docker-compose.prod.yml up -d
```

- **Main App & API:** `http://<host>:3100` / `https://<host>:3443`
- **Public Guest Menu (`menu.*` hostname):** Routes matching `menu.*` (or `/menu/<slug>`) serve the standalone read-only guest menu and restrict Nginx to `GET/HEAD /api/public/*`, `/api/images/*/thumb`, and `/uploads/*` (blocking all auth and write endpoints with `403`).

### 2. Building the Frontend Container Image

```bash
docker build -t alvesd/cocktaillab-frontend:latest ./frontend
```

### 3. Local Web Development

```bash
cd frontend
npm ci
npm run dev        # Vite dev server on http://localhost:5173 (proxies /api -> localhost:8000)
```

Production build check:

```bash
cd frontend
npm run build      # Runs tsc -b && vite build
```

### 4. Mobile App (Expo / TestFlight / Google Play)

```bash
cd mobile
npm ci
npm run typecheck  # Runs tsc --noEmit
npm start          # Starts Expo Metro bundler
```

#### Building & Submitting to App Stores (EAS)

Production builds are configured in [`mobile/eas.json`](mobile/eas.json) (`appVersionSource: "remote"`):

```bash
cd mobile
# Android AAB for Google Play Internal Testing
EAS_SKIP_AUTO_FINGERPRINT=1 eas build --platform android --profile production

# iOS IPA for TestFlight
EAS_SKIP_AUTO_FINGERPRINT=1 eas build --platform ios --profile production
npm run submit:ios
```

#### Connecting Mobile Behind Cloudflare Access
1. In **Cloudflare Zero Trust**, create a **Service Token** (`Client ID` + `Client Secret`) and attach a **Service Auth** policy to your Bar Assistant application hostname.
2. In the CocktailLab mobile app (**Account** tab), expand **Cloudflare Access service token** and enter the Client ID and Client Secret alongside your server URL (`https://bar.example.com/api`).

---

## Backend & API Development

For local Laravel API development with Docker Compose:

```bash
docker compose up -d
docker compose exec app composer test
docker compose exec app vendor/bin/phpstan analyse
docker compose exec app vendor/bin/pint --test
```

### Upstream Documentation & Environment Variables

- Upstream Bar Assistant Docs: [docs.barassistant.app](https://docs.barassistant.app/)
- Key API env vars used by `docker-compose.prod.yml`:
  - `APP_URL`, `REDIS_HOST`, `CACHE_DRIVER`, `SESSION_DRIVER`
  - `MEILISEARCH_HOST`, `MEILISEARCH_KEY`
  - `ALLOW_REGISTRATION`, `MAIL_REQUIRE_CONFIRMATION`, `AUTH_TOKEN_EXPIRATION_DAYS`
  - `GEN_AI_PROVIDER`, `GEN_AI_MODEL`, `GEN_AI_IMAGE_PROVIDER`, `GEN_AI_CLASSIFICATION_PROVIDER`, `GEMINI_API_KEY`

---

## Upstream Attribution & License

CocktailLab is forked from [Bar Assistant](https://github.com/karlomikus/bar-assistant) by [Karlo Mikuš](https://github.com/karlomikus) and licensed under the [MIT License](LICENSE).
