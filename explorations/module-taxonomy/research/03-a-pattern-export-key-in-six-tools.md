---
type: Research
title: "A pattern export key in six tools"
description: "The experiment decision 25b asks for before any export key changes: the catalog's model and contract given one pattern key for each kind in a copy of the repository, and the type-check, Vite, the Worker's build, Verify, the docs check and the app's two .mjs scripts run against it, each with its command and what it printed. All six resolve the key; one law outside the six, laws boundaries, does not read it."
from: explorations/module-taxonomy
---

# A pattern export key in six tools

Made on 2026-11-29 at `cd64167d`, for step 17 of
[module-kinds-everywhere](../../../goals/module-kinds-everywhere/PLAN.md). No package's `exports` was changed: the
keys were rewritten in a second worktree of the repository, which was removed afterwards.

## The answer

**All six tools resolve a pattern key.** None needed a setting changed.

| Tool | Resolves it | Refuses a kind with no key |
| --- | --- | --- |
| The type-check (`tsrs`, and `tsc -b` in the build) | yes | yes, `TS2307` |
| Vite (the browser's build, and its resolver asked directly) | yes | yes, "is not exported under the conditions" |
| The Worker's build (Vite's `inventory` environment) | yes | yes, the same |
| Verify | yes | not tried |
| The docs check | yes: it reads no export key | reads none |
| The app's two `.mjs` scripts, under bun and under node | yes | yes |

**One thing outside the six does not, and it is his to hear before step 18.** `laws boundaries` holds the rule that
a screen never loads a port, a handler or an in-memory twin. It looks an import up in `exports` by the key as
written (`Boundaries.rules.ts`, line 435), finds no entry for `./Item/ItemStore.port` under a pattern key, and
passes. On the copy, a file of `packages/catalog/web` that loads a port passed `bun run boundaries:check`; on the
unchanged checkout the same file is refused. Nothing fails, so nothing would say the door had opened. Step 18 has to
teach the law to read a pattern key in the same change that writes one; until then the keys stay as they are.
Nothing was changed to work around it.

## What was tried

`scratchpad/experiments/pattern-keys` holds the plan as data and a script that writes it onto a copy. It reads each
hand-written key for its file's kind, the way `kind-registry` resolves an import through `exports`, gives one key to
each kind that a file outside the package's `src` reads, and renames each import to its file's path and kind:

```
"./ActCounted": "./src/Import/events/ActCounted.event.ts"      becomes      "./*.event": "./src/*.event.ts"
"@inventory/catalog-model/ActCounted"      becomes      "@inventory/catalog-model/Import/events/ActCounted.event"
```

| Package | Keys today | Keys after | Imports renamed | In files |
| --- | --- | --- | --- | --- |
| `@inventory/catalog-model` | 58 | 15 (14 patterns, `./package.json`) | 157 | 70 |
| `@inventory/catalog-contract` | 21 | 8 (6 patterns, `./package.json`, `./Described`) | 415 | 153 |

The model's patterns: `aggregate`, `command`, `context`, `event`, `handler`, `memory`, `model`, `port`, `ports`,
`reference`, `rejection`, `rules`, `schema`, `state`. The contract's: `contract`, `id`, `payload`, `read`,
`rejection`, `rules`.

The copy was a second worktree, because an experiment may hold no `package.json` and every tool finds a package
through the root's install:

```sh
git worktree add --detach ../pattern-keys-trial HEAD
(cd ../pattern-keys-trial && bun install --frozen-lockfile)
bun scratchpad/experiments/pattern-keys/apply.ts ../pattern-keys-trial
```

```
@inventory/catalog-model: 57 keys become 14 pattern keys
@inventory/catalog-contract: 19 keys become 6 pattern keys
169 files rewritten
```

171 files changed there: the 169 and the two `package.json`. Every command below was run in that worktree unless it
says otherwise. Versions: tsrs 7.1.0-beta (effect-tsgo 0.74.1), tsc 7.0.2, Vite 8.4.0, Vitest 5.1.2, Node 26.13.1,
bun 1.4.4, turbo 2.11.13. In what a tool printed, `<root>` stands for the worktree's folder.

Four specifiers were put to each tool that could be asked directly: a file a key named before
(`Reading/Spreadsheet.rules`), a file no key named before (`Import/commands/StageImport.command`), a kind with no
key (`Catalog.api`) and a file that does not exist under an open kind (`Nope.rules`).

## 1. The type-check

`bunx turbo run check`: every package's `tsrs` with the Effect diagnostics. The five packages that import the two
ran; the rest were replayed.

```
 Tasks:    32 successful, 32 total
Cached:    25 cached, 32 total
exit 0
```

Not replayed: `@inventory/catalog-contract`, `@inventory/catalog-model`, `@inventory/catalog-host` (all three
`moduleResolution: nodenext`), `@inventory/catalog-web` and `@inventory/app` (`bundler`), and `@beep/repo-cli`. Both
ways of resolving read the key.

The four specifiers in a file `src/Probe.ts`, `tsrs -p tsconfig.json` in `packages/catalog/web` (bundler) and in
`packages/catalog/host` (nodenext), the same from both:

```
src/Probe.ts(3,25): error TS2307: Cannot find module '@inventory/catalog-model/Catalog.api' or its corresponding type declarations.
src/Probe.ts(4,26): error TS2307: Cannot find module '@inventory/catalog-model/Nope.rules' or its corresponding type declarations.
exit 2
```

The first two lines of the file raised nothing: the open file and the newly open one resolve. `tsc -b`, the second
type-checker, is the first part of the build below and passed.

## 2 and 3. Vite, and the Worker's build

`bun run --cwd apps/inventory build`, which is `tsc -b && vite build && node scripts/check-production-identity.mjs`.
Vite builds two environments: `inventory` is the Worker, `client` is the browser.

```
vite v8.4.0 building inventory environment for production...
✓ 1192 modules transformed.
✓ built in 595ms
vite v8.4.0 building client environment for production...
✓ 3333 modules transformed.
✓ built in 712ms
Production identity check OK: no header identity in 11 Worker files; sign-in is the only way in.
exit 0
```

Vite's resolver was then asked directly, in each environment of the app's own config, with no port opened: a script
of a dozen lines in `apps/inventory` (`createServer` in middleware mode, then
`environment.pluginContainer.resolveId(specifier, importer)`), run with `node` and deleted.

```
client @inventory/catalog-model/Reading/Spreadsheet.rules -> packages/catalog/model/src/Reading/Spreadsheet.rules.ts
client @inventory/catalog-contract/Import/Import.read -> packages/catalog/contract/src/Import/Import.read.ts
client @inventory/catalog-model/Import/commands/StageImport.command -> packages/catalog/model/src/Import/commands/StageImport.command.ts
client @inventory/catalog-model/Catalog.api -> ERROR "./Catalog.api" is not exported under the conditions ["module", "browser", "development", "import"] from package node_modules/@inventory/catalog-model (see exports field in <root>/node_modules/@inventory/catalog-model/package.json)
client @inventory/catalog-model/Nope.rules -> null (not resolved)
inventory @inventory/catalog-model/Reading/Spreadsheet.rules -> packages/catalog/model/src/Reading/Spreadsheet.rules.ts
inventory @inventory/catalog-contract/Import/Import.read -> packages/catalog/contract/src/Import/Import.read.ts
inventory @inventory/catalog-model/Import/commands/StageImport.command -> packages/catalog/model/src/Import/commands/StageImport.command.ts
inventory @inventory/catalog-model/Catalog.api -> ERROR "./Catalog.api" is not exported under the conditions ["workerd", "worker", "module", "browser", "development", "import"] from package node_modules/@inventory/catalog-model (see exports field in <root>/node_modules/@inventory/catalog-model/package.json)
inventory @inventory/catalog-model/Nope.rules -> null (not resolved)
```

The `ssr` environment printed the same five lines under the conditions `["module", "node", "development",
"import"]`.

The Worker also ran in workerd on the rewritten imports: `bun run --cwd apps/inventory test:slow`, which holds the
workerd, D1 and sign-in tests and the stack test that deploys the app's stack on Alchemy's local providers.

```
 Test Files  25 passed (25)
      Tests  138 passed (138)
exit 0
```

## 4. Verify

`CI=1 bun run --cwd packages/catalog/model verify`. The model's tests read their own package by its name, so the
search loads every block through a pattern key.

```
$ vitest run --project verify
 Test Files  1 passed (1)
      Tests  1 passed (1)
   Duration  145.39s (tests 100%)
exit 0
```

`git status --short` named no lock afterwards: `Catalog.lock.json` is byte for byte the same. The proofs ran in the
whole check below (`@inventory/catalog-model:prove`, 7 files, 7 tests passed). Both ran again and were not
replayed, because a model's `package.json` is an input of `prove` and `verify`: step 18 pays for one run of each
model's proofs and search.

## 5. The docs check

`bun run docs:check`:

```
docs:check OK  all 49 markdown files in docs/ conform to OKF v0.2 (--verbose for the full report)
docs:check OK  all 111 markdown files in explorations/ conform to OKF v0.2 (--verbose for the full report)
docs:check OK  all 47 markdown files in goals/ conform to OKF v0.2 (--verbose for the full report)
exit 0
```

It checks the form of each page and resolves no import, so a key's shape cannot fail it. 23 mentions of an old
specifier in 16 markdown files (`@inventory/catalog-model/Spreadsheet` and the like) stay as written after a rename
and no check names them; step 18 rewrites them by hand or by its script.

## 6. The app's two `.mjs` scripts

`record-csv-parity.mjs` and `record-xlsx-parity.mjs` each import `SpreadsheetTable` from
`@inventory/catalog-model/Spreadsheet`, rewritten to `@inventory/catalog-model/Reading/Spreadsheet.rules`. No
type-check reads them. Each was run under bun, as its header says, and under node:

```
## bun apps/inventory/scripts/record-csv-parity.mjs
exit 0
## bun apps/inventory/scripts/record-xlsx-parity.mjs
exit 0
## node apps/inventory/scripts/record-csv-parity.mjs
exit 0
## node apps/inventory/scripts/record-xlsx-parity.mjs
exit 0
```

They print nothing; they write 14 snapshot files. The same two were run on the unchanged checkout, and
`diff -r packages/catalog/web/test/fixtures ../pattern-keys-trial/packages/catalog/web/test/fixtures` printed
nothing: what they write through a pattern key is what they write through a hand-written one. The fixtures were put
back in both places.

The four specifiers, imported from a file in `apps/inventory/scripts`:

```
node Reading/Spreadsheet.rules -> resolved, 18 exports
node Import/commands/StageImport.command -> resolved, 3 exports
node Catalog.api -> ERR_PACKAGE_PATH_NOT_EXPORTED Package subpath './Catalog.api' is not defined by "exports" in <root>/node_modules/@inventory/catalog-model/package.json imported from <root>/apps/inventory/scripts/probe.mjs
node Nope.rules -> ERR_MODULE_NOT_FOUND Cannot find module '<root>/node_modules/@inventory/catalog-model/src/Nope.rules.ts' imported from <root>/apps/inventory/scripts/probe.mjs
bun Reading/Spreadsheet.rules -> resolved, 18 exports
bun Import/commands/StageImport.command -> resolved, 3 exports
bun Catalog.api -> ERR_MODULE_NOT_FOUND Cannot find package '@inventory/catalog-model' imported from <root>/apps/inventory/scripts/probe.mjs
bun Nope.rules -> ERR_MODULE_NOT_FOUND Cannot find package '@inventory/catalog-model' imported from <root>/apps/inventory/scripts/probe.mjs
```

bun refuses a closed kind as node does, but says the package cannot be found, which is not what is wrong.

## Beyond the six: the whole check

`bun run check` on the copy: 117 of 119 tasks passed, among them every package's lint, the fast tests of the five
packages that import the two (`catalog-contract` 100 tests, `catalog-model` 288, `catalog-host` 40, `catalog-web`
398, the app 97) and every root law. Two failed, and neither is a tool failing to resolve a key:

- **`format:check`**: 27 files, where a longer specifier pushes an import past the line's width. `bunx oxfmt`
  rewrote them and `bun run format:check` then passed ("All matched files use the correct format").
- **`@beep/repo-cli#test`**, one test of 829: `test/Findings.test.ts`, `laws boundaries > ClosedKind`. The script
  renamed the specifier in the test's input and not in the sentence it expects. Step 18 writes both.

And the one that passed and should not have:

```
## bun run boundaries:check, with packages/catalog/web/src/Probe.ts importing @inventory/catalog-model/Item/ItemStore.port
check-boundaries OK  31 workspaces
exit 0
## the same on the unchanged checkout, importing @inventory/catalog-model/ItemStore
check-boundaries FAIL
  packages/catalog/web/src/Probe.ts imports @inventory/catalog-model/ItemStore, a .port.ts file: a web package never loads one (model, host, app may; Kinds.schema.ts). Write `import type` if only its types are read
exit 1
```

Under a pattern key the ending is in the specifier itself, so the law can read the kind without `exports` at all.

One more law knows the word: `laws exports` refuses any key with a `*` ("a wildcard export"). Only `packages/ui`
runs it, and `ui` is not one of the six packages, so nothing here met it.

## What a pattern key newly opens

A hand-written key opened one file. A pattern opens every file of its kind, in every folder of `src`, since `*`
spans folders.

**The contract: nothing.** Every file of its six kinds already had a key.

**The model: 17 files** that no key named:

| Kind | Files |
| --- | --- |
| `command` (7) | `Import/commands/`: `ConfirmImport`, `MatchColumn`, `RecordSuggestion`, `RemoveImport`, `ReopenImport`, `StageImport`, `TakeBackImport` |
| `event` (6) | `Import/events/`: `ColumnMatched`, `ImportConfirmed`, `ImportRemoved`, `ImportReopened`, `ImportTakenBack`, `SuggestionRecorded` |
| `rules` (2) | `Import/Waited.rules.ts`, `Words.rules.ts` |
| `schema` (1) | `Group/Size.schema.ts` |
| `state` (1) | `Import/Import.state.ts` |

No file under `internal/` is among them: neither package has a file with a kind's ending there. One that gained an
ending would be opened by its kind's pattern; a key with a `null` target (`"./internal/*": null`) is how `exports`
closes a folder, and it was not tried.

**Two kinds are open only for the model's own tests**, which read their package by its name: `ports`
(`Catalog.ports.ts`, read by `test/Ports.test.ts`) and `reference` (`Review/ItemsOfRow.reference.ts`, read by
`test/WaitedRows.test.ts`). No other package reads either. A test that imported the file by its path would close
both; that is step 18's to choose, with decision 25f.

**What closes.** Seven files of the model have a key today that no file outside its `src` reads, so their four
kinds get none: `Catalog.api.ts`, `Catalog.handlers.ts`, `Actor/Session.middleware.ts` and the four
`Review/*.decision.ts`. Nothing broke by closing them.

**One key no pattern can say.** The contract's `./Described` names `src/internal/Described.ts`, a file with no
ending. No file imports it. It was kept as written; step 18 drops it or keeps it.

**Fifteen strings were left alone.** They are shaped like an import and are a service's key
(`"@inventory/catalog-model/Actor/CurrentActor"`, `"@inventory/catalog-model/Item/ItemStore.port/ItemStore"`). The
script renames only what `exports` names, and a service's key is a name, not a path.

## Not checked

- **The dev server.** `bun run dev` was not started (a second one is asked for first). Vite's resolver was asked
  directly in all three environments instead, and Vitest loads every test through it.
- **Nothing was seen on screen.** No import through Confirm was run on the copy; the slow tests import
  `items_clean.csv` over HTTP and passed.
- **The rest of `check:full`**: the fold, the sample of mutants, the live test and the reasoner. The slow tests of
  the app were run; `apps/model`'s were not, and it imports neither package.
- **`bun run dev:alchemy`, a deploy and CI.** No workflow ran on the copy.
- **The other four packages**: access's and usage's models and contracts. The tools are the same; their files and
  their tests were not rewritten.
- **An editor.** Whether WebStorm follows a pattern key to its file, or offers it when it writes an import, was not
  looked at.
- **A `null` target** to close a folder under an open kind.
- **Main since `cd64167d`.** Steps 3, 5, 6 and 7 merged while this ran. The plan was printed again on the merged
  tree and its numbers are the same; the tools were not run a second time.
