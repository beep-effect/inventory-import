---
type: Research
title: A package-local Oxlint override generated from the boundary law
description: Catalog domain package lint and language-server diagnostics before and after a dependency manifest rename.
---

# A package-local Oxlint override generated from the boundary law

On inventory-import `4c58b4078a`, catalog domain's normal lint command and Oxlint 1.95.0's language server both reported one error at the forbidden named import after regeneration. The repo law still caught the import while the generated config was stale. A running language server needed a config-change notification to pick up the regenerated file in this trial.

## Trial

Run from a clean checkout with `bun install --frozen-lockfile`. The scratch generator temporarily exposed the existing `kindOf` helper in [Boundaries.check.ts](../../../packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts). It read [Repo.workspaces](../../../packages/tooling/tool/cli/src/Repo.service.ts), classified the [catalog domain](../../../packages/catalog/domain/package.json) and every other workspace with that helper, and selected the other workspaces for which `allowed(catalogKind)(targetKind)` returned false. It sorted their manifest names and emitted each name plus its `/*` pattern under one error-level `eslint/no-restricted-imports` override for `src/**/*.ts` and `test/**/*.ts`. The temporary `packages/catalog/domain/.oxlintrc.json` extended `../../../.oxlintrc.json` to preserve root lint policy. It contained 31 denied package names.

The control linted catalog's existing sources and tests. The failing probe added `import "@inventory/usage-domain/Usage.api"` on line 1 of `src/BoundaryTrial.ts`. Then the trial changed only the target's [manifest name](../../../packages/usage/domain/package.json) to `@inventory/metering-domain` and changed the probe to use that name. The target stayed in the same context and layer. The generator was run again against those manifests. The helpers, manifests and package files were restored after the experiment.

The package command was `bun run lint` from catalog domain, which runs `oxlint --quiet src test`. The repo command was `bun run beep laws boundaries` from the root. The LSP client started `oxlint --lsp` with the repository as its workspace, then used `didOpen`, full-text `didChange` and explicit `workspace/didChangeWatchedFiles` notifications. It read `textDocument/publishDiagnostics`.

| Step | Package lint, median of five local processes | LSP diagnostic for the probe |
| --- | --- | --- |
| Existing sources, root config | Exit 0, 56.2 ms | No probe |
| Existing sources, generated config | Exit 0, 57.8 ms | No probe |
| Original import, generated config | Exit 1, 59.0 ms | One error at line 1 on open |
| Rename manifest and import, leave config stale | Exit 0, 56.9 ms | Stale error briefly republished after the manifest notification, then an empty list for the edited buffer |
| Rewrite config on disk, same LSP process | Exit 1, 61.4 ms | No new publication from the config write alone in the two-second observation window |
| Send watched-file notification for the package config | Same config as above | One error at line 1 within the two-second observation window, then one on the next text change |
| Restart LSP and reopen the renamed probe | Same config as above | One error at line 1 |

Generation took a median of 205.9 ms before the rename and 207.8 ms after it, five fresh processes per case including reading the manifests and writing the config. Opening the probe on an initialized server delivered a diagnostic in about half a millisecond in both fresh sessions. These are local wall-clock observations. Package lint's roughly two-millisecond control difference is within the spread of those runs. Generation costs about 0.2 seconds per invocation on this machine and would dominate that lint invocation if run each time.

The repository law returned exit 1 with the undeclared workspace import in both name variants, including while lint passed with stale config. Each lint channel reported one finding for the probe after regeneration. Someone consuming both Oxlint and repository-law output would see two messages about that line, one for the named restriction and one for the missing declaration. The LSP test saw one Oxlint diagnostic at a time. No IDE extension, automatic file watcher or hosted CI was exercised.

## Decision questions

1. **Should the repository add this editor feedback?** Recommended: pilot the generated named-import override in catalog domain and keep the existing law as the CI authority. A law-only option avoids generation and editor setup. The pilot would need a verified editor path and a single source for package classification and permissions.
2. **If piloted, when should it refresh?** Recommended: generate at workspace setup and on relevant manifest changes, then notify the LSP about the changed config. Compare with explicit regeneration through a repository command, which costs less to build but leaves a stale window. The pilot should prove that a real editor clears stale diagnostics and shows exactly one fresh diagnostic without restart.
3. **Which cases should the pilot cover?** Recommended: named package edges denied outright by the law's table. A second option is to research resolver-aware editor diagnostics for relative paths, exports and declaration checks. The [previous trial](02-boundary-checks.md) shows those cases need more than a name pattern, and the law already covers them.

The first pilot acceptance case would be the rename above, with an allowed own-contract import beside the denied import and a separate law-only relative import. The law's package exceptions and file-level checks still need their existing tests. These are recommendations for dialog before a brief or goal is agreed.
