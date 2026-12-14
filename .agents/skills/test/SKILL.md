---
name: test
description: >
  Run CocktailLab test and static-analysis suites across Web (`frontend/`),
  Mobile (`mobile/`), and Laravel backend (`app/`, `src/`). Covers Vitest + RTL,
  Vite/TypeScript build, Jest + RNTL, PHPUnit, Pint (`psr12`), and PHPStan
  (`level: max` on `src/`). Trigger on: "test", "/test", "run tests",
  "verify build", or before any deploy.
---

# CocktailLab Test Suite

> **Scope:** CocktailLab-specific — shadows global `test` in this repository.

Per `AGENTS.md`, write new tests **only when explicitly asked**; always run the relevant existing suites to verify changes.

## 1. Web Frontend (`frontend/`)

Runs Vitest (`jsdom` + `@testing-library/react`, with dialog and `URL.createObjectURL` stubs in `frontend/src/test/setup.ts`) and TypeScript + Vite production build:

```bash
cd frontend
npm test
npm run build
```

For targeted runs while iterating:

```bash
cd frontend && npx vitest run src/views/ShelfView.test.tsx
```

## 2. Mobile App (`mobile/`)

Runs TypeScript type checking (`~5.8.3`) and Jest (`jest-expo` + `@testing-library/react-native`):

```bash
cd mobile
npm run typecheck
npm test
```

For targeted runs:

```bash
cd mobile && npx jest src/screens/ScannerScreen.test.tsx --watchAll=false
```

## 3. Laravel / PHP Backend (`app/`, `src/`, `tests/`)

Requires the local dev Docker stack (`docker compose up -d` with Meilisearch running for `composer test` / integration & feature tests):

```bash
# Code style (psr12 with length-sorted imports)
docker compose exec app vendor/bin/pint --test

# Static analysis (level: max on src/ only)
docker compose exec app vendor/bin/phpstan analyse

# Targeted PHPUnit run
docker compose exec app vendor/bin/phpunit --testsuite=Unit
docker compose exec app vendor/bin/phpunit tests/Unit/UtilsTest.php

# Full backend test suite (CI wrapper, requires Meilisearch)
docker compose exec app composer test
```

If API routes or OpenAPI attributes in `app/` changed, also verify OpenAPI generation:

```bash
docker compose exec app composer openapi
```
