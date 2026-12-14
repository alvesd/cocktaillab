---
name: prodpush
description: >
  Deploy the CocktailLab web frontend (`alvesd/cocktaillab-frontend:latest`) from
  `master` to production on `192.168.5.25` (`/opt/cocktaillab`). Runs web tests
  and Vite build, verifies clean worktrees and secret hygiene, merges `develop`
  into `master`, checks remote disk space on CT 114, builds & pushes the Docker
  image, pulls to align `RepoDigests`, recreates `cocktaillab-frontend`, and
  verifies HTTP endpoints and catalog image proxying. Trigger on: "prodpush",
  "/prodpush", "deploy frontend", "push web to prod", or "update web app". NOT
  for native iOS/Android releases — that is `mobilepush`.
---

# ProdPush — CocktailLab Web Frontend Deploy

Deploys `frontend/` from `master` to `alvesd/cocktaillab-frontend:latest` and recreates `cocktaillab-frontend` inside `/opt/cocktaillab` on `192.168.5.25`.

> **Scope:** CocktailLab-specific — shadows global `deploy` in this repository.

## Production Target

| Component | Value |
|---|---|
| Host | `192.168.5.25` (SSH `root`) |
| Stack dir | `/opt/cocktaillab` (`cocktaillab-frontend`, `cocktaillab-api`, `cocktaillab-redis`, `cocktaillab-meilisearch`) |
| Image | `docker.io/alvesd/cocktaillab-frontend:latest` |
| Ports | HTTP `3100`, HTTPS `3443` |
| Public URL | `https://bar.alves.us` |

Always build SSH identity flags using `if` statements so `set -eo pipefail` under zsh never aborts on missing candidate keys:

```bash
KEYS=()
for k in "$HOME/.ssh/id_ed25519_homelab" "$HOME/.ssh/id_ed25519" "$HOME/.ssh/id_25519" "$HOME/.ssh/homelab_cloud_deploy"; do
  if [ -s "$k" ]; then KEYS+=(-i "$k"); fi
done
```

## Step 1 — Preflight, Hygiene Scan & Web Verification

1. Check active worktrees and ensure no unexpected untracked secrets are staged (`alvesd/cocktaillab` is a public GitHub repo):
   ```bash
   set -eo pipefail
   git worktree list
   git status -sb
   ```
   Never commit `.env`, `mobile-remote-config.json`, `*.p8`, `*.jks`, `*.keystore`, `*.p12`, `*.mobileprovision`, `*.aab`, or `*.ipa`.
2. Run frontend unit tests and production TypeScript + Vite build:
   ```bash
   (cd frontend && npm test && npm run build)
   ```

## Step 2 — Commit & Sync `develop` → `master`

Keep `develop` as the working branch and merge fast-forward/cleanly into `master` for deployment, then switch back to `develop`:

```bash
set -eo pipefail
git checkout develop
# Stage and commit intended files first if working tree has uncommitted changes
git push origin develop
git checkout master
git merge develop
git push origin master
git checkout develop
git rev-parse --short develop master
```

## Step 3 — Check Remote Disk Space (`192.168.5.25` 8.0G CT 114)

CT 114 (`ZFSPool1/subvol-114-disk-0`) is `8.0G`. Check free space before building and reclaim only safe OS caches / dangling images if `< 1.0G` is available:

```bash
ssh "${KEYS[@]}" -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15 root@192.168.5.25 "bash -s" <<'REMOTE_EOF'
set -eo pipefail
df -h /
AVAIL_KB=$(df -Pk / | awk 'NR==2 {print $4}')
if [ "$AVAIL_KB" -lt 1048576 ]; then
  journalctl --vacuum-size=50M
  apt-get clean
  docker image prune -f
  df -h /
fi
REMOTE_EOF
```

**NEVER** run `docker system prune --volumes`, and never remove tagged images, named volumes, or files under `/opt/cocktaillab`.

## Step 4 — Stream `master` & Build / Push / Recreate

Always use **two separate SSH calls** — never pipe `git archive` and `bash -s` into the same `ssh` command (tar bytes get read by bash):

```bash
set -eo pipefail
git archive master frontend | ssh "${KEYS[@]}" -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=30 root@192.168.5.25 \
  "rm -rf /tmp/cocktaillab-build && mkdir -p /tmp/cocktaillab-build && tar -xf - -C /tmp/cocktaillab-build"

ssh "${KEYS[@]}" -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=30 root@192.168.5.25 "bash -s" <<'REMOTE_EOF'
set -eo pipefail
docker build --no-cache -t alvesd/cocktaillab-frontend:latest -f /tmp/cocktaillab-build/frontend/Dockerfile /tmp/cocktaillab-build/frontend
docker push alvesd/cocktaillab-frontend:latest
rm -rf /tmp/cocktaillab-build
docker builder prune -af
cd /opt/cocktaillab
docker compose pull cocktaillab-frontend
docker compose up -d --force-recreate cocktaillab-frontend
docker image prune -f
REMOTE_EOF
```

Pulling after push aligns local `RepoDigests` with Docker Hub so Watchtower/Portainer do not report drift.

## Step 5 — Verify Live Health, Digest & Proxies

Use `grep -c` instead of `grep -q` under `set -eo pipefail` to avoid SIGPIPE `curl: (23)`:

```bash
ssh "${KEYS[@]}" -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15 root@192.168.5.25 "bash -s" <<'REMOTE_EOF'
set -eo pipefail
df -h /
cd /opt/cocktaillab && docker compose ps
docker image inspect alvesd/cocktaillab-frontend:latest --format '{{json .RepoDigests}}'
test ! -e /tmp/cocktaillab-build && echo "build dir cleaned"

test "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3100/)" = "200"
test "$(curl -sk -o /dev/null -w '%{http_code}' https://127.0.0.1:3443/)" = "200"
test "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3100/api/server/version)" = "200"
test "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3100/api/server/remote-config)" = "401"
test "$(curl -sk -o /dev/null -w '%{http_code}' https://127.0.0.1:3443/api/server/remote-config)" = "403"
IMG_RES=$(curl -s -o /dev/null -w '%{http_code} %{content_type}' http://127.0.0.1:3100/catalog/catalog/2026.11.29/cocktails/apple-kickin/apple-kickin.webp)
echo "catalog_img=$IMG_RES"
test "$IMG_RES" = "200 image/webp"
REMOTE_EOF
```

Remind the user to hard-refresh (`Cmd+Shift+R`) if the browser caches an older bundle.
