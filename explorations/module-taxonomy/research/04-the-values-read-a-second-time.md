---
type: Research
title: "The values of the models and contracts, read a second time"
description: "Research 01's list re-run by a second reader on main at 01e01b61, as the goal module-kinds-everywhere's two unticked Acceptance lines ask: every row research 01 listed sits where decision 23 puts it, and its method, run over the whole of the three models and the three contracts, finds 48 schemas a second file reads that research 01's readers never listed, 31 parts of a contract's read or payload and 17 a port takes or answers with. Nothing was moved: what counts as a value among them is Benjamin's."
from: explorations/module-taxonomy
---

# The values of the models and contracts, read a second time

Made on 2026-11-29 at `01e01b61` (main after pull requests 104 and 105), for the two Acceptance lines of
[module-kinds-everywhere](../../../goals/module-kinds-everywhere/SPEC.md) that ask
[research 01](01-the-values-of-the-models.md)'s list to be re-run on the three models and the three contracts by a
second reader. Steps 14 and 19 moved the list's values; nobody had gone over the tree since. Nothing in a package was
changed.

The method is research 01's: a value is an Effect Schema for one thing with no identity of its own (a checked or
branded primitive, a small struct or opaque class used as a field's type, a set of literals), not an event, command,
rejection, state, view, port, context, or the struct an endpoint takes or answers with; importers are files under
`src`, tests counted apart. Decision 23 then says which move: a value a second file reads takes a `.value.ts` (an id a
`.id.ts`) in a `values/` folder; a value only its own file reads, and a record of fields, stay.

## What was run

A script listed every exported top-level declaration of `packages/{catalog,access,usage}/{model,contract}/src`
outside a `values/` folder and outside `internal/`, resolved every import and re-export of every code file of the
workspace (relative, or through a package name and its pattern key) to the file it loads, and counted the files other
than its own that read each declaration by name or through a namespace. Each line it printed was then read by hand
against its file.

```sh
bun values.ts > out.tsv     # the script below, run from the repository's root
wc -l < out.tsv             # 643 declarations read by a second file
```

It printed 643 declarations read by at least one other file; a guess from each one's first two lines marked 122 of
them schemas, and reading the rest found four more (`ViewChange`, `Suggestion` and the import store's `Confirmed` and
`Decided`, each built by `mapMembers`). The other 517 are functions, constants, transitions' rules, layers, services,
an `HttpApi` group or a middleware.

Spot-checked by hand with `rg` (`StagedRow`, `MappingChoice`, `Person`, `ImportListQuery`): the same readers, where
an import fits on one line.

<details><summary>The script</summary>

```ts
// For every exported top-level declaration of the three models and the three contracts that sits outside a
// `values/` folder and outside `internal/`, list each other code file of the workspace that imports it by name
// (or reads it through a namespace import). Prints one line per declaration read by a second file, with a guess of
// whether it is a schema. The reading of each line (value or block) is done by hand.
import { readFileSync } from "node:fs"
import { execSync } from "node:child_process"
import { dirname, join, normalize, relative } from "node:path"

const root = execSync("git rev-parse --show-toplevel").toString().trim()
const files = execSync("git ls-files '*.ts' '*.tsx' '*.mjs'", { cwd: root })
  .toString()
  .trim()
  .split("\n")
  .filter((f) => !f.startsWith("scratchpad/") && !f.includes("node_modules"))

// package name -> directory
const pkgDirs: Array<[string, string]> = []
for (const f of execSync("git ls-files '*package.json'", { cwd: root }).toString().trim().split("\n")) {
  try {
    const name = JSON.parse(readFileSync(join(root, f), "utf8")).name
    if (typeof name === "string") pkgDirs.push([name, dirname(f)])
  } catch {}
}

const targets = ["catalog", "access", "usage"].flatMap((c) => [`packages/${c}/model/src/`, `packages/${c}/contract/src/`])
const isTarget = (f: string) =>
  targets.some((t) => f.startsWith(t)) && !f.includes("/values/") && !f.includes("/internal/") && f.endsWith(".ts")

const resolve = (from: string, spec: string): string | undefined => {
  if (spec.startsWith(".")) {
    const p = normalize(join(dirname(from), spec))
    return p.endsWith(".ts") || p.endsWith(".tsx") ? p : p + ".ts"
  }
  for (const [name, dir] of pkgDirs) {
    if (spec.startsWith(name + "/")) return join(dir, "src", spec.slice(name.length + 1) + ".ts")
  }
  return undefined
}

type Import = { file: string; target: string; names: Array<string>; ns?: string; text: string }
const imports: Array<Import> = []
const importRe = /(?:import|export)\s+(?:type\s+)?([\s\S]*?)\s+from\s+["']([^"']+)["']/g
for (const file of files) {
  const text = readFileSync(join(root, file), "utf8")
  for (const m of text.matchAll(importRe)) {
    const target = resolve(file, m[2])
    if (!target) continue
    const clause = m[1]
    const ns = /\*\s+as\s+(\w+)/.exec(clause)?.[1]
    const names = [...(/\{([\s\S]*)\}/.exec(clause)?.[1] ?? "").matchAll(/(?:type\s+)?(\w+)(?:\s+as\s+\w+)?/g)].map(
      (n) => n[1],
    )
    imports.push({ file, target, names, ns, text })
  }
}

const declRe = /^export\s+(?:declare\s+)?(const|class|function|type|interface|namespace|let)\s+(\w+)([^\n]*(?:\n[^\n]*)?)/gm
for (const file of files.filter(isTarget)) {
  const text = readFileSync(join(root, file), "utf8")
  for (const m of text.matchAll(declRe)) {
    const [, how, name, rest] = m
    if (how === "type" || how === "interface" || how === "namespace") continue
    const head = rest.replace(/\s+/g, " ").slice(0, 110)
    const schema = /(^|[=\s(])(S\.|LiteralKit|Schema\.|\$\w+\.|\w+\.extend|\w+Kit\b)|extends\s+S\./.test(rest) ? "schema" : "-"
    const readers = new Set<string>()
    for (const i of imports) {
      if (i.target !== file || i.file === file) continue
      if (i.names.includes(name) || (i.ns && new RegExp(`\\b${i.ns}\\.${name}\\b`).test(i.text))) readers.add(i.file)
    }
    if (readers.size === 0) continue
    const src = [...readers].filter((r) => !/\/test\/|\.test\.ts$/.test(r))
    console.log(
      [relative(root, join(root, file)) + ":" + (text.slice(0, m.index).split("\n").length), how, name, schema,
        `src=${src.length}`, `all=${readers.size}`, head, "|", [...readers].join(",")].join("\t"),
    )
  }
}
```

</details>

## Research 01's own rows: all hold

Every row of research 01's tables (153 rows, 152 names; `AllowanceAnswerKind` is listed twice) was looked for in a
`values/` folder of the six packages. The ones not there are each where decision 23 or a recorded answer leaves
them:

- **Read only by their own file** (decision 23a), and still so: `Status`, `ConfirmedKind`, `TookBackKind`,
  `DecidedKind`, `AllowanceAnswerKind` (both), `ColumnsAsked`, `DimensionsCell`, `VendorCell`, `VendorsCell`,
  `ChangeHow`, `ColumnIndex`, `RowCount`, `FilterText`, `SessionStatus`, `AddPersonProblemKind`, `UploadDiscardKind`,
  `ViewChangeKind`, `Revision`, `rowKey`, `StoredFlag`, `StoredFlagRead`, `suggestionConfidence`, and the private
  helpers research 01 listed beside them (`fieldName`, `fieldList`, `editsByField`, `costEnd`, `quantityEnd`,
  `itemCount`). The script finds no second reader for any.
- **Records of fields** (decision 23d): `act` (read by `Group/events/GroupDecided.event.ts`), `whose` (read by
  `Review/commands/DecideRow.command.ts`), `reached`, `staged`, `changed`, `resultFields`, `headFields`,
  `rowSuggestion`.
- **Moved with their value** (decision 23, "a helper or constant that exists only for a value moves with it"):
  `Cost`, `Measure`, `CreatedAsRead`, `ItemAsRead`, `outcomeReason`, `outcomeRow`, `place`, `reason`, `written`.
- **Under `internal/`**, where the law does not look: `reasonForPerson`, `personName`, `instant` in the catalog
  contract's `internal/Described.ts` (step 19 left it so).
- **Read only by tests**: `Actor` of the catalog's and of usage's `Actor.context.ts` (9 and 5 test files, no file
  under `src`), the value of a request context.

So research 01's list, re-run, names none. That is the letter of both Acceptance lines.

## What the method finds that research 01 did not list

Read over the whole tree, not over research 01's rows, the same method finds 48 schemas outside a `values/` folder
that a second file under `src` reads and that research 01's four readers and their checkers never listed. They are of
two sorts, one for each Acceptance line, and each sort has a precedent already moved:

- **31 parts of a contract's read or payload** (table A): a schema used as a field's type in what an endpoint takes or
  answers with, and read by another file. Step 19's checker found eight of this sort research 01 had missed
  (`RowOutcome`, `FileProblem`, `Membership`, `TestAccount`, ...), and Benjamin answered "Read each, move by decision
  23"; seven moved. Three of the 31 are also an endpoint's own answer (`StoredItem`, `Person`, `ChangeRecord` as an
  array).
- **17 schemas a port takes or answers with** (table B), every one read only by that port's adapter, its in-memory
  twin and the handlers that call it. Research 01's definition leaves out "a port", yet it listed, and step 14 moved,
  three of exactly this sort with exactly these readers: `StoredDecisions`, `ChoicesSaved`, `DraftStatus` of
  `Import/ImportStore.port.ts`, now in `Import/values/`.

### Table A: the contracts

| Schema | Package, file:line under `src` | Readers in `src` | Readers in tests | The readers in `src` |
| --- | --- | --- | --- | --- |
| `ViewChange` | `catalog/contract` `Assistant/View.read.ts:94` | 3 | 3 | `catalog/model/Assistant/TableView.rules.ts`, `catalog/web/Conversation.state.ts`, `catalog/web/internal/view.ts` |
| `ViewCommand` | `catalog/contract` `Assistant/View.read.ts:112` | 1 | 1 | `catalog/model/Assistant/Assistant.handler.ts` |
| `Change` | `catalog/contract` `Import/Change.read.ts:68` | 4 | 1 | `catalog/contract/Import/Import.read.ts`, `catalog/model/Catalog.memory.ts`, `catalog/model/Review/Review.rules.ts`, `catalog/model/values/PlannedRow.value.ts` |
| `RowDecision` | `catalog/contract` `Import/Decision.payload.ts:189` | 10 | 7 | `catalog/host/ImportStore.adapter.ts`, `catalog/model/Catalog.memory.ts`, `catalog/model/Import/Imports.handler.ts`, `catalog/model/Import/Rematch.rules.ts`, `catalog/model/Import/Waited.rules.ts`, `catalog/model/Review/Review.rules.ts`, `catalog/model/Review/ReviewFold.rules.ts`, `catalog/web/Draft.state.ts`, `catalog/web/internal/notices.ts`, `catalog/web/internal/storedWaiting.ts` |
| `SavedDecisions` | `catalog/contract` `Import/Decision.payload.ts:263` | 11 | 16 | `catalog/contract/Import/Import.read.ts`, `catalog/model/Import/Imports.handler.ts`, `catalog/model/Import/Rematch.rules.ts`, `catalog/model/Import/Waited.rules.ts`, `catalog/model/Import/values/StoredDecisions.value.ts`, `catalog/model/Review/Review.rules.ts`, `catalog/model/Review/ReviewFold.rules.ts`, `catalog/web/Draft.state.ts`, `catalog/web/ImportReview.rules.ts`, `catalog/web/ReviewDraft.atoms.ts`, `catalog/web/internal/leftOver.ts` |
| `DecisionDelta` | `catalog/contract` `Import/Decision.payload.ts:301` | 5 | 6 | `catalog/host/ImportStore.adapter.ts`, `catalog/model/Catalog.memory.ts`, `catalog/model/Import/ImportStore.port.ts`, `catalog/model/Import/Imports.handler.ts`, `catalog/web/Draft.state.ts` |
| `StaleAccept` | `catalog/contract` `Import/Decision.payload.ts:359` | 5 | 0 | `catalog/contract/Catalog.contract.ts`, `catalog/contract/Import/Import.rejection.ts`, `catalog/model/Import/Imports.handler.ts`, `catalog/model/Import/Rematch.rules.ts`, `catalog/web/Draft.state.ts` |
| `DecidedSince` | `catalog/contract` `Import/Decision.payload.ts:391` | 3 | 3 | `catalog/contract/Catalog.contract.ts`, `catalog/model/Import/Imports.handler.ts`, `catalog/model/Import/Waited.rules.ts` |
| `ImportResult` | `catalog/contract` `Import/Import.read.ts:141` | 1 | 3 | `catalog/web/ResultStep.screen.tsx` |
| `ImportEvent` | `catalog/contract` `Import/Import.read.ts:154` | 5 | 3 | `catalog/host/ImportStore.adapter.ts`, `catalog/model/Catalog.memory.ts`, `catalog/model/Import/ImportStore.port.ts`, `catalog/web/ResultStep.screen.tsx`, `catalog/web/ReviewDraft.atoms.ts` |
| `MatchTakeBack` | `catalog/contract` `Import/Import.read.ts:198` | 9 | 5 | `catalog/host/ImportStore.adapter.ts`, `catalog/model/Catalog.memory.ts`, `catalog/model/Import/ImportStore.port.ts`, `catalog/model/Import/Imports.handler.ts`, `catalog/model/Import/Rematch.rules.ts`, `catalog/model/Import/Waited.rules.ts`, `catalog/web/ReviewDraft.atoms.ts`, `catalog/web/ReviewStep.screen.tsx`, `catalog/web/internal/leftOver.ts` |
| `ChangedItem` | `catalog/contract` `Import/Import.read.ts:239` | 3 | 0 | `catalog/host/ImportStore.adapter.ts`, `catalog/model/Catalog.memory.ts`, `catalog/web/ResultStep.screen.tsx` |
| `TakeBackState` | `catalog/contract` `Import/Import.read.ts:262` | 2 | 1 | `catalog/model/Catalog.memory.ts`, `catalog/model/Import/ImportStore.port.ts` |
| `PastImport` | `catalog/contract` `Import/Import.read.ts:406` | 4 | 0 | `catalog/host/ImportStore.adapter.ts`, `catalog/model/Catalog.memory.ts`, `catalog/model/Import/ImportStore.port.ts`, `catalog/web/PastImports.screen.tsx` |
| `ChangeRecord` (also, as an array, the answer of one endpoint) | `catalog/contract` `Import/Import.read.ts:439` | 5 | 0 | `catalog/contract/Catalog.contract.ts`, `catalog/host/ImportStore.adapter.ts`, `catalog/model/Catalog.memory.ts`, `catalog/model/Import/ImportStore.port.ts`, `catalog/web/ImportDecisions.screen.tsx` |
| `MappingChoice` | `catalog/contract` `Import/Mapping.read.ts:14` | 9 | 4 | `catalog/contract/Import/Import.read.ts`, `catalog/host/ImportStore.adapter.ts`, `catalog/model/Catalog.memory.ts`, `catalog/model/Import/ImportStore.port.ts`, `catalog/model/Import/Imports.handler.ts`, `catalog/model/Import/Rematch.rules.ts`, `catalog/model/Import/Waited.rules.ts`, `catalog/model/Review/Mapping.rules.ts`, `catalog/model/Review/Review.rules.ts` |
| `ColumnMove` | `catalog/contract` `Import/Mapping.read.ts:44` | 6 | 2 | `catalog/host/ImportStore.adapter.ts`, `catalog/model/Catalog.memory.ts`, `catalog/model/Import/ImportStore.port.ts`, `catalog/model/Import/Imports.handler.ts`, `catalog/model/Import/Rematch.rules.ts`, `catalog/model/Import/Waited.rules.ts` |
| `ColumnMatch` | `catalog/contract` `Import/Mapping.read.ts:93` | 5 | 1 | `catalog/contract/Import/Import.read.ts`, `catalog/model/Review/Mapping.rules.ts`, `catalog/model/Review/Review.rules.ts`, `catalog/web/ImportReview.rules.ts`, `catalog/web/MatchStep.screen.tsx` |
| `UnusedColumn` | `catalog/contract` `Import/Mapping.read.ts:116` | 3 | 1 | `catalog/contract/Import/Import.read.ts`, `catalog/model/Review/Review.rules.ts`, `catalog/web/ImportReview.rules.ts` |
| `ItemFields` | `catalog/contract` `Item/Item.read.ts:33` | 7 | 7 | `catalog/contract/Import/Import.read.ts`, `catalog/host/internal/importRows.ts`, `catalog/model/Catalog.memory.ts`, `catalog/model/Import/Rematch.rules.ts`, `catalog/model/Review/CellReading.rules.ts`, `catalog/model/Review/Review.rules.ts`, `catalog/model/values/PlannedRow.value.ts` |
| `StoredItem` (also the answer of one endpoint) | `catalog/contract` `Item/Item.read.ts:99` | 10 | 2 | `catalog/contract/Catalog.contract.ts`, `catalog/contract/Item/ItemQuery.payload.ts`, `catalog/host/ItemStore.adapter.ts`, `catalog/host/internal/itemRow.ts`, `catalog/model/Catalog.memory.ts`, `catalog/model/Import/ImportStore.port.ts`, `catalog/model/Item/ItemStore.port.ts`, `catalog/web/ItemEditor.screen.tsx`, `catalog/web/ItemEditor.state.ts`, `catalog/web/ItemsPage.screen.tsx` |
| `ItemSort` | `catalog/contract` `Item/ItemQuery.payload.ts:48` | 2 | 0 | `catalog/host/ItemStore.adapter.ts`, `catalog/model/Catalog.memory.ts` |
| `ItemFilter` | `catalog/contract` `Item/ItemQuery.payload.ts:63` | 2 | 0 | `catalog/host/ItemStore.adapter.ts`, `catalog/model/Catalog.memory.ts` |
| `ItemQuery` | `catalog/contract` `Item/ItemQuery.payload.ts:81` | 4 | 1 | `catalog/contract/Catalog.contract.ts`, `catalog/host/ItemStore.adapter.ts`, `catalog/model/Catalog.memory.ts`, `catalog/model/Item/ItemStore.port.ts` |
| `StagedRow` | `catalog/contract` `Staging/Staged.read.ts:43` | 11 | 3 | `catalog/contract/Staging/Upload.payload.ts`, `catalog/host/ImportStore.adapter.ts`, `catalog/model/Catalog.memory.ts`, `catalog/model/Import/ImportStore.port.ts`, `catalog/model/Review/CellRules.rules.ts`, `catalog/model/Review/Mapping.rules.ts`, `catalog/model/Review/Review.rules.ts`, `catalog/model/Staging/Upload.rules.ts`, `catalog/web/Upload.atoms.ts`, `catalog/web/internal/protocol.ts`, `catalog/web/internal/reader.worker.ts` |
| `StagedHead` | `catalog/contract` `Staging/Staged.read.ts:87` | 8 | 4 | `catalog/host/ImportStore.adapter.ts`, `catalog/model/Catalog.memory.ts`, `catalog/model/Import/ImportStore.port.ts`, `catalog/model/Import/Imports.handler.ts`, `catalog/model/Import/Rematch.rules.ts`, `catalog/web/Upload.atoms.ts`, `catalog/web/internal/protocol.ts`, `catalog/web/internal/reader.worker.ts` |
| `StagedHeadJson` | `catalog/contract` `Staging/Staged.read.ts:98` | 4 | 3 | `catalog/host/ImportStore.adapter.ts`, `catalog/host/internal/importRows.ts`, `catalog/model/Catalog.memory.ts`, `catalog/model/Import/Imports.handler.ts` |
| `UploadHead` | `catalog/contract` `Staging/Staged.read.ts:104` | 1 | 2 | `catalog/contract/Staging/Upload.payload.ts` |
| `Suggestion` | `catalog/contract` `Suggestion/Suggestion.read.ts:76` | 9 | 5 | `catalog/contract/Import/Import.read.ts`, `catalog/host/SuggestionStore.adapter.ts`, `catalog/model/Catalog.memory.ts`, `catalog/model/Import/Rematch.rules.ts`, `catalog/model/Review/Review.rules.ts`, `catalog/model/Suggestion/Suggest.rules.ts`, `catalog/model/Suggestion/SuggestionStore.port.ts`, `catalog/model/Suggestion/Suggestions.handler.ts`, `catalog/web/ReviewStep.screen.tsx` |
| `Person` (also the answer of one endpoint) | `access/contract` `People/Person.read.ts:27` | 8 | 2 | `access/contract/Access.contract.ts`, `access/contract/People/People.payload.ts`, `access/host/PeopleStore.adapter.ts`, `access/model/People/AddPerson.rules.ts`, `access/model/People/People.handler.ts`, `access/model/People/PeopleStore.port.ts`, `access/web/People.screen.tsx`, `ontology/Enrolled.data.ts` |
| `AddPersonProblem` | `access/contract` `People/People.payload.ts:66` | 1 | 2 | `access/model/People/AddPerson.rules.ts` |

### Table B: the models

| Schema | Package, file:line under `src` | Readers in `src` | Readers in tests | The readers in `src` |
| --- | --- | --- | --- | --- |
| `ModelQuestion` | `catalog/model` `Answer/Answerer.port.ts:17` | 3 | 1 | `catalog/host/Answerer.adapter.ts`, `catalog/model/Assistant/Assistant.handler.ts`, `catalog/model/Suggestion/Suggestions.handler.ts` |
| `AllowanceAnswer` | `catalog/model` `Answer/ModelAllowance.port.ts:37` | 3 | 0 | `catalog/host/ModelAllowance.adapter.ts`, `catalog/model/Assistant/Assistant.handler.ts`, `catalog/model/Suggestion/Suggestions.handler.ts` |
| `ImportListQuery` | `catalog/model` `Import/ImportStore.port.ts:46` | 2 | 0 | `catalog/host/ImportStore.adapter.ts`, `catalog/model/Catalog.memory.ts` |
| `Draft` | `catalog/model` `Import/ImportStore.port.ts:57` | 3 | 0 | `catalog/host/ImportStore.adapter.ts`, `catalog/model/Catalog.memory.ts`, `catalog/model/Import/Imports.handler.ts` |
| `ConfirmWrite` | `catalog/model` `Import/ImportStore.port.ts:86` | 3 | 5 | `catalog/host/ImportStore.adapter.ts`, `catalog/model/Catalog.memory.ts`, `catalog/model/Import/Imports.handler.ts` |
| `TakeBackWrite` | `catalog/model` `Import/ImportStore.port.ts:186` | 3 | 0 | `catalog/host/ImportStore.adapter.ts`, `catalog/model/Catalog.memory.ts`, `catalog/model/Import/Imports.handler.ts` |
| `Confirmed` | `catalog/model` `Import/ImportStore.port.ts:168` | 2 | 0 | `catalog/model/Catalog.memory.ts`, `catalog/model/Import/Imports.handler.ts` |
| `TookBack` | `catalog/model` `Import/ImportStore.port.ts:221` | 1 | 0 | `catalog/model/Catalog.memory.ts` |
| `Decided` | `catalog/model` `Import/ImportStore.port.ts:282` | 2 | 0 | `catalog/model/Catalog.memory.ts`, `catalog/model/Import/Imports.handler.ts` |
| `Upload` | `catalog/model` `Import/ImportStore.port.ts:318` | 2 | 0 | `catalog/host/ImportStore.adapter.ts`, `catalog/model/Catalog.memory.ts` |
| `EditOutcome` | `catalog/model` `Item/ItemStore.port.ts:15` | 3 | 0 | `catalog/host/ItemStore.adapter.ts`, `catalog/model/Catalog.memory.ts`, `catalog/model/Item/Items.handler.ts` |
| `StoreSuggestions` | `catalog/model` `Suggestion/SuggestionStore.port.ts:13` | 3 | 2 | `catalog/host/SuggestionStore.adapter.ts`, `catalog/model/Catalog.memory.ts`, `catalog/model/Suggestion/Suggestions.handler.ts` |
| `Account` | `access/model` `People/PeopleStore.port.ts:33` | 1 | 0 | `access/host/PeopleStore.adapter.ts` |
| `AddWrite` | `access/model` `People/PeopleStore.port.ts:45` | 2 | 0 | `access/host/PeopleStore.adapter.ts`, `access/model/People/People.handler.ts` |
| `RoleWrite` | `access/model` `People/PeopleStore.port.ts:63` | 2 | 0 | `access/host/PeopleStore.adapter.ts`, `access/model/People/People.handler.ts` |
| `RemoveWrite` | `access/model` `People/PeopleStore.port.ts:79` | 2 | 0 | `access/host/PeopleStore.adapter.ts`, `access/model/People/People.handler.ts` |
| `SignedInUser` | `access/model` `Session/MemberDirectory.port.ts:31` | 3 | 2 | `access/host/MemberDirectory.adapter.ts`, `access/host/internal/signedIn.ts`, `access/model/Session/Session.handler.ts` |

## What the script read and left out

Of the 126 schemas a second file reads, the other 78 are not values by research 01's definition:

| Sort | Count | Examples |
| --- | --- | --- |
| An endpoint's own payload or answer, and the cases of one | 25 | `ImportView`, `StagedTable`, `SaveRequest`, `SessionState` with `SignedOut`, `NoOrganization`, `Ready` |
| A state or a view, and their cases | 18 | `Import/Import.state.ts` `State`, `Open`; usage's `AllowanceTodayState` |
| A rejection | 16 | `ImportNotFound`, `LastAdmin`, `ModelCallsUsedUp` |
| Read only by tests | 10 | `RowDecisionFlags` (11 test files), `Review/ReviewFold.rules.ts`' `Patch`, `Part`, `GroupUnit`, `Instances`, `GroupPatches`, `GroupRows`, `RivalStanding`, the two `Actor`s |
| A guard made by `S.is` | 5 | `isCategory`, `isUom` of `Review/CellReading.rules.ts` |
| A union of events or of commands | 4 | `ImportEvent`, `ImportCommand`, `RowEvent`, `GroupEvent` |

Not a schema, and so outside the method: `WordMatch` of `Item/ItemSearch.rules.ts`, a `Data.taggedEnum` that
`catalog/host/src/ItemStore.adapter.ts` reads. `Review/ReviewFold.rules.ts` declares a second `Patch` (a union of
structs) beside `values/Patch.value.ts` (a string); tests read the first.

## What a move of the 48 would meet

- **The shape laws.** `opaque-structs` and `schema-types` hold their ledgers by file: a struct that leaves a listed
  file is written as the law asks in its new one (step 19: ten structs became `S.Opaque` classes, forty-six schemas
  gained a written-out `Encoded`). Seven lines of `opaque-structs.json` and nine of `schema-types.json` name the files
  these sit in. So a move is not a cut and paste: most of the 48 change form.
- **`make` runs the checks.** An Opaque class is built with `make`, which checks it; a plain object never was (the
  `disableChecks` question in the plan's "Benjamin's" section, of the same step).
- **Collisions.** Pull request 107 (`feat/item-aggregate`, the uptake goal's catalog-14) is open on
  `packages/catalog/model` and changes its lock from 154 to 170 entries; the shape-rules sweep rewrites files of
  `packages/catalog/{model,contract,web}` on unmerged branches. Table A's readers are mostly in
  `packages/catalog/{host,model,web}`.
- **The ontology.** `packages/ontology/enrolment.json` names `Person.read.ts#Person`; a move of `Person` rewrites it
  and `Pointers.test.ts`, as `Membership`'s did.
- **No lock names one of these files** (as research 01 found for its list): the catalog's and usage's locks name
  rules, not schemas. Not proved by a run.

## Not checked

- An import split across lines is read by the script; one through `export *` would not be (none was seen). A
  declaration that is not exported, or exported in an `export { }` list, is not read.
- Whether each of the 48 is "for one thing with no identity of its own" was read from its name, its first lines and
  its readers, not argued one by one; a table row is a candidate, not a verdict.
- `packages/kernel`, the hosts and the web packages were not read: the Acceptance lines name the models and the
  contracts.
