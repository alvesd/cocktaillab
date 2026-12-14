---
name: prod-push-all
description: >
  Orchestrate a full-stack CocktailLab release across Web (`prodpush`), iOS
  TestFlight (`mobilepush`), and Android Play Internal (`mobilepush`): run
  all preflights and hygiene checks once, sync `develop` into `master`, fan
  out parallel release workers without git mutations, and verify production
  endpoints plus store submissions. Trigger on: "prod-push-all",
  "/prod-push-all", "deploy everything", "push web and mobile", or "full
  release".
---

# Prod-Push-All — Multi-Agent CocktailLab Release (Web + iOS + Android)

Coordinates one shared preflight and git sync (`develop` → `master`), then fans out **three parallel workers** to ship Web (`192.168.5.25`), Android Play Internal, and iOS TestFlight simultaneously without workspace races.

## Multi-Agent Topology

```
Coordinator (Phase 1: sequential)
  ├─ Worktree check + secret/hygiene scan
  ├─ Web tests & build (`frontend/`) + Mobile typecheck & tests (`mobile/`)
  ├─ Commit on `develop`, push `origin/develop`, merge to `master`, push `origin/master`, checkout `develop`
  │
  ├──▶ Agent 1: Web Frontend ProdPush Agent (`prodpush`)
  ├──▶ Agent 2: Android MobilePush Agent (`mobilepush` Android `.aab` + Play Internal)
  └──▶ Agent 3: iOS MobilePush Agent (`mobilepush` iOS + TestFlight)
  │
Coordinator (Phase 3: after all 3 finish)
  └─ Verify production disk/Docker/HTTP health, confirm TestFlight & Play builds, check clean git status
```

Spawn all three workers in a single turn using `invoke_subagent` (`TypeName: "self"`, `Workspace: "inherit"`) with distinct roles:
- `"Web Frontend ProdPush Agent"`
- `"Android MobilePush Agent"`
- `"iOS MobilePush Agent"`

Pass `MASTER_SHA`, `DEVELOP_SHA`, and the resolved `.agents/skills` path inside every worker's brief.

## Shared-Workspace Safety Rules (Mandatory for All Workers)

1. **No git mutations in workers:** Phase 1 owns all `git add` / `git commit` / `git checkout` / `git merge` / `git push` calls. Workers must NOT alter branches, working tree files, or tracked configs.
2. **Never commit secrets or binaries:** Never print `~/.appstoreconnect/asc.env`, `/opt/cocktaillab/.env`, `mobile-remote-config.json`, `*.p8`, `*.jks`, or `*.aab` credentials.
3. **Zsh + `set -eo pipefail` SSH array rule:** Always build SSH identity flags using `if` statements (`if [ -s "$k" ]; then KEYS+=(-i "$k"); fi`).
4. **Always use `EAS_SKIP_AUTO_FINGERPRINT=1`** when invoking `eas` inside `mobile/`.

---

## Phase 1 — Coordinator: Preflight, Hygiene Scan & Git Sync

```bash
set -eo pipefail
cd /Users/darrin/Projects/cocktaillab
git worktree list
git status -sb

(cd frontend && npm test && npm run build)
(cd mobile && npm run typecheck && npm test)

# After committing any intended changes on develop:
git checkout develop
git push origin develop
git checkout master
git merge develop
git push origin master
git checkout develop

DEVELOP_SHA=$(git rev-parse --short develop)
MASTER_SHA=$(git rev-parse --short master)
echo "develop=$DEVELOP_SHA master=$MASTER_SHA"
```

---

## Phase 2 — Parallel Workers

- **Agent 1 (`Web Frontend ProdPush Agent`):** Follow `.agents/skills/prodpush/SKILL.md` Steps 3–5 using `master` (`$MASTER_SHA`): ensure `192.168.5.25` has `>= 1.0G` free (safe journal/apt/dangling-image cleanup only), stream `git archive master frontend`, build & push `alvesd/cocktaillab-frontend:latest`, pull & `--force-recreate cocktaillab-frontend`, and run HTTP/digest checks. Report `RepoDigests`, `df -h /`, and HTTP check outputs.
- **Agent 2 (`Android MobilePush Agent`):** Follow `.agents/skills/mobilepush/SKILL.md` Step 3 from `mobile/`: run `EAS_SKIP_AUTO_FINGERPRINT=1 eas build --platform android --profile production --non-interactive`, download `.aab` to gitignored `mobile/cocktaillab-release.aab`, and submit to Google Play Internal Testing (`4973827416803808558`). Report `versionCode`, EAS build ID, and submission status.
- **Agent 3 (`iOS MobilePush Agent`):** Follow `.agents/skills/mobilepush/SKILL.md` Step 2 from `mobile/`: run `EAS_SKIP_AUTO_FINGERPRINT=1 eas build --platform ios --profile production --non-interactive` and `EAS_SKIP_AUTO_FINGERPRINT=1 eas submit --platform ios --latest --non-interactive` (`ascAppId: 6846775985`). Report iOS `buildNumber`, EAS build ID, and TestFlight submission status.

Wait reactively (stop calling tools) until all three workers report back.

---

## Phase 3 — Coordinator: Final Verification & Unified Summary

1. Confirm `git status -sb` is clean on `develop` (`mobile/cocktaillab-release.aab` stays gitignored).
2. Double-check Web `RepoDigests`, container health (`cocktaillab-api` healthy, `cocktaillab-frontend` Up), iOS TestFlight submission status, and Android Play Internal build `versionCode`.
3. Present one unified release summary with verified SHAs, digests, build numbers, and live URL checks (`https://bar.alves.us`).
