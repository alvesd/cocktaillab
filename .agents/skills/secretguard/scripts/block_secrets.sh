#!/usr/bin/env bash
# Claude Code PreToolUse hook (matcher: Bash). Blocks `git commit` / `git push` when
# staged changes contain CocktailLab secrets, signing files, or mobile release binaries.
# Exit 2 = block; stderr is shown to the agent. Exit 0 = allow.
set -euo pipefail

input=$(cat)
field() {
  python3 -c 'import json,sys; d=json.load(sys.stdin); cur=d
for k in sys.argv[1].split("."):
  cur = cur.get(k, {}) if isinstance(cur, dict) else {}
print(cur if isinstance(cur, str) else "")' "$1" <<<"$input"
}

cmd=$(field 'tool_input.command')
cwd=$(field 'cwd')
cwd="${cwd:-.}"

# Only inspect git commit and git push invocations.
echo "$cmd" | grep -qE '\bgit\b.*\b(commit|push)\b' || exit 0
cd "$cwd" 2>/dev/null || exit 0
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || exit 0

problems=()

# 1. Sensitive files that must never be committed in a public repo.
while IFS= read -r f; do
  [ -z "$f" ] && continue
  base=$(basename "$f")
  case "$base" in
    .env.example|*.example|*.example.json)
      continue ;;
    .env|.env.*|mobile-remote-config.json|credentials.json|play-service-account.json|key.properties|*.jks|*.keystore|*.p12|*.p8|*.mobileprovision|asc.env|*.pem|*.key|*.aab|*.ipa)
      problems+=("staged sensitive file: $f") ;;
  esac
done < <(git diff --cached --name-only)

# 2. Secret-looking content in newly added staged lines (skip test mocks/placeholders).
added=$(git diff --cached -U0 | grep -E '^\+[^+]' || true)

if echo "$added" | grep -qE 'AIza[0-9A-Za-z_-]{35}|AQ\.[A-Za-z0-9_-]{30,}'; then
  problems+=("Google / Gemini API key pattern")
fi

if echo "$added" | grep -qE 'cfast_[A-Za-z0-9]{16,}'; then
  problems+=("Cloudflare Access service token secret (cfast_...)")
fi

if echo "$added" | grep -vE '0{32}\.access|test-client-id|example' | grep -qE '[0-9a-f]{32}\.access'; then
  problems+=("Cloudflare Access service token client ID (<hex>.access)")
fi

if echo "$added" | grep -qE '(storePassword|keyPassword)=[^[:space:]]+'; then
  problems+=("Android keystore password")
fi

if echo "$added" | grep -qE -- '-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----'; then
  problems+=("private key material")
fi

if echo "$added" | grep -E '^\+[[:space:]]*(GEMINI_API_KEY|CF_ACCESS_CLIENT_SECRET)[[:space:]]*[:=][[:space:]]*[^[:space:]]+' \
     | grep -vqE '<|\$\{|YOUR_|REPLACE|example|placeholder|""|'\'\'''; then
  problems+=("inline GEMINI_API_KEY or CF_ACCESS_CLIENT_SECRET assignment")
fi

if [ ${#problems[@]} -gt 0 ]; then
  {
    echo "secretguard blocked this git command. Staged changes contain:"
    printf '  - %s\n' "${problems[@]}"
    echo "Unstage offending files (git restore --staged <file>) or use placeholders/env vars."
  } >&2
  exit 2
fi
exit 0
