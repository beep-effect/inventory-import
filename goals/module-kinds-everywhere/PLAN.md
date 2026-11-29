---
type: Plan
title: "Module kinds, everywhere, plan"
description: "The steps of the goal that takes the module kinds to every package, each with what it is built on, what gates it and its status, the steps that are Benjamin's, and the choices made in each step built."
from: explorations/module-taxonomy
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. Status is one of `todo`, `doing`, `done`, `closed` (tried, did
not hold up, with the reason). The packet was written on 2026-11-28 and step 1 built the same day. Steps 16 to 21
were added on 2026-11-29 with decision 24; they keep the numbers after 15 so no earlier step is renumbered, and step
15 is still the last one built.

| # | Step | Built on | Needs first | Status |
| --- | --- | --- | --- | --- |
| 1 | The uptake goal aligned: its SPEC's constraint, the domain agent's instructions, the domain brief's "Homes" note, the renamed paths rewritten across the inventory | `goals/alchemy-domain-uptake`, `.claude/agents/domain.md`, `explorations/alchemy-domain/BRIEF.md` | nothing | done |
| 2 | `Allowance` of the usage model in files of its kind; `block-files`' allowance for an inline event or command taken out | `packages/usage/model/src/Allowance/Allowance.aggregate.ts`; module-kinds' steps 8 and 9; `BlockFiles.rules.ts` | nothing | todo |
| 3 | The census: every code file of every package by layer and kind, the `.rules.ts` files read one by one, each unknown ending with its proposal; each kind outside a model with what its files must declare and whether a law can check it (decision 24e); the tests of every package counted, with each that picks a block by name | `scratchpad/experiments/kind-registry/KindRegistry.test.ts`, widened; NET-NEW report in `explorations/module-taxonomy/research/` | nothing | todo |
| 4 | **Benjamin's**: the new kinds the census asks for, one batch for each family; one rule for each group of `.rules.ts` files; each kind the census would merge or rename (decision 24e) | the census | step 3 | todo |
| 5 | The registry's layers for every package, a library's layer among them; `block-files` asks every package | `Kinds.schema.ts` (its `Layer`), `BlockFiles.rules.ts` | step 4 for the kinds; the layers can land first with each package's unknown files listed by path | todo |
| 6 | Kernel and the three drivers renamed | `packages/kernel`, `packages/drivers/*` | step 5 | todo |
| 7 | Client and review renamed | `packages/client`, `packages/review` | step 5 | todo |
| 8 | Infra, ontology and the CLI renamed | `packages/infra`, `packages/ontology`, `packages/tooling/tool/cli` | step 5 | todo |
| 9 | The two apps' files given endings | `apps/inventory/src`, `apps/model/src` | step 5; no uptake branch open on the app | todo |
| 10 | Foundation and `ui`: a file is named for its module or carries a kind; an ending the registry does not know is renamed | `packages/foundation/*`, `packages/ui` | step 5 | todo |
| 11 | The models' `.rules.ts` files renamed by their group's rule, each model's lock unchanged | 17 of catalog's model, 5 of access's, 1 of usage's, 1 of catalog's contract | step 4 | todo |
| 12 | The other `.rules.ts` files renamed by their group's rule | 41 of the CLI, 9 elsewhere | step 4; step 8 for the CLI | todo |
| 13 | `.value.ts` as a kind of a model and a contract, always in a `values/` folder (decision 24a), a module's or the model's own; `.id.ts` held to one id; the models' `turbo.json` inputs read the ending | `Kinds.schema.ts` (its `schema` row says "value schemas" today), `BlockFiles.rules.ts` (`foldered` knows two folders), `packages/*/model/turbo.json` | [research 01](../../explorations/module-taxonomy/research/01-the-values-of-the-models.md) | todo |
| 14 | The models' values and ids in files of their kind: each value a second file reads, one to a file; a single-reader value and a record of fields stay (decision 23) | the 66 values of `packages/catalog/model`, `packages/access/model` and `packages/usage/model` in research 01; `Review/Change.schema.ts` first, until no file of `Import/`, `Row/` or `Group/` imports `Review/` (decision 24d) | step 13; step 11 for a value that sits in a `.rules.ts` file | todo |
| 15 | The registry names no file by its path; `docs/architecture.md`, `docs/laws.md` and `docs/kit.md` say the layout as it is | the docs' "Layout" and "What the type-check enforces" | steps 6 to 14 and 16 to 20 | todo |
| 16 | A kind's folder whatever the count (decision 24a): `block-files`' count replaced by the folder; `Review/`'s four commands, `Row/`'s and `Group/`'s events with their unions and usage's `Allowance` moved, each model's lock unchanged | `BlockFiles.rules.ts` (`foldered`); module-kinds' step 5 | step 2 for `Allowance` | todo |
| 17 | The experiment: a pattern export key per kind on a copy of the catalog's model and contract, read by the type-check, Vite, the Worker's build, Verify, the docs check and the app's two `.mjs` scripts; a NET-NEW report in `explorations/module-taxonomy/research/` | `scratchpad/experiments/kind-registry` (its resolving of an import through `exports`) | nothing | todo |
| 18 | The three models and the three contracts export by a pattern for each kind; every import of them rewritten; a law refuses a key that names one file | 113 keys (58, 21, 15, 7, 9, 3) and their imports; `Kinds.schema.ts` (which kinds a layer opens) | step 17, and **Benjamin's** word if a tool did not resolve the key; steps 11, 14 and 16, so each import is rewritten once | todo |
| 19 | The contracts' values and ids in files of their kind, as step 14 did the models' | the 87 values of the three contracts in research 01 | steps 13 and 18 | todo |
| 20 | `laws block-files` reads a model's tests: a block is read as a namespace there too (decision 24f) | `BlockFiles.rules.ts`; the census' count | step 3 | todo |
| 21 | An upstream note for patch `04` and one for patch `05`, listed in `docs/index.md`. Sending either is **Benjamin's** | `docs/upstream-prover-schema-guards.md`, the third patch's note; `packages/patches/alchemy-domain` | nothing | todo |

Steps 2, 3, 17 and 21 need nothing and can run side by side. Steps 6 to 10 are one pull request each and touch no
file in common.

## Choices made in step 1

- **The uptake goal's SPEC has one new constraint**, "A file's home is the registry's", and its non-goal "A second
  design" now says what the domain brief governs and what it does not.
- **The inventory's paths were rewritten by a script** (not kept): every path it names that no longer exists and
  whose renamed file does, by its full path and, after a review of the pull request found `View.command.ts`
  left in a table, by its bare name. 188 mentions of 16 files: the seven `.store.ts` files that are `.port.ts`, the
  four contract `.command.ts` files that are `.payload.ts`, `ModelAllowance.gateway.ts` (now usage's contract's
  `ModelAllowance.port.ts`), both `Host.ts`, access's `Config.ts` and `Adapters.ts`. The
  line numbers after a path were not touched and are stale wherever module-kinds' steps 8 and 9 moved the lines.
- **Sixty-one paths the inventory names still do not exist.** Most are files an item says it will make. One is an old
  name with nothing to rename to, `AllowanceStore.store.ts` (15 mentions): the allowance left access for the usage
  context, where it is an aggregate with no store. Each is read against the code when its item's move opens.
- **The inventory's "Becomes" still says the old shape** wherever it puts an event or a command in its aggregate's
  file. No script can rewrite that; the constraint and the agent's instructions bind the brief written from the
  item.
- **The domain agent's table of blocks** now gives an event, a rejection and a command the homes of decisions 1 and
  2, and says the registry wins where the page and the registry differ.
- **`docs/building.md`** allows `@category` and `@since` on a model's block files and nowhere else (decision 18).

## Benjamin's

- Step 4, when the census is in.
- Step 18's go-ahead, if step 17 finds a tool that does not resolve a pattern key. Where every tool does, the
  step goes ahead on decision 24b.
- Sending the upstream notes of step 21 to the library's authors.
- Which goal moves first on a package where the uptake goal has a branch open, when a step meets one.

## What research 01 found for steps 13 and 14

- Half of the catalog model's values sit in `.rules.ts` files (31 of 62), so step 14 meets step 11 on the same
  files: a group's rule from step 4 says what the rest of each file becomes.
- The Defaults law names `Reading/Spreadsheet.rules.ts` by path for `Cell`; the exemption moves with the value.
- Other packages reach the models' values through export keys (`./Level`, `./Change`, `./Spreadsheet`), two `.mjs`
  scripts of the app among them, which no type-check reads. Until step 18, a key names the value at its new path;
  step 17 tries the two scripts against a pattern key for that reason.
- No lock, mutant or service key names a value's file.

## What the first count left unchecked

- The table in the SPEC was counted by file name alone. It does not say whether a file with an ending declares what
  the ending says; the census does.
- Whether usage's mutants name lines of `Allowance.aggregate.ts` was not read.
- `packages/patches` and the tests of every package were not counted; the laws do not read tests today. Step 3
  counts the tests and step 20 puts a model's under `block-files`.

## What decision 24 left unchecked

- Whether a pattern key resolves in each tool was not tried; step 17 is that trial, and nothing before it says it
  works.
- A pattern key opens every file of a kind, where a hand-written key opened one. Which files that newly opens, and
  whether any should be closed by moving it under `internal/`, is for step 18 to list before it rewrites a key.
- The count of tests that pick a block by name was one `grep` for a one-line import, and found none.
