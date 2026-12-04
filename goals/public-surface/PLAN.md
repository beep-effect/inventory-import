---
type: Plan
title: "Public surface and internals, plan"
description: "The steps of the audit of every package against Effect's internal/ pattern: the rules and the law that reads them, the census, Benjamin's answers, one fix lane for each family of packages, the upstream note for the vendored packages, and the law held at zero."
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. The packet was written on 2026-12-03 from a scout at `e4bdf664`
([history](history/2026-12-03-scout.md)). No step is built yet. ui-grammar's step 11 merged after the scout (#711):
`access-web`'s internal files but `identity.ts`, and the scout's findings there, are out of date.

| # | Step | Built on | Needs first | Status |
| --- | --- | --- | --- | --- |
| 1 | The rules list: each of Effect's rules (the scout's EI-1 to EI-13) beside our decisions, marked adopt, adapt (with the decision) or decline (with the evidence); every contradiction the scout found between our sources, with the source that governs. A draft of `docs/standards/internals.md`, with no rule in it yet treated as answered | the scout's history; `explorations/ideal-architecture/decisions/`; `explorations/module-taxonomy/DECISIONS.md`; `docs/standards/imports.md`, `new-packages.md` | nothing | done |
| 2 | The reader: `laws internals`, schema first, then its service, then the code. It reads every workspace's `exports`, its `src/` and `test/` trees and its imports, and reports each break by rule, package, file and line. Report only: nothing is refused yet. One test case for each rule. Built on the laws' shared file listing and import reader; a rule goes into an existing law where that law already reads the same files | `packages/tooling/tool/cli/src/commands/Laws/` (`Boundaries`, `PatternKeys`, `BlockFiles`, `internal/importPathsCode.ts`, `internal/ledger.ts`) | step 1 | done |
| 3 | The census: a research report in `explorations/ideal-architecture/research/`, from the law's output at a named commit. Every file of every package classified as public, internal, test, vendored or generated; every break; the type-level leaks (the 44 type-only imports from `internal/` read one by one, and fallow's `private-type-leaks` run over internal types); cycles re-checked with `node_modules` present. A second reader re-runs it | step 2's law; `fallow` | step 2 | done |
| 4 | **Benjamin's**: the open questions of the SPEC, each asked with the census's count and one example, at most four in a round, most consequential first; each answer recorded as its own file in `explorations/ideal-architecture/decisions/` | the census | step 3 | done |
| 5 | The standard finished: `docs/standards/internals.md` says every rule as answered, each with its check, and is listed in `docs/index.md`; new decision files mark the frozen entries that changed (the 2026-11-18 "exact exports" against the pattern keys, "an app's src exports nothing" against `apps/model`); the briefs that still ask for barrels get a note; `docs/laws.md` gets a bullet for `laws exports` and one for `laws internals` | step 4's answers | step 4 | done |
| 6 | The hosts: `access-host`'s two and `catalog-host`'s four keys into `internal/`. A key a test alone uses goes, and the test imports by relative path; a module another package reads moves to a public file of its kind (`AuthOptions`, `TestAccounts`, read by `apps/model` and the app's CLI) | `packages/access/host`, `packages/catalog/host` and their importers | step 4 | done |
| 7 | The domains and contracts: the deny check on their pattern keys (step 4's answer); `access-domain`'s `Access.memory.ts` re-exporting `internal/memory.ts`; `catalog-domain`'s `Review/internal/` beside `Review/`; the internal files that import their own package's public entry. Each model's lock unchanged | the six packages of `packages/{access,catalog,usage}/{domain,contract}` | step 4 | done |
| 8 | The drivers, the kernel, infra and ontology: `@beep/better-auth`'s `BrowserClient` in a public signature, `@beep/openrouter`'s re-export from `internal/plan.ts`, the names inside `internal/` | `packages/drivers/*`, `packages/kernel`, `packages/infra`, `packages/ontology` | step 4 | done |
| 9 | The apps and `patches`: an `exports` field for `apps/inventory` and `packages/patches`; `apps/model`'s keys as step 4 answers; `HostedModel.schema.ts` re-exporting `internal/ApiSegment.schema.ts` | `apps/inventory`, `apps/model`, `packages/patches` | step 4 | done |
| 10 | The foundation packages that are ours, and the CLI: `@beep/csv`, `@beep/xlsx`, `@beep/vocabulary`, `@beep/observability`, `@beep/browser` (no law reads its pattern keys today), `@inventory/form`, the kit's own files (its 290 self-imports as step 4 answers) and the CLI's `commands/Laws/internal/` | `packages/foundation/*` but the vendored ones, `packages/tooling/tool/cli` | step 4 | done |
| 11 | The upstream note: every break in `@beep/identity`, `@beep/schema`, `@beep/utils`, `@beep/types` and the kit's vendored files (the four `./index` keys, the `export *` folder barrels, `Struct.ts`'s re-export from `internal/`, `SchemaUtils/internal/staticDescriptors` imported from upstream), what beep-effect would change, listed in `docs/index.md`. Sending it is **Benjamin's** | `docs/upstream-prover-schema-guards.md`, the form of an earlier note; each package's `vendor.json` | step 3 | done |
| 12 | The UI packages: read ui-grammar's steps 12 and 13 when they close (step 11, `access-web`, merged in #711); each UI package's `internal/` holds `identity.ts` or nothing; the wildcards' reach as step 4 answers | [ui-grammar](../ui-grammar/PLAN.md) steps 11 to 13 | ui-grammar's steps 12 and 13 | done [verification](history/2026-12-03-public-surface-verification.md) |
| 13 | The law refuses: its ledgers empty and deleted, `bun run check` runs it, and a test adds one break of each rule and expects each refusal | step 2's law | steps 6 to 10 and 12 | done [verification](history/2026-12-03-public-surface-verification.md) |
| 14 | Close: the law and the census re-run by a reader who did not write them; the messy sample through Confirm on a fresh database, seen on screen; the closing note | everything above | step 13 | done [closing note](history/2026-12-03-public-surface-close.md) |

Step 11 needs only the census and can run beside steps 4 to 10.
Steps 6 to 10 are one pull request each and touch no file in common. Step 12 waits on another goal and blocks only
step 13.

## What the scout left unchecked

- **fallow with `node_modules` present.** The critic ran fallow in a worktree without them and saw 0 cycles and 658
  `private-type-leaks` warnings. Cross-package cycles may be under-counted there. Step 3 runs it in a full checkout.
- **How many of the 44 type-only imports from `internal/` reach an exported signature.** Only one is confirmed
  (`makeBetterAuthClient`).
- **Dynamic `import()` specifiers built from strings.**
- **The census rows that two lanes both wrote and disagree on** (`packages/infra`, `packages/ontology`). Step 3
  counts again from the law and does not reuse the scout's rows.
- **Effect's rule that each public export re-declares its type** (EI-5's annotation half). Nobody measured it across
  the 611 named imports from `internal/` in public files. Step 1 decides whether it is a rule here at all.
