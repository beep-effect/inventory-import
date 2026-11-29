---
type: Plan
title: "Module kinds, everywhere, plan"
description: "The steps of the goal that takes the module kinds to every package, each with what it is built on, what gates it and its status, the steps that are Benjamin's, and the choices made in each step built."
from: explorations/module-taxonomy
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. Status is one of `todo`, `doing`, `done`, `closed` (tried, did
not hold up, with the reason). The packet was written on 2026-11-28 and step 1 built the same day. Steps 16 to 21
were added on 2026-11-29 with decision 25; they keep the numbers after 15 so no earlier step is renumbered, and step
15 is still the last one built. Step 22 was added the same day with decision 34, and step 23 with decision 35; step
23 was built on 2026-11-29, after the other steps.

| # | Step | Built on | Needs first | Status |
| --- | --- | --- | --- | --- |
| 1 | The uptake goal aligned: its SPEC's constraint, the domain agent's instructions, the domain brief's "Homes" note, the renamed paths rewritten across the inventory | `goals/alchemy-domain-uptake`, `.claude/agents/domain.md`, `explorations/alchemy-domain/BRIEF.md` | nothing | done |
| 2 | `Allowance` of the usage model in files of its kind; `block-files`' allowance for an inline event or command taken out | `packages/usage/model/src/Allowance/Allowance.aggregate.ts`; module-kinds' steps 8 and 9; `BlockFiles.rules.ts` | nothing | done |
| 3 | The census: every code file of every package by layer and kind, the `.rules.ts` files read one by one, each unknown ending with its proposal; each kind outside a model with what its files must declare and whether a law can check it (decision 25e); the tests of every package counted, with each that picks a block by name | `scratchpad/experiments/kind-registry/KindRegistry.test.ts`, widened; NET-NEW report in `explorations/module-taxonomy/research/` | nothing | done |
| 4 | **Benjamin's**: the new kinds the census asks for, one batch for each family; one rule for each group of `.rules.ts` files; each kind the census would merge or rename (decision 25e) | the census | step 3 | done |
| 5 | The registry's layers for every package, a library's layer among them; `block-files` asks every package | `Kinds.schema.ts` (its `Layer`), `BlockFiles.rules.ts` | step 4 for the kinds; the layers can land first with each package's unknown files listed by path | done |
| 6 | Kernel and the three drivers renamed | `packages/kernel`, `packages/drivers/*` | step 5 | done |
| 7 | Client and review renamed | `packages/client`, `packages/review` | step 5 | done |
| 8 | Infra, ontology and the CLI renamed | `packages/infra`, `packages/ontology`, `packages/tooling/tool/cli` | step 5 | done |
| 9 | The two apps' files given endings | `apps/inventory/src`, `apps/model/src` | step 5; no uptake branch open on the app | done |
| 10 | Foundation and `ui`: a file is named for its module or carries a kind; an ending the registry does not know is renamed | `packages/foundation/*`, `packages/foundation/ui-system/ui` | step 5 | done |
| 11 | The models' `.rules.ts` files renamed by their group's rule, each model's lock unchanged | 17 of catalog's model, 5 of access's, 1 of usage's, 1 of catalog's contract | step 4 | done |
| 12 | The other `.rules.ts` files renamed by their group's rule | 41 of the CLI, 9 elsewhere | step 4; step 8 for the CLI | done |
| 13 | `.value.ts` as a kind of a model and a contract, always in a `values/` folder (decision 25a), a module's or the model's own; `.id.ts` held to one id; the models' `turbo.json` inputs read the ending | `Kinds.schema.ts` (its `schema` row says "value schemas" today), `BlockFiles.check.ts` (`foldered` knows two folders), `packages/*/model/turbo.json` | [research 01](../../explorations/module-taxonomy/research/01-the-values-of-the-models.md) | done |
| 14 | The models' values and ids in files of their kind: each value a second file reads, one to a file; a single-reader value and a record of fields stay (decision 23) | the 66 values of `packages/catalog/model`, `packages/access/model` and `packages/usage/model` in research 01; `Review/Change.schema.ts` first, until no file of `Import/`, `Row/` or `Group/` imports `Review/` (decision 25d) | step 13; step 11 for a value that sits in a `.rules.ts` file | done |
| 15 | The registry names no file by its path; `docs/architecture.md`, `docs/laws.md` and `docs/kit.md` say the layout as it is | the docs' "Layout" and "What the type-check enforces" | steps 6 to 14, 16 to 20 and 22 | done |
| 16 | A kind's folder whatever the count (decision 25a): `block-files`' count replaced by the folder; `Review/`'s four commands, `Row/`'s and `Group/`'s events with their unions and usage's `Allowance` moved, each model's lock unchanged | `BlockFiles.check.ts` (`foldered`); module-kinds' step 5 | step 2 for `Allowance` | done |
| 17 | The experiment: a pattern export key per kind on a copy of the catalog's model and contract, read by the type-check, Vite, the Worker's build, Verify, the docs check and the app's two `.mjs` scripts; a NET-NEW report in `explorations/module-taxonomy/research/` | `scratchpad/experiments/kind-registry` (its resolving of an import through `exports`) | nothing | done |
| 18 | The three models and the three contracts export by a pattern for each kind; every import of them rewritten; a law refuses a key that names one file; `laws boundaries` reads a pattern key, with a test | 113 keys (58, 21, 15, 7, 9, 3) and their imports; `Kinds.schema.ts` (which kinds a layer opens) | step 17, and **Benjamin's** word if a tool did not resolve the key; steps 11, 14 and 16, so each import is rewritten once | done |
| 19 | The contracts' values and ids in files of their kind, as step 14 did the models' | the 87 values of the three contracts in research 01 | steps 13 and 18 | done |
| 20 | `laws block-files` reads a model's tests: a block is read as a namespace there too (decision 25f) | `BlockFiles.check.ts`; the census' count | step 3 | done |
| 21 | An upstream note for patch `04` and one for patch `05`, listed in `docs/index.md`. Sending either is **Benjamin's** | `docs/upstream-prover-schema-guards.md`, the third patch's note; `packages/patches/alchemy-domain` | nothing | done |
| 22 | The web layer's `machine`, `controller` and `keys` files renamed and the three rows taken out (decision 34); the client's `SayError.controller.ts` goes with step 7 | 3 `.machine.ts`, 2 `.controller.ts` and 1 `.keys.ts` of `packages/catalog/web`, 1 `.keys.ts` of `packages/access/web`, with their tests | step 5 | done |
| 23 | The 48 values of [research 04](../../explorations/module-taxonomy/research/04-the-values-read-a-second-time.md) in files of their kind by decision 23 (decision 35a): the 31 parts of the contracts' reads and payloads and the 17 schemas the models' ports take or answer with, each a `.value.ts` in `values/`, written as the shape laws ask, every importer rewritten, each model's lock unchanged | research 04's tables A and B; the `opaque-structs` and `schema-types` laws (their ledgers deleted on main, 0e97d880); `packages/ontology/enrolment.json` for `Person` | pull request 107 (`feat/item-aggregate`) and [shape-rules](../shape-rules/PLAN.md)' step 4 merged | done |

**After the goal is done** (decision 36 of the module taxonomy): a session ends the scratchpad's four open
experiments, `kind-registry` by `scratch:graduate` to `Kinds.schema.ts` and `catalog-model`, `pattern-keys` and
`agent-context` by `scratch:drop`, each `--learned` line naming where its finding lives and the commit whose history
holds the files. The scratchpad itself stays; dated records that link to the folders stay as written.

Steps 3, 17 and 21 need nothing and can run side by side. Steps 6 to 10 are one pull request each and touch no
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

## Choices made in step 2

- **`Allowance` is six files where one was**: `Allowance.aggregate.ts` (the listing), `Allowance.state.ts`,
  `Allowance.transition.ts`, `Allowance.rejection.ts`, `CallTaken.event.ts` and `TakeCall.command.ts`. No kind passes
  five, so the module stays flat (decision 8a), and one event needs no `.union.ts`.
- **The state file imports itself as `AllowanceState`.** The lock keeps the invariant as
  `AllowanceState.guards.Fresh(s) || ...`, written when the union had that name in the aggregate's file. The brief
  puts an invariant in its state's file, where the union is `State`; so that the text is the locked text, the file
  reads itself under the name every other file reads it by. The catalog's invariants never met this: their locked
  text says `State.guards`. The other way to keep the lock was the invariant in `Allowance.transition.ts`, which is
  not a rule of a step. His to overturn.
- **The state's cases are branded classes**, `Fresh` and `Counting`, as the catalog's are (decision 12). Neither has
  a starting value beyond its tag, so `initial` and `evolve` write every field as before.
- **`AllowanceNotFound` is `Allowance.rejection.ts`**, since the command and the view both return it. `DayUsedUp` and
  `NotPermitted` are in `TakeCall.command.ts`: only that command returns them.
- **`dayMs` is in `Allowance.state.ts`**, beside the `day` it measures. `decide` reads it as `AllowanceState.dayMs`
  and `AllowanceLeft.rules.ts` by name.
- **Three export entries are new**, each for a test of another package that builds these values:
  `./AllowanceRejection`, `./CallTaken` and `./TakeCall`. No key changed (decision 5); five test files of the two
  apps read the new keys.
- **The 29 mutants that named the aggregate's file are carried across by a script** (not kept): 23 to
  `TakeCall.command.ts`, 6 to `CallTaken.event.ts`, each text found exactly once after its anchors. All 39 were run:
  every one `same` (16 held by a rule, 6 by the proof, 17 by a story).
- **The model's `turbo.json` inputs read the six endings** the catalog's read (`command`, `event`, `state`,
  `transition`, `union`, `rejection`), in `prove`, `verify` and both mutant tasks.
- **The allowance that came out is for a command and an event.** An aggregate's and a decision's row of the registry
  now hold a rejection beside their block and nothing else; a rejection there is still kept, since no decision asks
  it out and the law's fixtures have one. The refusal sends each to `<Tag>.command.ts` or `<Tag>.event.ts`.
- **The lock**: `bun run --cwd packages/usage/model verify` passes, under `CI=1` and without it, and
  `git diff --stat origin/main -- packages/usage/model/test/Usage.lock.json` prints nothing.

## Choices made in step 3

- **The census is [research 02](../../explorations/module-taxonomy/research/02-the-census.md)**, counted at
  `760ef4d8` by a script over `git ls-files` with the registry's own pattern for an ending. The experiment's
  `KindRegistry.test.ts` was not widened: it asks the four layers of a context, and the count needed every package
  before any layer exists for it. Neither script is kept.
- **1,118 code files in 31 packages**: 707 under `src`, 320 tests, 91 others. Of the 707, 109 are under `internal/`,
  232 have no ending (164 of them a library's) and 52 have one of 19 endings the registry does not know.
- **The 74 `.rules.ts` files were read by a second model** (Codex, `gpt-6.2-sol`), one by one, and its reading held
  against the files for fourteen of them. They fall in three groups: 26 checks of the CLI, 14 files that are what a
  command of the CLI does, and 34 of functions that ask for no service.
- **A proposal is written beside every unknown ending and every file with no ending outside a library**: eight new
  rows asked for by an ending in use (`component`, `errors`, `service`, `stack`, `browser`, `vocab`, `data`, `hook`),
  two more by the apps' files (`layer`, `main`), and eleven endings renamed to a row the registry has or to a
  module's name. Each new row is step 4's.
- **Found beside the count, and put to step 4 with it**: six `index.ts` barrels nothing imports; 56 vendored files of
  foundation, five with an ending the registry lacks, that cannot be renamed here; the CLI's 15 `.command.ts` files,
  which are CLI commands and no `Domain.Command`; and seven more known endings whose files hold another thing.
- **`scratchpad/` is not counted.**
- **Widened for decision 25**, which reached main after the census was written: each kind outside a model with
  what its files must declare and whether a law can check it (three have nothing of their own: `machine`,
  `controller`, `keys`), and every import of the 379 test files read for a block picked by name (none).

## Choices made in step 5

- **Thirteen layers.** The four of a context, and `kernel`, `driver`, `client`, `review`, `infra`, `ontology`,
  `tool`, `app` and `library`. A package's layer is read by `layerOf`: an app by its folder, then the `beep.layer` its
  manifest says, then its family's. `packages/review` and `packages/foundation/ui-system/ui` share a family, so each says its own
  (`review`, `library`). Foundation's manifests are vendored and could not carry a new key; their family is enough.
- **Twelve new rows, 63 in all**: the ten of decisions 26 to 28 (`service`, `errors`, `stack`, `browser`, `hook`,
  `data`, `component`, `vocab`, `layer`, `main`) and `check` and `task` of decisions 30 and 31, which no file has yet.
  Each is held by the layers whose files asked for it. `.hooks` is in `renamed`, to `.hook`.
- **Who imports a new row is everyone.** `boundaries` asks the kind of a file only when it is a context's, and no
  context's layer holds a new row, so the column is read by nothing for them.
- **A row can say what its ending means in another layer** (`elsewhere`, a new field of `Kind`): `command` in a tool
  is a command of the terminal (decision 27), and `middleware` in the kernel is an `HttpApiMiddleware`. The second is
  the agent's placement: the kernel's two files are middleware, of the other library.
- **Existing rows are widened only to what a package holds today or was placed to hold by research 02**: `schema` and
  `rules` by every layer but a context's host and web; `id` and `port` by the kernel; `atoms` by the client, the
  review kit, an app and a library; `runtime` and `controller` by the client; `test-layer` by a driver; `contract`,
  `handlers`, `route`, `config`, `host`, `screen` and `runtime` by an app.
- **A package outside a context is asked its endings alone.** Its files are not parsed for blocks or for an import
  that picks `Event` by name. A library's files are read for their first line: one that opens
  `// Vendored from beep-effect` is not asked (decision 29), 51 files today.
- **89 files wait, listed by path in the registry** (`waiting`) with the step that clears each: 10 for step 6, 2 for
  step 7, 14 for step 8, the apps' 54 for step 9 and 9 for step 10. A path listed there with no file in a package that
  was read is refused, so a step that renames a file takes its line out. That refusal has no test: the table is gone
  at step 15.
- **Not waiting, and still to be read by their steps**: the 40 `.rules.ts` files of the CLI that become `.check.ts`
  and `.task.ts` (held as `rules` until step 12), `client`'s `Early.runtime.ts` and `SayError.controller.ts`, and
  `catalog/web`'s `Upload.machine.ts`, each held by an ending research 02 says holds another thing.
- **`laws block-files` reads 712 files in 31 packages**, where it read 228 in 10.

## Choices made in step 6

- **Two files renamed.** `packages/kernel/src/Terms.pointer.ts` is `Terms.rules.ts` (five typed helpers bound to the
  kernel's vocabulary, functions that ask for no service; research 02 proposed the stem `TermMarks`, and `Terms`
  stays so the file sits beside `Terms.vocab.ts`). `packages/drivers/better-auth/src/BetterAuth.hooks.ts` is
  `BetterAuth.hook.ts`. Their export keys, `./TermsPointer` and `./Hooks`, name the same things (decision 5).
  `laws ontology-terms` and the Promises ledger name the new paths.
- **Four barrels removed** (decision 33): `src/index.ts` of the kernel and the three drivers, with each `"."` key.
- **The kernel's `Actor.context.ts` and `Agent.context.ts` keep their ending.** Research 02 listed them as a known
  ending that holds another thing: a `Context.Service`, no `Domain.RequestContext`. Read whole, each is what a
  model's `Actor.context.ts` wraps, the actor or the agent a request carries. The `context` row is held by the kernel
  and says so (`elsewhere`). The agent's placement, his to overturn; the other way is `.service.ts`, two renames and
  no importer changed, since both are read by export key.
- **The drivers' `BetterAuth.config.ts` and `OpenRouter.config.ts` keep theirs too.** Each declares the settings its
  driver is made with as schemas, which a host fills from its Effect Config. The `config` row is held by a driver and
  says so. The other way is `<Driver>Settings.schema.ts`.
- **The inventory of the uptake goal** names the two new paths (9 lines), as step 1 did for module-kinds' renames.
  Research reports are left as they were written.
- **Not looked at on screen**: no file of `packages/catalog`, `packages/client` or an app was renamed.

## Choices made in step 7

- **Four files renamed.** Review's `ReviewRegion.types.ts` is `ReviewRegion.schema.ts` (26 schemas and their types)
  and `ReviewWords.words.ts` is `ReviewWords.data.ts`. The client's `Early.runtime.ts` is `Early.browser.ts` (a
  page's early requests; it builds no runtime) and `SayError.controller.ts` is `SayError.rules.ts` (decision 34b).
  The four export keys (`./ReviewTypes`, `./ReviewWords`, `./Early`, `./SayError`) name the same things.
- **The `controller` row is no longer held by the client.** The row itself goes at step 22, with the two files of
  `catalog/web`.
- **`ApiRuntime.runtime.ts` and `Http.runtime.ts` keep their ending**: what every context's runtime is built on,
  as the `runtime` row says for the client.
- **The Promises ledger, `docs/architecture.md`, `docs/ui.md`, the domain agent and the uptake goal's inventory and
  plan** name the new paths. Older goals' packets and research reports are left as written.
- **Seen on screen**, in this branch's worktree on a fresh database (`bun run dev -- --port 5174`): clicked "Use
  items_messy.csv"; Review read Ready 155, Needs a decision 24, Cannot import 21, All 200; clicked "Import 155, skip
  45", then "Import 155 items" in the dialog; Result read "Imported 155, Not imported 45, Already there 0, All 200";
  the Items page read "155 items".

## Choices made in step 8

- **Fourteen files renamed.** Infra: `InfraStage.context.ts` is `InfraStage.service.ts` (one `Context.Service` and
  the two errors its Layer fails with) and `OpReferences.secrets.ts` is `OpReferences.stack.ts` (a stack's `secrets`
  entry). The ontology: `Lift`, `Project`, `Thread`, `Write` and `Turtle` are `.rules.ts`, `Reason` is
  `Reason.service.ts`, `Enrolled` and `Generated` are `.data.ts`. The CLI: `bin.ts` is `bin.main.ts`,
  `Check/CheckRunner.ts` is `CheckRunner.task.ts` (decision 31), `Scratch/Scratch.config.ts` is `ScratchFiles.data.ts`
  and `Scratch/Scratch.templates.ts` is `ScratchTemplates.data.ts`.
- **`bin.main.ts` is named in 42 scripts of the root `package.json`**, the CLI's own `bin`, `bun.lock`, the
  defaults hook, `vendor/alchemy/repin.py`, two rules that read the root scripts, and their tests. A shell alias or
  an editor's run configuration outside the repository that names `src/bin.ts` has to be changed by hand;
  `bun run beep` is unchanged.
- **`Turtle.rules.ts` holds the parser's schemas and one tagged error beside its functions**, which decision 32
  allows. Step 14's rule for a value (a second file reads it) is the models'; the ontology's are left.
- **`ScratchTemplates.data.ts` is not only constants**: it holds the four templates and `filesOf`, which picks one.
  The nearest row; the other way is `.rules.ts`.
- **Export keys are unchanged**, the ontology's and infra's among them.
- **The uptake inventory, `docs/scratchpad.md` and `docs/sync-commands.md`** name the new paths.
- **Not looked at on screen**: no file of `packages/catalog`, `packages/client` or an app was renamed.

## Choices made in steps 11 and 12

- **Step 11 renames nothing.** Decision 32 keeps `.rules.ts` for the 34 files of functions that ask for no service,
  the models' 23 and the catalog contract's one among them, and the registry's `rules` row says so since step 5.
  No model's file moved, so no lock could change. Their values still leave at step 14.
- **Step 12 renames 40 files of the CLI**: 26 to `.check.ts` (the 19 of `commands/Laws/` and `Docs/Okf`,
  `Infra/PlanCheck`, `Patches/PatchesCheck`, `Patches/PatchesInstalled`, `Quality/Ceilings`, `Quality/Strict`,
  `Vendor/VendorCheck`; decision 30) and 14 to `.task.ts` (`ConfigSync`, `Deps`, `DatabaseDump`, `InfraSetup`,
  `Mutants`, `PatchesBuild`, `PatchesCarry`, `PatchesProve`, `PatchesRead`, `Release`, `Scratch`, `VendorSync`,
  `VersionSync`, `CheckSummary`; decision 31). `Sync.rules.ts` stays: functions that ask for no service.
- **The eight `.rules.ts` files outside the models and the CLI stay too** (infra's 3, the ontology's 3, review's
  one outside `internal/`, the vocabulary's `Rules.rules.ts`); step 8 added the ontology's five.
- **The law is `BlockFiles.check.ts` now**, and the rows of this plan not yet built name it so. `docs/laws.md`,
  `docs/sync-commands.md`, `docs/standards/effect-imports.md`, the skills' README, the defaults hook and the uptake
  inventory name the new paths.
- **Two checks can also write** (`EffectImports` behind `imports:fix`, `Defaults`' ledger); they are checks by what
  they export, as research 02 read them.

## Choices made in step 17

[Research 03](../../explorations/module-taxonomy/research/03-a-pattern-export-key-in-six-tools.md) is the report.
All six tools resolve a pattern key, and no package's `exports` was changed.

- **The copy was a second worktree, not a folder of the scratchpad.** An experiment may hold no `package.json`
  (`docs/scratchpad.md`, "No install of its own"), and every tool finds a package through the root's install. So
  `scratchpad/experiments/pattern-keys` holds the plan and a script, `apply.ts`, that writes it onto a copy of the
  repository and refuses the checkout it is in; the tools ran in `.claude/worktrees/pattern-keys-trial`, removed
  afterwards.
- **A kind is open when a file outside the package's `src` reads it**, the package's own tests among them: they read
  the package by its name, and a closed kind would fail them. That opens `ports` and `reference` in the catalog's
  model for one test each. Step 18 may close both by having the test import the file by its path.
- **A key with no kind was kept as written**: the contract's `./Described`, a file under `internal/` that nothing
  imports.
- **Each tool was also asked for what it must refuse**: a kind with no key and a file that does not exist. The
  type-check, Vite in each environment, node and bun refuse both.
- **`laws boundaries` does not read a pattern key, and nothing was changed for it.** Its rule that a screen never
  loads a port looks the import up in `exports` by the key as written, finds nothing, and passes: on the copy a file
  of `packages/catalog/web` that loads a port passed the law, and on the unchanged checkout it is refused. It is not
  one of the six tools, so step 18 is not gated by decision 25b's words; it is his to hear all the same, since step
  18 as written would open that door with no check failing.
- **The whole `bun run check` was run on the copy** beyond the six: two tasks of 119 failed, the formatter on 27
  files with a longer import (`bunx oxfmt` repairs them) and one CLI test whose expected sentence names the old
  specifier.
- **Not run**: the dev server, an import seen on screen, the fold, the mutants, the reasoner, a deploy, CI, and
  access's and usage's packages. The report lists each.

## What step 17 found for step 18

- `laws boundaries` must read a pattern key in the same change that writes the first one
  (`Boundaries.check.ts`, where it reads `other.manifest.exports`). Under a pattern the kind is the specifier's own
  ending.
- A pattern opens 17 files of the catalog's model that no key named, and none of the contract; the report lists
  them. None is under `internal/`.
- Seven keys of the catalog's model are read by no file outside its `src` (`./Api`, `./Handlers`, `./Session` and the
  four decisions), so their four kinds get no key.
- The rewrite leaves 27 files for the formatter, 23 mentions in 16 markdown files, and the expected sentence of
  `test/Findings.test.ts` (`ClosedKind`) for a hand.
- A model's `package.json` is an input of `prove` and `verify`: each model's proofs and search run once more.
- `laws exports` refuses any key with a `*`. Only `packages/foundation/ui-system/ui` runs it today.

## Choices made in step 9

- **54 files renamed, 37 of the app and 12 of the model app among them**; the map is the diff's rename list. Each
  placement is the agent's reading of what the file holds, and Benjamin's to overturn:
  - `.layer.ts` for a file whose export is a Layer (`App`, `Model`, `Observability`, `SameOrigin`, `Telemetry`,
    `Database`, `Session`, `SignIn`, and the browser's `DevTools`, `Otlp`, `Telemetry`, `TraceContext`).
  - `.service.ts` for a file that declares a `Context.Service` with its Layer (`AddressLimit`, `Models`,
    `RequestTelemetry`); `.host.ts` for the model app's `Models` and `Usage`, which build a model's host.
  - `.route.ts` for both forwarding routes, now `Model.route.ts` in each app; `.handlers.ts` for `App.handlers.ts`.
  - `.contract.ts` for `api/v1/Api`; `.config.ts` for both `Settings`; `.rules.ts` for functions that ask for no
    service (`Document`, `Security`, `Bindings`, `Form`, `OfThisPage`); `.data.ts` for constants (`Version`,
    `Address`, `BackfillWait`, `Retention`).
  - `.runtime.ts` for the browser's `Api`, `Models` and `Browser`; `.atoms.ts` for `Actor` and `Root`;
    `.browser.ts` for `Preload` (the row is held by the client and an app now); `.component.tsx` for the frame's
    components and `.screen.tsx` for the four pages.
- **The three entries keep `.main.ts`** and the two a config file names keep a lower-case stem: `worker.main.ts`
  (`wrangler.jsonc`, the stack's `main`), `web.main.tsx` (`index.html`, `vite.config.ts`), `ModelWorker.main.ts`
  (the model app's `./Worker` export, whose key is unchanged).
- **Five service keys follow their files**, as the deterministic-keys check asks: `AddressLimit`, `Models`,
  `RequestTelemetry`, `ApiClient`, `BrowserSettings`. They are in-process keys; nothing stored or sent carries one.
- **A file's stem takes a capital where it had none** (`api.ts` to `Api.runtime.ts`, `security.ts` to
  `Security.rules.ts`), so the `@/lib/...` imports changed with them. No test file is renamed: the law asks
  nothing of a test.
- **The library's own `Api.ts` and `Model.ts` keep their names in the documents.** A bare `Api.ts` in the uptake
  inventory's dated "Checked" lines may be the app's old file or the library's; those lines are left as written.
- **Seen on screen**, fresh database, port 5179: "Use items_messy.csv" read Ready 155, Needs a decision 24, Cannot
  import 21, All 200; "Import 155, skip 45" then "Import 155 items" read Imported 155, Not imported 45, Already
  there 0, All 200; Items read "155 items".

## Choices made in step 10

- **Nine files take their module's name** (decision 29): `Csv.codec.ts` is `Csv.ts`, `Xlsx.codec.ts` is `Xlsx.ts`,
  `Pointer.mark.ts` is `Pointer.ts`, and in `ui` `Dates.format.ts`, `Json.codec.ts`, `ProposalSource.words.ts`,
  `SaveFile.browser.ts`, `TextWidth.measure.ts` and `Theme.provider.tsx` lose their ending. Each was an ending the
  registry does not hold, or holds for another layer (`browser`). No export key changed: `@beep/csv/Csv`,
  `@inventory/ui/Theme` and the rest read as before.
- **The csv and xlsx barrels are gone** with their `"."` keys (decision 33): no file imported `@beep/csv` or
  `@beep/xlsx` bare. The vendored barrels of `identity`, `utils` and `types` stay: the law asks nothing of a
  vendored file.
- **The registry's waiting list is empty.** The table itself leaves at step 15.
- **The dated briefs under `explorations/ideal-architecture` and the finished goals keep the old names**: they say
  what was planned then.
- **Not looked at on screen**: no file of `packages/catalog`, `packages/client` or an app was renamed; `ui`'s six
  kept their export keys, and the type-check and the screens' tests pass.

## Choices made in step 22

- **Seven files renamed as decision 34 says**: `Upload.machine.ts`, `Conversation.machine.ts` and `Draft.machine.ts`
  are `.state.ts`; `Upload.controller.ts` is `Upload.atoms.ts` and `ImportReview.controller.ts` is
  `ImportReview.rules.ts`; `Catalog.keys.ts` and `Access.keys.ts` are `.data.ts`. One test follows its file
  (`Draft.state.test.ts`); `UploadMachine.test.ts` keeps the name of its export key.
- **The rows `machine`, `controller` and `keys` are out of the registry.** The web layer holds `.rules.ts` and
  `.data.ts` now; a host still holds neither.
- **No export key changed**: `./UploadMachine`, `./Upload`, `./ImportReview`, `./Conversation` and `./Keys` point at
  the renamed files. Step 18 gives them their pattern keys.
- **A refusal that names three layers reads "the contract, the model or the web package"**: the law joined every
  name with "or" before.
- **Seen on screen**, fresh database, port 5179: "Use items_messy.csv" read Ready 155, Needs a decision 24, Cannot
  import 21, All 200; "Import 155, skip 45" then "Import 155 items" read Imported 155, Not imported 45, Already
  there 0, All 200; Items read "155 items".

## Choices made in step 16

- **The law asks for the folder whatever the count** (decision 25a): a module's `.command.ts` files sit in
  `commands/` and its `.event.ts` files in `events/`; one file beside its module is refused, and the rule of five
  is gone from `BlockFiles.check.ts`, the registry's description and `docs/architecture.md`.
- **Twelve files moved**: `Review/`'s four commands into `Review/commands/`; `Row/`'s and `Group/`'s two events
  each, with `RowEvent.union.ts` and `GroupEvent.union.ts`, into `events/`; usage's `TakeCall.command.ts` into
  `Allowance/commands/` and `CallTaken.event.ts` into `Allowance/events/`. `Review/` has no union of its commands,
  so none moved.
- **No lock changed**, and no export key's name: the keys of the catalog's model and of usage's point at the new paths,
  and the two `mutants.json` name them.
- **The law's advice names the folder**: a command found in a `.rules.ts` file is sent to
  `commands/Open.command.ts`, and a port found in a command's file to `../Prices.port.ts`, where it said "beside
  this file" before.
- **A contract's files are held to the same rule**; no contract has a `.command.ts` or `.event.ts` outside a
  folder today.
- **Seen on screen**, fresh database, port 5179: "Use items_messy.csv" read Ready 155, Needs a decision 24, Cannot
  import 21, All 200; "Import 155, skip 45" then "Import 155 items" read Imported 155, Not imported 45, Already
  there 0, All 200; Items read "155 items".

## Choices made in step 13

- **The registry holds `value`** for a model and a contract, with the folder `values/`; `id` takes the same folder
  there, and `schema` now says what it is left with: a schema that is no value object.
- **What the law asks of a `.value.ts` and of a model's or a contract's `.id.ts`**: the file exports the name it is
  named for, and it sits in `values/`, a module's or the package's own. An id's file exports no second name written
  with a capital, so `LineId.id.ts` may hold `LineId` and `lineIdPattern`, never `CartId`. Read from the names the
  file exports, in its syntax tree.
- **What the law does not ask**: that a `.value.ts` holds one value. A union and its cases are one value (decision
  23, "placed by the agent"), so a second capitalised export is allowed there; nothing in a file's syntax tells a
  case from a second value. Whether a `.schema.ts` of a model should be a value is not asked either: step 14 moves
  them by research 01's list.
- **The kernel's `Ids.id.ts` is not asked**: it is outside a context, and holds the ids every context shares.
- **`Catalog.id.ts` of the catalog's contract waits for step 19** in the registry's `waiting` table: six ids in one
  file, outside `values/`.
- **The models' `prove` and `verify` inputs read `src/**/*.value.ts` and `src/**/*.id.ts`** beside
  `src/**/*.schema.ts` (the catalog's and usage's `turbo.json`; access's names no ending). No file has either
  ending in a model yet, and `laws model-inputs` passes.
- **Not looked at on screen**: no file of `packages/catalog`, `packages/client` or an app was renamed.

## Choices made in step 21

- **Two notes**, each listed in `docs/index.md`: `docs/upstream-lock-rule-by-its-name.md` for patch `04` and
  `docs/upstream-prover-struct-defaults.md` for patch `05`, in the shape of the third patch's note: what happens
  today, what the patch adds, what it still does not read, how it was tested.
- **Both patches already carry an upstream address**: issues 3859 and 3861 of the library's repository, open since
  2026-11-29. Each note names its issue and says the issue's text was not compared with the page. Whether the notes
  are sent, as a comment there or otherwise, is Benjamin's.
- **Written from the patches, their headers and their tests**, and from `docs/patches.md`. The code example in the
  fifth patch's note is an example, not the test's fixture, and says so.
## Choices made in step 20

- **`laws block-files` reads every TypeScript file under a model's `test`**, its support files included (53 files of
  the three models today), and asks one thing of each: what it picks by name out of an event's or a command's file.
  `Event`, `Command`, `decide` and `evolve` are refused there, a type's import included (decision 25f). None is
  picked today, as the census counted.
- **A test is asked nothing else**: not its ending, not what it declares. A contract's tests are not read: the
  decision names a model's.
- **`decide` and `evolve` are refused in tests only.** In `src` the law refuses `Event` and `Command` by name, as
  before; whether `src` should refuse the other two as well is not decided, and no file of `src` picks either today.
- **The law's count includes the tests it read** (760 files where it said 707).
- **Not looked at on screen**: no file of `packages/catalog`, `packages/client` or an app was renamed.

## Choices made in step 14

- **43 files in the three models**: 41 `.value.ts` and 2 `.id.ts`, each in `values/`, a module's or the model's
  own. A value two modules read sits in the model's `src/values/`; one read inside a single module sits in that
  module's `values/`. Placed by the agent, his to overturn.
- **`Review/Change.schema.ts` is gone**: `values/ImportKey.id.ts`, `values/RowKey.id.ts`,
  `values/{Step,Change,Flags,Rows,Patch,Label}.value.ts` and `Import/values/{Columns,Digest}.value.ts` hold what it
  held. `Row/Size.schema.ts` and `Row/Level.schema.ts` became `values/Size.value.ts` and `values/Level.value.ts`;
  `Level` keeps `decision`, `noLevel`, `letGo`, `sizesAreTrue` and `seal` beside it, since they are its own
  constructors and readers. `values/Below.value.ts` keeps `MOST_BELOW` and `CUT` the same way.
- **Out of the `.rules.ts` files**: twelve of `Reading/values/` (`Cell`, `CellType`, `Column`, `ExtraCell`, `Row`,
  `SheetSummary`, `SheetChoiceReason`, `SheetChoice`, `CsvFormat`, `WorkbookFormat`, `NoteKind`, `Note`),
  `values/SpreadsheetTable.value.ts` with `FileKind`, `values/PlannedRow.value.ts`, `values/ConfirmPlan.value.ts`,
  `Confirm/values/Sentence.value.ts`, `values/RowStatus.value.ts`, `Review/values/DateField.value.ts`,
  `Import/values/{ItemsAsRead,DraftStatus,StoredDecisions,ChoicesSaved}.value.ts`,
  `values/ModelAvailability.value.ts`, `Answer/values/CatalogModelPurpose.value.ts`, `Row/values/Undone.value.ts`.
  `Suggestion/values/SuggestAnswer.value.ts` is not in research 01's list: two files read it, so it moved.
- **Access and usage**: `Session/values/{SignUpRule,SignUpSetting,SignUpEmail}.value.ts`, their identifier strings
  kept by `$AccessModelId.create("Session/SignUp")`, and usage's `values/IdText.value.ts`.
- **Left where they are (decision 23)**: the values one file reads (`Status`, the catalog's `Actor` and `IdText`,
  `DimensionsCell`, `VendorCell`, `VendorsCell`, `ConfirmedKind`, `TookBackKind`, `DecidedKind`,
  `AllowanceAnswerKind`, `ColumnsAsked`) and the records of fields (`act`, `staged`, `reached`, `whose`).
- **Export keys**: `./Level` and `./ReviewChange` name the new files; sixteen keys were added to the catalog's model
  and three to access's for the values another package reads. Step 18 replaces them with a pattern.
- **The Defaults law's exemption** names `Reading/values/Cell.value.ts`; the verify and mutants globs read `value`
  and `id`. No lock changed, and `mutants.json` is unchanged. The mutants were not run.
- **Decision 25d's check, read as he answered it, holds.** No file of `Row/` or `Group/` imports `Review/`, and no file of
  `Import/` imports a value from it. Two files of `Import/` still import `Review/`'s functions and one reference:
  `Import/Rematch.rules.ts` (`matchColumns` of `Review/Mapping.rules.ts`; `carryDecisions`, `readsAsItem`, `review`,
  `ruleFixes` of `Review/Review.rules.ts`) and `Import/Imports.handler.ts` (`ItemsOfRow` of
  `Review/ItemsOfRow.reference.ts`; `review`, `carryDecisions`, `ruleFixes`, `firstDecisions`, `noHistory`).
  Benjamin answered on 2026-11-29: "Values only". 25d's check is about values, and it holds; no code moves
  ([DECISIONS](../../explorations/module-taxonomy/DECISIONS.md), "decision 25d after step 14").
- **Merged with main before the pull request**: main's new `test/CatalogApis.api.test.ts` read `noLevel` from
  `Row/Level.schema.ts`; it reads `values/Level.value.ts`.
- **Seen on screen**, on a fresh database: "Use items_messy.csv" read Needs a decision 24, Cannot import 21, Ready
  155, All 200; "Import 155, skip 45", then "Import 155 items", reached the Result step; Items read "155 items".
  The Result step's own counts were not read.
- **The markdown still names the old paths** of these values; step 15 says the layout as it is.

## Choices made in step 18

- **One pattern key per kind**, in the shape step 17 proved: `"./*.event": "./src/*.event.ts"`. An import names the
  file by its path under `src` and its kind: `@inventory/catalog-model/Review/commands/DecideRow.command`.
  Keys, before and after: the catalog's model 77 to 15, its contract 21 to 7, access's model 18 to 8, its contract
  7 to 5, usage's model 12 to 10, its contract 3 to 3; each keeps `./package.json`. The plan's 113 was counted
  before main added keys.
- **The keys as written.** The catalog's model: aggregate, command, context, event, handler, memory, model, port,
  ports, reference, rejection, rules, state, value. Its contract: contract, id, payload, read, rejection, rules.
  Access's model: handler, handlers, memory, port, ports, rules, value; its contract: contract, payload, read,
  rejection. Usage's model: aggregate, api, command, context, event, middleware, model, rejection, view; its
  contract: payload, port.
- **A kind no file outside the package's `src` reads has no key**: the catalog model's `api`, `decision`,
  `handlers`, `middleware` and `view`, and usage's `rules`. The contract's `./Described`, a file under `internal/`
  that nothing imports, was dropped. `ports`, `reference` and access's `handler` are read by the model's own tests
  only and stay open, as in step 17. Placed by the agent, his to overturn.
- **The registry says which kinds a layer opens**: `exportedBy` on a kind's row in `Kinds.schema.ts`, and
  `patternKey(kind)`. It lists the kinds read today, so `value` is closed to a contract until step 19 opens it.
  Whether the registry should instead open every kind a layer holds and leave each package to choose is his to
  overturn; nothing rests on it but the list.
- **`laws boundaries` reads a pattern key**, in the commit before the first one was written: it resolves an import
  as node does, the key as written first, then the pattern with the longest prefix, so the kind is the specifier's
  own ending. Its test has a screen load a port through `./*.port` and be refused.
- **The law that refuses a key naming one file** lives in `laws boundaries` (`keysAgainstKinds`). In a model or a
  contract it refuses `OneFileKey`, and `NotAKindPattern`: a pattern that is not `./*.<kind>` to `./src/*.<kind>.ts`
  or whose kind the registry does not open to that layer. `laws exports` still asks `packages/foundation/ui-system/ui` for exact keys;
  its comment says which packages each law reads.
- **768 specifiers in 243 code files rewritten**, and four files of `docs/`. Dated records under `explorations/`
  and `goals/` are as written. Merged with main afterwards: the review fold's three files read the old keys, 32
  more specifiers.
- **Left for a hand**: `scratchpad/experiments/pattern-keys/PatternKeys.test.ts` reads the live packages and no
  longer matches them; it is outside `bun run check` and was not run.
- **No lock changed.** The proofs ran again, a model's `package.json` being their input. Verify, the mutants and
  the slow tests were not run.
- **Seen on screen**, on a fresh database: "Use items_messy.csv" read Needs a decision 24, Cannot import 21, Ready
  155, All 200; "Import 155, skip 45", then "Import 155 items"; the Result step read Not imported 45, Imported 155,
  Already there 0, All 200; Items read "155 items".

## Choices made in step 19

- **49 files in the three contracts**: 43 `.value.ts` and 6 `.id.ts`, each in `values/`.
- **`Catalog.id.ts` is gone**: `values/{ImportId,ItemId,ConfirmId,SuggestionId,UploadKey,RowId}.id.ts`, `RowId`
  with `rowIdPattern` beside it, and `values/Uuid.value.ts`, which four of them read. The registry's `waiting`
  table is empty; step 15 takes it out.
- **Which folder**: a value one module of its contract reads sits in that module's `values/`; one two modules read
  sits in `src/values/` (`AnsweredBy`, `Category`, `Field`, `RowNumber`, `StagedColumn`). Readers in other packages
  and the contract's root files do not count. The ids sit in `src/values/`, `Catalog.id.ts` having been at the
  root. Placed by the agent, his to overturn.
- **The catalog's contract**: `Answer/values/` (`AiTrouble`, `AiProvider`; `AnsweredBy.read.ts` is gone),
  `Assistant/values/` (`ColumnId`, `ColumnType`, `ViewOperator`, `CatalogColumn`, `ColumnCatalog`),
  `Import/values/` (`Confidence`, `ChangeSource`, `ColumnPick`, `MatchHow`, `RowPlace`, `StoredChoice`,
  `TakenBackKind`, `DecidedBy`, `OutcomeKind`), `Item/values/` (`Uom`, `UnitCost`, `Count`, `IsoDate`,
  `Dimensions`, `Vendor`, `Stocking`, `ItemSortColumn`, `ItemFilterColumn`, `FilterOperator`, `FilterVariant`,
  `ItemFilterVariant`, `TypedNumberText`, and `ItemSearchText`, which is `ItemSearch.read.ts` renamed),
  `Staging/values/` (`StagedCell`, `StagedNote`), `Suggestion/values/` (`SuggestionBy`, `SuggestionKind`). A value
  keeps its constants, constructors and readers beside it (`Uom` with `uoms`, `Stocking` with `stockingOf`).
- **Moved though one file read them before**: `Count`, `IsoDate`, `ColumnId`, `ColumnType` and `FilterVariant`. A
  value that moved made a second file read each. Placed by the agent, his to overturn.
- **Access and usage**: `values/AccountEmail.value.ts`, `People/values/EmailToFind.value.ts`,
  `Allowance/values/ModelCallPurpose.value.ts`. Each keeps its old identity subject, so no identifier changed; the
  catalog's identifiers are literal strings.
- **Left where they are (decision 23)**: the values one file reads (`ChangeHow`, `ColumnIndex`, `RowCount`,
  `FilterText`, `FileProblemKind`, `UploadDiscardKind`, `SignUpOffer`, `SessionStatus`, `AddPersonProblemKind`,
  `AllowanceAnswerKind`), the records of fields (`changed`, `outcomeRow`, `resultFields`, `headFields`,
  `rowSuggestion`) and the tables that join values (`operatorsFor`, `itemFilterVariants`, `modelSentences`).
- **Keys**: `"./*.value": "./src/*.value.ts"` in the three contracts; the registry opens `value` to a contract.
  408 named imports rewritten. The ontology's `enrolment.json`, `Enrolled.data.ts` and `Pointers.test.ts` name
  `ModelCallPurpose.value.ts`.
- **The eight research 01's reader missed**, read and moved by decision 23 as Benjamin answered on 2026-11-29:
  seven took a file. `Import/values/RowOutcome.value.ts` (its five cases, `outcomeReasonOf`, `outcomeOf`,
  `maxReason`, `outcomeRow`, `outcomeReason`), `Staging/values/FileProblem.value.ts` (with `FileProblemKind`, its
  makers and titles; `StagingOutcome` stays in `FileProblem.read.ts`), and access's
  `Session/values/{Membership,TestAccount,TestAccountsOffer,SignInFeatures,OrganizationChoice}.value.ts`,
  `SignUpOffer` with `SignInFeatures`. The ontology's enrolment names the two new paths. `UploadDiscard` stays: it
  is the whole answer of the discard endpoint, a record of fields. Placed by the agent, his to overturn.
  `internal/Described.ts` stays under `internal/`, where the law does not look.
- **Main's `opaque-structs` and `schema-types` laws met the moved values**: main has since emptied and deleted
  their ledgers (0e97d880), so both laws refuse every break, and each moved value is written as they ask. Ten structs
  became `S.Opaque` classes, six classes and forty other schemas gained their written-out `Encoded`; `bun run check`
  runs both laws. The catalog contract's identifiers stay the literal strings
  they were (`.annotate({ identifier })`), not `$I.annoteSchema`, so no identifier changed.
- **An Opaque class is built with `make`**, which runs the schema's checks; a plain object never did. In staging,
  the vendor and dimensions readers and the Items page's column catalog, `make` is given `{ disableChecks: true }`
  so what a too-long cell does is what it did before. Whether those four check at construction is Benjamin's.
  Two tests build their values differently for it (`ReasonLength.property.test.ts`, `ItemImport.test.ts`).
- **No lock changed.** The generated OpenAPI document was not compared before and after; the contracts' and the
  app's tests pass with only their import lines changed. Verify, the mutants and the slow tests were not run.
- **Seen on screen**, on a fresh database: "Use items_messy.csv" read Needs a decision 24, Cannot import 21, Ready
  155, All 200; "Import 155, skip 45", then "Import 155 items"; the Result step read Not imported 45, Imported 155,
  Already there 0, All 200; Items read "155 items". Seen again after the eight values and the shape laws, with
  the same counts; the first Items row read "Oak Sanding Disc ABA-6174 supplies EA $24.21".

## Choices made in step 15

- **The registry names no file by its path**: `waiting` is out of `Kinds.schema.ts`, with its check in `place` and
  its three readers in `BlockFiles.check.ts` (the value file's exemption, the folder's, and the refusal of a stale
  line). `laws block-files` passes on the tree as it is.
- **Paths other laws name were read, one taken out at a time, and all stay.** Every entry but four fails its law
  when removed: 36 of Defaults, the three entry points of Promises, Try's `theme-init.js`, FastRefresh's two
  folders. Four of Defaults pass without their entry today (access host's `internal/authOptions.ts`, the client's
  `Storage.browser.ts`, the `internal/browser.ts` of catalog/web and of ui). They stay too: each is a place Benjamin
  named, and whether a named place leaves is his.
- **`docs/architecture.md`, "Layout"**: what the laws ask now (a command in its aggregate's file is refused, where
  the page said it was allowed), the module folders of the catalog's model, and three paragraphs under the same
  heading: the kind of a file, folders and one to a file, how an import names a file. A table by layer of the
  endings in use and those held but unused, made from the registry and `git ls-files`.
- **`docs/laws.md`, "What the type-check enforces"**: `block-files` and `boundaries` as their tests show them,
  with the model's tests read and a key that names one file refused. `docs/building.md` says where a value and an
  id go and how another package imports a model's file. `docs/kit.md`'s paths are files.
- **Paths in the standing docs**: a scan of backticked paths and imports found 64 that named no file, 39 after.
  25 were fixed; 37 of the rest are a library's own paths, beep-effect's, placeholders, or files a release or an
  install makes. Two are left: `.claude/agents/domain.md` names `Allowance.rules.ts`, deleted when usage's model
  replaced it, and fixing it rewrites that inventory row.
- **Three schema identifiers keep an old file name** (`commands/Laws/BlockFiles.rules`, `Boundaries.rules`,
  `Docs/Okf.rules`): identifiers, not paths, left as they are.
- **The SPEC's acceptance list is ticked** where there is evidence. Decision 25d's line reads as Benjamin answered
  it. The two lines that ask research 01's list to be re-run say it was not: steps 14 and 19 moved the list's
  values, and no second reader went over the tree.
- **`bun run check`** passes 124 of 124, **`docs:check`** passes, and **`check:full`** was run once: 134 of 135,
  the app's slow suite failing `Stack.slow.test.ts`' watch-and-sign-out test, which passed alone and with the
  whole slow suite (138 of 138) run again. No lock changed.
- **Not looked at on screen**: no file of `packages/catalog`, `packages/client` or an app was renamed. Step 19's
  import, on the tree this one is built on, read 155 items.

## Choices made in step 23

- **68 value files, where the row names 48.** The 48 of research 04 took 48 files: 31 in the contracts (29 of the
  catalog's, `Person` and `AddPersonProblem` of access's) and 17 in the domains (12 of the catalog's ports, 5 of
  access's). Pull request 152, merged while the step was open, added the Draft port's schemas: `DraftStanding`,
  `InputPlace`, `DraftFact`, `DecisionRow`, `HistoryRow`, `DraftPlace`, `DraftWrite` and `ReviewFold.rules.ts`'
  `GroupRows` took eight more by the same rule. `Patch`, `Part` and `GroupPatches` (from `ReviewFold.rules.ts`) and
  `DecisionsMade` (from `Rematch.rules.ts`) took the last four, once `Patch` and `Part` had files of their own, so
  that no value file imports a rule. `DraftRead`, which main added to the Draft port after that, took one more, and the
  five schemas of `Item/ItemRowStore.port.ts` (catalog-15, merged the same day: `ItemInstance`, `WritePlace`,
  `ItemRow`, `ReplacedCopy`, `ItemRowWrite`) took five, found when research 04's script was re-run on the last
  merge of main. The usage contract's `AllowanceAnswer` (with `AllowanceAnswerKind`, `taken` and `usedUp`, from
  `Allowance/ModelAllowance.port.ts`) took one, since the site's `Models.service.ts` reads it now. `RowKey` took one
  in the catalog's contract: it was `Import/Decision.payload.ts`' private `rowKey`, which `DecisionDelta` and
  `SavedDecisions` both need, so its identifier changed and its comment became its JSDoc; the catalog domain's
  `values/RowKey.id.ts` is another schema of the same name. Five value files already there changed only their
  import lines (`ItemsAsRead`'s written-out `Encoded` is main's). Of the 68, three are whole files moved (`Person.read.ts`, `Change.read.ts`, `Suggestion.read.ts`); `Mapping.read.ts`
  was left with nothing and is gone. Placed by the agent, his to overturn.
- **Nothing is re-exported from the old files**; every importer names the values file, the ontology's
  `enrolment.json`, `Enrolled.data.ts` and `Pointers.test.ts` among them for `Person`.
- **Main's definitions win**: where main rewrote a schema in its old file (the shape-rules waves, pull request 177's
  `DraftWrite.organizationId`), the values file carries main's text, token for token. No schema gained or lost a
  check, field, default or annotation; every identifier is the one it had, `RowKey` apart. Each moved schema writes its `Encoded` out
  and its drift test is regenerated by `laws encoded --write`; the `opaque-structs` and `schema-types` laws pass
  with no ledger. No lock file changed.
- **No `make` call checks differently from main's**: each moved schema is built as main builds it, the Items page's
  default order (`bySku`) checked among them.
- **Not seen on screen** in this step: no screen's code changed beyond its import lines.

## Benjamin's

- Step 4 was answered on 2026-11-29: decisions 26 to 33, and 34 for the three kinds decision 25e found
  ([DECISIONS](../../explorations/module-taxonomy/DECISIONS.md)), the recommended option in each.
- Step 18's go-ahead, if step 17 finds a tool that does not resolve a pattern key. Where every tool does, the
  step goes ahead on decision 25b.
  Step 17 found that all six do, and that `laws boundaries` does not read one. He answered on 2026-11-29: "Yes, go
  ahead", with the law taught to read a pattern key in the same change that writes the first one
  ([DECISIONS](../../explorations/module-taxonomy/DECISIONS.md), "decision 25b after its experiment").
- Sending the upstream notes of step 21 to the library's authors.
- Decision 25d after step 14 was answered on 2026-11-29: "Values only".
- The eight values research 01's reader missed were answered on 2026-11-29: "Read each, move by decision 23".
- Decision 35 was answered on 2026-11-29, the recommended option in each: the 48 values of research 04 move (step
  23); the nine `make` calls stay unchecked; the four Defaults exemptions are taken out and the domain agent's two
  rows on `Allowance.rules.ts` rewritten, both in the pull request that wrote research 04.
- Which goal moves first on a package where the uptake goal has a branch open, when a step meets one. For step 23,
  decision 35a says: pull request 107 first.

## Where the goal stands

Steps 1 to 23 are done. Research 01's list was re-run by a second reader on 2026-11-29
([research 04](../../explorations/module-taxonomy/research/04-the-values-read-a-second-time.md)): every row of it
holds, and the same method found 48 schemas the list never named. Benjamin answered that they move (decision 35a),
and step 23 moved them, so the two Acceptance lines are ticked and the goal is done.

**Current blocker:** none. Pull request 107 and the shape-rules goal's step 4, which step 23 waited on, are merged.

## What research 01 found for steps 13 and 14

- Half of the catalog model's values sit in `.rules.ts` files (31 of 62), so step 14 meets step 11 on the same
  files: a group's rule from step 4 says what the rest of each file becomes.
- The Defaults law names `Reading/Spreadsheet.rules.ts` by path for `Cell`; the exemption moves with the value.
- Other packages reach the models' values through export keys (`./Level`, `./Change`, `./Spreadsheet`), two `.mjs`
  scripts of the app among them, which no type-check reads. Until step 18, a key names the value at its new path;
  step 17 tries the two scripts against a pattern key for that reason.
- No lock, mutant or service key names a value's file.

## What the first count left unchecked

- The table in the SPEC was counted by file name alone. The census replaced it on 2026-11-29: its "A known ending
  that holds another thing" lists the files whose ending says one thing and whose text another.
- `packages/patches` and the tests of every package are counted in the census; the laws do not read tests today,
  and step 20 puts a model's under `block-files`.

## What decision 25 left unchecked

- Whether a pattern key resolves in each tool was not tried; step 17 is that trial, and nothing before it says it
  works.
- A pattern key opens every file of a kind, where a hand-written key opened one. Which files that newly opens, and
  whether any should be closed by moving it under `internal/`, is for step 18 to list before it rewrites a key.
- The count of tests that pick a block by name was one `grep` for a one-line import, and found none. The census
  read every import of every test file, across lines: still none.
