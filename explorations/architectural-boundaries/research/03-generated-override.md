---
type: Research
title: A generated Oxlint override on a real package
description: One package-local override derived from the boundary law's table, run on the catalog domain through package lint, the language server and a manifest edit, with timings for the editor and CI.
---

# A generated Oxlint override on a real package

An override generated from the law's own `allowed` table works on a real package. It flags a forbidden named import at the import line, in package lint and in the language server, and it adds no time that could be measured. It sees nothing the manifests say, nothing reached by a relative path, and nothing an export resolves to. A manifest edit reaches the editor only after the override is generated again; nothing does that by itself today. The law stays the only check that covers every case.

## What was tried

On 2026-12-05, in a worktree of `main` at `f55a081d7`, with the pinned Oxlint 1.95.0 on tbk-worker (12 cores, load average 11 to 20 from other work during the runs):

1. A throwaway generator imported `allowed` from [the boundary law](../../../packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts). It read every workspace manifest and rebuilt each workspace's kind from its `beep` block the way the law's private `kindOf` does. It wrote `packages/catalog/domain/.oxlintrc.json` with one `no-restricted-imports` pattern group: the name and `name/*` of each workspace the catalog domain may not use. Of 47 other workspaces, 29 were forbidden. They include the usage and access contexts' packages, the catalog's own host and web, the drivers, the app and the tooling. Generation took 0.47 to 0.87 s run directly with bun. The repository CLI takes 2.7 s just to start, so a `beep` command would cost about 3 s.
2. Oxlint refuses an unknown key in a config file (`$comment` failed the parse), so a generated file cannot say it was generated except through its message text.
3. The catalog domain had no config of its own before. With the generated file, its lint still reported the same 10 warnings, so the default rules were kept and only the restriction was added. Nothing in the package's real code was flagged.
4. A probe file and a test file in the catalog domain, run through `oxlint --quiet src test` from the package (its own `lint` script) and through `bun run beep laws boundaries`. Then the same probe through `oxlint --lsp`, driven by a small client over the protocol, before and after two manifest edits.
5. Every probe, the override, the edits and the generator were deleted afterwards. The worktree was clean before these documents were written.

## Which cases each check caught

| Line in the probe | Generated override | The law |
| --- | --- | --- |
| `import "@inventory/usage-domain/Usage.api"` (another context's domain) | Error at 1:1 | Flagged: "does not declare"; once declared, "its layer may not use" |
| `import type { UsageModel } from "@inventory/usage-domain/Usage.model"` | Error at 2:1 | Covered by the same finding (one finding per package per file) |
| `export * from "@inventory/catalog-host/Catalog.host"` (its own context's host) | Error at 3:1 | Flagged: "does not declare" |
| `void import("@inventory/usage-domain/Usage.api")` | Error at 4:6 | Covered by the first finding |
| `import "../../../usage/domain/src/Usage.api.ts"` (relative, into another package) | Passed | Flagged, with the remedy (IM-6) |
| `import "@inventory/access-domain/Access.api"` in `test/` | Error at 1:1 | Flagged: "does not declare" |
| Allowed: `@inventory/catalog-contract/values/ImportId.id`, `@inventory/kernel/Ids` | Passed | Passed |
| Manifest declares `@inventory/usage-domain` and `@inventory/access-contract`, the second never imported | Nothing to underline | Flagged both declarations |

With the original `main` manifests, the law also printed a finding that predates this work and has nothing to do with it: `packages/drivers/better-auth/src/BetterAuth.service.ts imports jose, which @beep/better-auth does not declare`. The same line failed `boundaries:check` in `main`'s CI run 47549299556.

The two checks word the same mistake differently. Oxlint says the package "may not depend on this workspace". The law first says the import is not declared. An author who follows that and declares it then gets "its layer may not use". The law's first sentence points toward a remedy the next run refuses. The fix belongs to the law, whatever is decided here.

### A relative path needs resolution

The rule matches the raw specifier, so folder globs were added to the generated group as a second trial: `**/usage/domain/**` and `**/host/**`. They caught the relative import into the usage domain and `../src/../../host/src/Catalog.host.ts`, which does land in the catalog host. They also flagged `../../usage/domain/src/Usage.api.ts`, which from `src/` does not reach the usage package at all. And they flagged `./Review/host/Local.ts`, a folder inside the catalog domain. Matching spelling instead of where the file lands gives false alarms, so a relative path stays the law's case. The earlier [comparison](02-boundary-checks.md) found the same for a handwritten rule. A wildcard export that names a port, and a dependency declared for tests only, also need the manifest's `exports` and dependency sections. The law reads both; a pattern does not.

## What reaches the editor, and when

The language server registered file watchers for `**/.oxlintrc.json`, `**/.oxlintrc.jsonc`, `**/oxlint.config.ts`, `**/oxlint.config.mts` and the shared root profiles. A package-local generated file is therefore one the server reloads when the editor reports a change to it.

| Step | Diagnostics on the probe | Time |
| --- | --- | --- |
| Open the probe | Lines 1, 2, 3, 4 | 8 ms |
| Add a new domain (`packages/finance/domain`, context `finance`) and import it on line 10, before generating again | Lines 1 to 4; line 10 not flagged | 6 ms |
| Generate again, with no watcher event sent | No new diagnostics within 5 s | — |
| Send the watcher event for the generated file | Lines 1, 2, 3, 4, 10 | 157 ms |
| Rename the usage domain to `@inventory/metering` and import it on line 11, generate again, send the event | Lines 3, 10, 11 (the old spelling is no longer a workspace) | 175 ms |

So the editor shows a forbidden named import as it is typed, a fifth of a second after a regenerated config arrives. An edited manifest changes nothing until the override is generated again. In this trial a human ran the generator; a goal would have to pick the trigger: the boundary command's write mode, `bun install`, or a watcher in the dev command. Without one, the editor is silently stale after a rename or a new context. That is the same drift that makes a handwritten override wrong, only shorter.

## What it costs in CI and locally

- Package lint of the catalog domain on CI (`main`'s run 47549299556): Oxlint reported "Finished in 70ms on 377 files with 96 rules using 4 threads". Turbo timed the task at 128 ms.
- Locally, fifteen runs alternating with and without the override averaged 495 ms and 434 ms for `oxlint --quiet src test`. Earlier runs of five showed the opposite order. The 60 ms gap is within the noise of a loaded machine. A single package pattern group adds nothing that could be measured.
- The law on CI: `@beep/repo-cli#boundaries:check` ran 73.4 s in the root laws job of the same run, and finished about 1.5 min after that job started. Locally it took 50 to 65 s under the load above. It reads every source file of every workspace.
- In CI, a forbidden named import would be reported twice, once by the package's lint task and once by the laws job, in different words. In the editor it would be reported once, since the law does not run there.

## A package that already has a config

Twelve workspaces have their own Oxlint config. Eight of them extend `.oxlintrc.atoms.jsonc`: `packages/review`, `access/web`, `catalog/web`, `client`, `foundation/ui-system/form`, `foundation/ui-system/ui`, `foundation/browser/browser` and `apps/inventory`. That profile already sets `no-restricted-imports`, and `review` and `form` set it in their own files too. A second trial in the catalog web, after the answer recorded in the [decision](../decisions/2026-12-05-editor-feedback-for-boundaries.md), checked whether one generated file can be added to those packages:

- A generated `.oxlintrc.boundaries.json` that holds only top-level `rules`, added last to the package's `extends`, flagged the forbidden `@inventory/usage-domain` import in `oxlint --quiet src`.
- The same run stopped flagging `./hooks/use-debounced-callback`, which the atoms profile forbids alone. A later `extends` replaces the rule's options; it does not add to them.

So a generated group cannot sit beside the rule a package already inherits. The write command has to read the patterns from the profiles and the package's own config, then write their union with the boundary group. Otherwise each generated file silently switches off a law of goals/atoms. Both trial files were deleted.

## The answers this packet owes

**Which check owns each boundary.** The law owns every boundary in CI: context ownership, cross-package relative paths, declarations (including one with no import), test-only dependencies, wildcard exports and their file kinds, and the special rows for tables, Drizzle and the infra stack. A generated Oxlint override can only mirror the context table for named imports, a subset of the first case, and only as early feedback. It never decides anything the law does not.

**The examples that prove it.** The table above, run on the real catalog domain: six forbidden lines, two allowed lines and a manifest-only case. The [fixture comparison](02-boundary-checks.md) adds the rename, the new workspace, the promoted test dependency and the wildcard port.

**How the result reaches the editor and CI.** The law reaches CI only, in the root laws job, after about a minute. A generated override would reach the editor through Oxlint's language server and CI through each package's existing lint task, with no new job and no measurable time. It needs three things this trial did not build:

- one command that writes an override into every package, merging with the restrictions the [catalog web](../../../packages/catalog/web/.oxlintrc.json) and the other packages that have their own config already inherit (see "A package that already has a config");
- a check in the law that refuses a stale override;
- a trigger that regenerates after a manifest edit.

## What stays open

Whether the editor feedback is worth that generator, its staleness check and the duplicate CI message is Benjamin's choice. So is whether a resolver-aware tool should cover relative paths and exports. That question is [an open decision](../decisions/2026-12-05-editor-feedback-for-boundaries.md). The [Fallow decision log](../../fallow/DECISIONS.md) keeps Fallow's boundary rules off, so adopting Fallow zones would also need a decision there.
