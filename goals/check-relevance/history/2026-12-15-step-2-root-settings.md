---
type: History
title: "check-relevance step 2: root settings by task kind and unmapped root files"
description: "All 45 tracked root files are accounted for (34 in rootSettings, 6 in alwaysRun, 1 bun.lock, 4 Markdown documents), workspace turbo.json runs everything, CiPlan narrows tasks/extras on settings-only PRs, ci relevance reports unmappedRootFiles, and check replay reports 0 unresolved skipped reds."
---

# Step 2 verification: root settings by task kind and unmapped root files

Built on 2026-12-15 on `check-relevance/step-2-root-settings` to close [step 2](../PLAN.md):

## Root file inventory (45 tracked root blobs)

`unmappedRootFiles` over `git ls-tree HEAD` reports `[]`:

- **`alwaysRun` (6):** `.bun-version`, `.tool-versions`, `bunfig.toml`, `package.json`, `tsconfig.base.json`, `turbo.json`
- **Lockfile (1):** `bun.lock`
- **`isDocument` Markdown (4):** `AGENTS.md`, `CLAUDE.md`, `DECISIONS.md`, `README.md`
- **`rootSettings` (34):**
  - Lint & laws (`["Lint", "Laws"]`): `.oxlintrc.json`, `.oxlintrc.web.jsonc`, `.oxlintrc.atoms.jsonc`, `.oxlintrc.shadcn.jsonc` (all 4 listed explicitly in root `turbo.json` `"lint"` inputs)
  - CLI test-only / root law oxlint configs (`["Laws"]` + `@beep/repo-cli` `test` / `test:second` inputs via `TaskRead.One`): `.oxlintrc.assertions.jsonc`, `.oxlintrc.deprecated-apis.jsonc`, `.oxlintrc.effect-fixes.jsonc`, `.oxlintrc.fast-refresh.jsonc`, `.oxlintrc.misused-spread.jsonc`, `.oxlintrc.promises.jsonc`, `.oxlintrc.sort-imports.jsonc`, `.oxlintrc.type-imports.jsonc`, `.oxlintrc.typed-lint.jsonc`
  - Root law-only config (`["Laws"]`): `.oxlintrc.cycles.jsonc`, `.syncpackrc.json`, `beep.json`, `agent-record.units.json`, `defaults-baseline.json`, `lefthook.yml`, `.gitattributes`, `.env.example`, `.coderabbit.yaml`, `LICENSE`
  - MCP configs (`["Laws"]` + `@beep/repo-cli` `test` / `test:second` inputs): `.mcp.json`, `opencode.jsonc`
  - Format / codegen / CLI (`["Format", "Types", "Test", "Build", "Laws"]` + `@beep/repo-cli` `test` / `test:second`): `.oxfmtrc.json`
  - Scratchpad format (`["Format", "Laws", "Fallow"]` + `@beep/repo-cli` `test` / `test:second`): `oxfmt.scratchpad.config.ts`
  - Shared Vitest (`["Test", "Proof", "Laws", "Fallow"]` + `TaskRead.Every`/`One` per package): `vitest.shared.ts`
  - TypeScript project list / Fallow (`["Laws", "Fallow"]`): `tsconfig.json`, `tsconfig.config.json`, `traits.ts`
  - Fallow config (`["Fallow", "Laws"]`): `.fallowrc.jsonc`
  - Preview entrypoint (`["Preview", "Laws", "Fallow"]`): `alchemy.run.ts`
  - Ignore rules (`["Types", "Test", "Build", "Laws", "Fallow"]`): `.gitignore`

Any workspace `<pkg.dir>/turbo.json` runs every job (`ChangeKind.Rules`) so a PR cannot narrow its own declared task inputs, while `docs/turbo.json` stays `Unknown` (`alwaysRunMatch("docs/turbo.json") === None`).

## Dry-run plan verification (`planFor` & `matrixFor`)

- **`.oxlintrc.json`** (`SettingsOnly { kinds: ["Lint", "Laws"], touches: [] }`): allocates `rest-longest[lint]`, `rest-others[lint]`, `rest-docs[lint]`, `rest-app[lint]`, `laws-ledgers`, `laws-scratch`, `laws-heavy`, `laws-root`, `web[lint]`; leaves out `cli-tests-second`, `laws-documentation`, `slow-*`, `two-reviewers`, `prove`, `verify`, `fold`, `mutants`, `reason`, `preview`, `fallow-audit`, `similar-code-review`; `parts` matrix sets `extras: []` on `rest-docs` / `rest-app` and `webTasks: "lint"`.
- **`.mcp.json`** (`SettingsOnly { kinds: ["Laws"], touches: ["@beep/repo-cli#test", "@beep/repo-cli#test:second"] }`): allocates `rest-longest[test]`, `cli-tests-second`, `laws-ledgers`, `laws-scratch`, `laws-heavy`, `laws-root`; leaves out `slow-grid` and all other package/model/deploy partitions.
- **`vitest.shared.ts`** (`SettingsOnly { kinds: ["Test", "Proof", "Laws", "Fallow"], touches: [...] }`): allocates package `[test]`, `cli-tests-second`, root laws, `web[test]`, `slow-*`, `prove`, `verify`, `fold`, `mutants`, `fallow-*`; leaves out `laws-documentation`, `two-reviewers`, `reason`, `preview`.
- **`.oxlintrc.json` + `README.md`**: preserves `SettingsOnly` (pure Markdown combined with settings stays narrowed).
- **`.oxlintrc.json` + `docs/verify.md`**: `ChangeTaskScope.All` (`docs/verify.md` is a declared `TaskRead.One` input of `@inventory/catalog-domain`).

## Mandatory replay before enforcement

### `#1438` (single PR): `bun run beep check replay --pull 1438`

```text
check:replay: 1 merged pull requests (#1438), 2 commits, 1 with checks; classified with the workspaces of each commit and its base as one graph, and today's turbo inputs.
  rest: 1 runs, 0 red; 0 would be skipped, 0 of them red
  web: 1 runs, 0 red; 0 would be skipped, 0 of them red
  slow: 1 runs, 0 red; 1 would be skipped, 0 of them red
  prove: 1 runs, 0 red; 1 would be skipped, 0 of them red
  verify: 1 runs, 0 red; 1 would be skipped, 0 of them red
  fold: 1 runs, 0 red; 1 would be skipped, 0 of them red
  reason: 1 runs, 0 red; 1 would be skipped, 0 of them red
  two-reviewers: 1 runs, 0 red; 1 would be skipped, 0 of them red
  preview: 0 runs, 0 red; 0 would be skipped, 0 of them red
  fallow: 1 runs, 0 red; 1 would be skipped, 0 of them red
check:replay: no job the profile would skip was red.
```

### 200-PR replay: `bun run beep check replay --last 200`

Window: `#1628` to `#1814` (200 merged pull requests, 1,021 commits, 778 with checks), 0 unresolved skipped reds:

```text
check:replay: 200 merged pull requests (#1628 to #1814), 1021 commits, 778 with checks; classified with the workspaces of each commit and its base as one graph, and today's turbo inputs.
  rest: 588 runs, 101 red; 0 would be skipped, 0 of them red
  web: 489 runs, 15 red; 50 would be skipped, 0 of them red
  slow: 565 runs, 16 red; 0 would be skipped, 0 of them red
  prove: 478 runs, 8 red; 77 would be skipped, 0 of them red
  verify: 456 runs, 4 red; 77 would be skipped, 0 of them red
  fold: 492 runs, 0 red; 70 would be skipped, 0 of them red
  reason: 466 runs, 0 red; 82 would be skipped, 0 of them red
  two-reviewers: 487 runs, 8 red; 46 would be skipped, 0 of them red; 1 flake cleared by a later pass (#1607@f88c133f)
  preview: 552 runs, 2 red; 55 would be skipped, 0 of them red; 1 flake cleared by a later pass (#1661@bb0621c0)
  fallow: 608 runs, 78 red; 0 would be skipped, 0 of them red
check:replay: no job the profile would skip was red.
```
