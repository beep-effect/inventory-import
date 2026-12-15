---
type: History
title: Live editor verification of catalog-domain Oxlint boundary overrides
description: Live un-restarted VS Code rename verification, loop-free trace evidence, separate setup and lint timings, and withheld-refresh boundaries control for goals/catalog-boundary-diagnostics.
---

# Live editor verification of catalog-domain Oxlint boundary overrides

Verification run recorded for [the goal specification](../SPEC.md) and [the plan](../PLAN.md) on branch `catalog-boundary-diagnostics`.

## Versions measured

- **Editor**: VS Code `1.150.0` (`c1c08d4bc39acf595a956a93846b9cd257d466af`, `x64`, Linux via `xvfb-run`)
- **Extension**: `oxc.oxc-vscode` `v1.64.2`
- **Wrapper**: `node_modules/.bin/beep-oxlint` (`packages/tooling/tool/cli/src/oxlint.main.ts`)
- **Language server / CLI**: `oxlint` `1.95.0` (verified in extension host log and LSP `serverInfo`: `{"name":"oxlint","version":"1.95.0"}`)
- **Runtime**: `bun` `1.4.4`

The isolated VS Code profile resolved `.vscode/settings.json` (`"oxc.path.oxlint": "./node_modules/.bin/beep-oxlint"`) directly to the worktree's `beep-oxlint --lsp` entrypoint.

## Live single-session matrix

Executed inside one un-restarted VS Code window with temporary open probe buffers in `packages/catalog/domain/src/__boundaryProbe.ts` and `packages/catalog/domain/test/__boundaryProbe.test.ts`, both containing exact and subpath imports of `@inventory/usage-domain`, an allowed neighbor (`@inventory/catalog-contract`), a prefix lookalike (`@inventory/usage-domain-extra`), and exact and subpath imports of `@inventory/metering-domain`:

| Phase | Source buffer diagnostics (`src`) | Test buffer diagnostics (`test`) | Observed details |
| --- | --- | --- | --- |
| 1. Initial baseline (`@inventory/usage-domain` denied) | 2 `eslint(no-restricted-imports)` (`oxc`) | 2 `eslint(no-restricted-imports)` (`oxc`) | Exact import `@inventory/usage-domain` (line 0) and subpath `@inventory/usage-domain/sub` (line 1) flagged once each; `@inventory/catalog-contract`, `@inventory/usage-domain-extra`, and `@inventory/metering-domain*` reported 0 diagnostics. |
| 2. Rename `usage-domain` to `metering-domain` in `packages/usage/domain/package.json` without restart | 2 `eslint(no-restricted-imports)` (`oxc`) | 2 `eslint(no-restricted-imports)` (`oxc`) | Diagnostics flipped to `@inventory/metering-domain` (line 4) and `@inventory/metering-domain/sub` (line 5) in both open buffers within `497 ms` end to end; `@inventory/usage-domain*` diagnostics cleared. |
| 3. Quiet window after rename (`2200 ms`) | Unchanged (no spurious churn) | Unchanged (no spurious churn) | `packages/catalog/domain/.oxlintrc.json` regenerated once (`24 ms`, `deniedCount: 31`), `LspConfigChangeSent` fired once (`atMs: 1797332306430`), VS Code's `.oxlintrc.json` echo (`atMs: 1797332306808`) hit `RefreshIgnored`, and zero writes or LSP notifications followed over the remaining quiet window. |
| 4. Replace denied imports with permitted imports (`@inventory/kernel`, `@inventory/catalog-contract`) | 0 | 0 | All `eslint(no-restricted-imports)` diagnostics cleared in both open buffers after saving. |
| 5. Editor `undo` on both buffers | 2 `eslint(no-restricted-imports)` (`oxc`) | 2 `eslint(no-restricted-imports)` (`oxc`) | Restored `@inventory/metering-domain` and `@inventory/metering-domain/sub` diagnostics identically in both `src` and `test`. |
| 6. Reverse rename (`metering-domain` back to `usage-domain`) | 2 `eslint(no-restricted-imports)` (`oxc`) | 2 `eslint(no-restricted-imports)` (`oxc`) | Controller regenerated override once (`17 ms`), sent one `LspConfigChangeSent` (`atMs: 1797332309234`), and restored `@inventory/usage-domain` and `@inventory/usage-domain/sub` diagnostics without restarting VS Code. |

Verbatim diagnostic text reported by `oxc.oxc-vscode` in VS Code:

- Exact import: `'@inventory/usage-domain' import is restricted from being used.` (and `'@inventory/metering-domain' import is restricted from being used.` during rename)
- Subpath pattern: `'@inventory/usage-domain/sub' import is restricted from being used by a pattern.\nhelp: Denied by workspace boundary law (packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts).`

Temporary probe files and isolated VS Code profile directories were removed after recording, and `packages/usage/domain/package.json` and `packages/catalog/domain/.oxlintrc.json` returned to their clean repository state.

## Separate setup/refresh and package lint timings (5 runs each)

| Operation | 5 runs (ms) | Median | Min | Max |
| --- | --- | --- | --- | --- |
| Cold create (`rm packages/catalog/domain/.oxlintrc.json && bun run beep lint boundaries sync`) | `180.78`, `176.08`, `169.49`, `177.83`, `185.16` | `177.83 ms` | `169.49 ms` | `185.16 ms` |
| Idempotent no-op (`bun run beep lint boundaries sync`) | `196.70`, `186.97`, `178.39`, `217.87`, `198.33` | `196.70 ms` | `178.39 ms` | `217.87 ms` |
| Package lint (`bun run --cwd packages/catalog/domain lint`) | `47.86`, `45.65`, `51.97`, `52.16`, `51.12` | `51.12 ms` | `45.65 ms` | `52.16 ms` |

In-process LSP controller refresh elapsed times recorded during the live VS Code trace were `24 ms` (rename forward) and `17 ms` (rename back); the CLI wall-clock timings above include Bun CLI process startup.

## Withheld-refresh CI authority control

With `packages/catalog/domain/.oxlintrc.json` removed and a temporary probe file in `packages/catalog/domain/src/` importing `@inventory/usage-domain`:

1. **Missing declaration** (`@inventory/usage-domain` absent from `packages/catalog/domain/package.json` dependencies): `bun run beep laws boundaries` exited `1` with:

   ```text
   check-boundaries FAIL
     packages/catalog/domain/src/__withheldControl.ts imports @inventory/usage-domain, which @inventory/catalog-domain does not declare
   ```

2. **Denied dependency declared** (`"@inventory/usage-domain": "workspace:*"` added to `packages/catalog/domain/package.json` dependencies): `bun run beep laws boundaries` exited `1` with:

   ```text
   check-boundaries FAIL
     @inventory/catalog-domain declares @inventory/usage-domain, which its layer may not use
     packages/catalog/domain/src/__withheldControl.ts imports @inventory/usage-domain, which its layer may not use
   ```

After removing the temporary probe file, restoring `packages/catalog/domain/package.json`, and re-syncing `packages/catalog/domain/.oxlintrc.json`, `bun run beep laws boundaries` exited `0` (`check-boundaries OK  84 workspaces`).

See [BoundaryOverrides.task.ts](../../../packages/tooling/tool/cli/src/commands/Lint/BoundaryOverrides.task.ts) and [Boundaries.check.ts](../../../packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts) for the shared implementation.
