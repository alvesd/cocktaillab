---
name: debug
description: >
  Triage runtime issues in CocktailLab across production (`192.168.5.25`), Docker
  Compose services (`/opt/cocktaillab`), Nginx catalog/storage image proxying,
  Cloudflare Access provisioning, Gemini AI shelf scanning, SQLite/Meilisearch
  sync, and local git/worktrees. Trigger on: "debug", "/debug", "check health",
  "logs", "why is X broken", or "triage error".
---

# CocktailLab Debug Runbook

> **Scope:** CocktailLab-specific — shadows global `debug` in this repository.

**Security rule:** NEVER print, grep, or echo secret values from `/opt/cocktaillab/.env`, `/opt/cocktaillab/mobile-remote-config.json`, `~/.appstoreconnect/asc.env`, or `.p8` keys onto stdout. Inspect only non-secret config keys or HTTP status codes.

## SSH Setup

Always build identity flags safely for zsh + `set -eo pipefail`:

```bash
KEYS=()
for k in "$HOME/.ssh/id_ed25519_homelab" "$HOME/.ssh/id_ed25519" "$HOME/.ssh/id_25519" "$HOME/.ssh/homelab_cloud_deploy"; do
  if [ -s "$k" ]; then KEYS+=(-i "$k"); fi
done
```

## 1. Production Container, Disk & Nginx Triage (`192.168.5.25`)

Check disk usage first — CT 114 has an `8.0G` root volume (`ZFSPool1/subvol-114-disk-0`); if `/` hits `100%`, Docker builds and `dockerd` operations hang:

```bash
ssh "${KEYS[@]}" -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=10 root@192.168.5.25 "bash -s" <<'REMOTE_EOF'
df -h /
journalctl --disk-usage
cd /opt/cocktaillab && docker compose ps
docker compose logs --tail=50 cocktaillab-api cocktaillab-frontend
REMOTE_EOF
```

Safe cleanup when `/` is tight (never run `docker system prune --volumes`):

```bash
journalctl --vacuum-size=50M && apt-get clean && docker image prune -f
```

## 2. Image Proxy & Cloudflare Access HTTP Checks

Verify both LAN (`:3100`) and TLS/Access (`:3443`) paths, plus `/catalog/` & `/storage/` reverse proxying (`frontend/nginx.chainguard.conf`):

```bash
curl -s -o /dev/null -w "http_root=%{http_code}\n" http://127.0.0.1:3100/
curl -sk -o /dev/null -w "https_root=%{http_code}\n" https://127.0.0.1:3443/
curl -s -o /dev/null -w "remote_config_lan=%{http_code}\n" http://127.0.0.1:3100/api/server/remote-config      # expect 401
curl -sk -o /dev/null -w "remote_config_https=%{http_code}\n" https://127.0.0.1:3443/api/server/remote-config  # expect 403
curl -s -o /dev/null -w "catalog_img=%{http_code} %{content_type}\n" http://127.0.0.1:3100/catalog/catalog/2026.11.29/cocktails/apple-kickin/apple-kickin.webp
```

If `/catalog/*.webp` returns `200 text/html` (the SPA fallback `index.html`), check `nginx.chainguard.conf` location ordering and `PublicMenuStandalone.tsx` path rewriting.

## 3. Gemini AI Shelf Scan & Backend Triage

- Check model name without printing keys:
  ```bash
  docker exec cocktaillab-api php -r "echo config('laravel-ai.providers.gemini.model') ?? getenv('GEN_AI_MODEL'), PHP_EOL;"
  ```
- **Known Gemini gotcha:** `gemini-2.5-flash` and `gemini-2.5-flash-lite` can return HTTP `404` (`no longer available to new users`) on newer AI Studio keys; set `GEN_AI_MODEL=gemini-3.5-flash-lite` (or `gemini-3.5-flash`) in `/opt/cocktaillab/.env` and recreate `cocktaillab-api`.
- Check Laravel logs inside `cocktaillab-api`:
  ```bash
  docker exec cocktaillab-api tail -n 80 storage/logs/laravel.log
  ```

## 4. Database & Meilisearch Sync

Inspect SQLite counts in `/opt/cocktaillab` via `cocktaillab-api` and resync search after direct DB updates:

```bash
docker exec cocktaillab-api php artisan bar:refresh-search
docker exec cocktaillab-api php artisan cache:clear
```

## 5. Local Workspace Health

```bash
git status -sb
git worktree list
docker compose ps 2>/dev/null || true
```
