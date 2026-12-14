---
name: refactor
description: >
  Safely refactor CocktailLab web (`frontend/`), mobile (`mobile/`), and
  Laravel/DDD (`app/`, `src/`) code while preserving routes, API contracts,
  `Bar-Assistant-Bar-Id` tenant scoping, live-vs-demo isolation, web/mobile
  feature parity, and PHP conventions. Trigger on: "refactor", "/refactor",
  "clean up", or "consolidate duplicates".
---

# CocktailLab Refactor Skill

> **Scope:** CocktailLab-specific — shadows global `refactor` in this repository.

Use this skill when simplifying, deduplicating, or restructuring code in `/Users/darrin/Projects/cocktaillab`.

## Preservation Rules

1. **Preserve exact file paths and public symbol names** unless a rename is explicitly requested.
2. **Preserve HTTP & API contracts:** Keep Laravel routes, response shapes, HTTP status codes, and the `Bar-Assistant-Bar-Id` tenant header contract (`EnsureRequestHasBarQuery`) intact. Check OpenAPI attributes in `app/` when modifying endpoints.
3. **Preserve live-vs-demo isolation:** Never initialize or fall back to `DEMO_*` fixtures when `mode === 'live'` in `frontend/src/context/BarContext.tsx`, and keep collection/cocktail normalization consistent in `frontend/src/api/client.ts`.
4. **Preserve web & mobile parity:** Keep scanner, shelf, bar switching, and LAN/remote transport behaviors consistent across `frontend/` and `mobile/`.
5. **Preserve error messages and UX copy** asserted by Vitest, Jest, or PHPUnit tests.
6. **Keep refactors local:** Do not pull unrelated files or share test harnesses unless necessary.

## Language & Style Conventions

- **PHP (`app/`, `src/`):**
  - `declare(strict_types=1);` with explicit parameter and return types on all modified/new files.
  - Named parameters for clarity (`createCocktail(barId: $id, name: $name)`).
  - PHPDoc generics where required for PHPStan `level: max` (`src/`).
  - Follow `pint.json` (`psr12`, imports sorted by **line length**, not alphabetically).
  - Aggregate roots (`final`, private constructor, static factories) and `final readonly` value objects / services in `src/`.
- **TypeScript (`frontend/`, `mobile/`):**
  - Keep strict types clean (`tsc -b` in web, `tsc --noEmit` in mobile).
  - Extract duplicated logic into focused helpers rather than copy-pasting blocks across screens/views.

## Workflow & Verification

1. Check active worktrees (`git worktree list`) and read the full target functions before editing.
2. Apply focused, incremental changes.
3. Verify every touched layer before finishing:
   - `frontend/`: `(cd frontend && npm test && npm run build)`
   - `mobile/`: `(cd mobile && npm run typecheck && npm test)`
   - `app/` or `src/`: `docker compose exec app vendor/bin/pint --test`, `docker compose exec app vendor/bin/phpstan analyse`, and relevant PHPUnit suites.
