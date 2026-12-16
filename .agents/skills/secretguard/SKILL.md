---
name: secretguard
description: >
  Install, verify, or explain CocktailLab's secret-blocking PreToolUse hook
  (`scripts/block_secrets.sh`), which blocks `git commit` / `git push` when
  staged changes contain `.env` files, `mobile-remote-config.json`, signing keys
  (`.p8`, `.jks`, `.keystore`, `.p12`, `.mobileprovision`, `key.properties`,
  `asc.env`), `.aab`/`.ipa` binaries, Gemini API keys, Cloudflare Access tokens,
  or inline credentials. Trigger on: "secretguard", "install the secret hook",
  "block secrets", or "why was my commit blocked".
---

# SecretGuard — Block Secrets Before Commit or Push

Because `alvesd/cocktaillab` is a **public** repository, `.gitignore` rules alone do not protect against `git add -f`, renamed secret files, or pasted API keys in code/config. This hook inspects staged changes whenever a `Bash` command invokes `git commit` or `git push` and exits with code `2` if any secret is staged.

## What It Blocks

1. **Sensitive staged filenames:**
   - `.env`, `.env.*` (allows `.env.example` / `*.example`)
   - `mobile-remote-config.json` (allows `mobile-remote-config.example.json`)
   - `credentials.json`, `play-service-account.json`, `key.properties`, `*.jks`, `*.keystore`, `*.p12`, `*.p8`, `*.mobileprovision`, `asc.env`, `*.pem`, `*.key`, `*.aab`, `*.ipa`
2. **Sensitive staged content in added diff lines (`+`):**
   - Google / Gemini API keys (`AIza[0-9A-Za-z_-]{35}`, `AQ\.[A-Za-z0-9_-]{30,}`)
   - Cloudflare Access service token secrets (`cfast_[A-Za-z0-9]{16,}`) and non-mock 32-hex `.access` client IDs
   - Android keystore passwords (`storePassword=...`, `keyPassword=...`)
   - Private key headers (`-----BEGIN ...PRIVATE KEY-----`)
   - Non-placeholder inline assignments to `GEMINI_API_KEY` or `CF_ACCESS_CLIENT_SECRET`

## Install (Per Local Clone)

1. Copy the hook script into `.claude/hooks/`:
   ```bash
   mkdir -p .claude/hooks
   cp .agents/skills/secretguard/scripts/block_secrets.sh .claude/hooks/block_secrets.sh
   chmod +x .claude/hooks/block_secrets.sh
   ```
2. Register it in `.claude/settings.json` (or `.claude/settings.local.json`, merging with any existing hooks):
   ```json
   {
     "hooks": {
       "PreToolUse": [
         {
           "matcher": "Bash",
           "hooks": [
             {
               "type": "command",
               "command": "\"$CLAUDE_PROJECT_DIR\"/.claude/hooks/block_secrets.sh"
             }
           ]
         }
       ]
     }
   }
   ```
3. Verify syntax and dry-run behavior:
   ```bash
   bash -n .agents/skills/secretguard/scripts/block_secrets.sh
   echo '{"tool_input":{"command":"git status"},"cwd":"."}' | .agents/skills/secretguard/scripts/block_secrets.sh
   ```

## When It Blocks

1. Read the listed reasons in stderr.
2. Unstage the offending file (`git restore --staged <file>`) or replace literal secrets with placeholders / environment variable references (`example`, `YOUR_KEY_HERE`, `${VAR}`).
3. Never bypass or weaken the hook script to push a secret.
