---
type: History
title: "Step 6, block-files' rule holds: a UI file exports only what its kind's file holds"
description: What rule holds of laws block-files reads and leaves out, its 77 places in 32 files by package and by kind with two real examples each, how the ledger rose for holds alone, what was proven by breaking each guard, what was not checked, and the count of what is left to the type-checker.
from: goals/ui-grammar
---

# Rule holds of `laws block-files`, 2026-11-30

The third rule of `laws block-files`, after `internal` and `state`. Each kind of a UI layer says in its row of the
registry what its file holds, as a word the law reads (`uiHolds` in `Kinds.schema.ts`, on twelve rows and no other):

| Row | `uiHolds` | Refused there |
| --- | --- | --- |
| `screen`, `component` | `components` | a function, a hook, a schema, JSX outside a component, a literal constant, a lowercase non-default value |
| `atoms` | `atoms` | a component, a hook, a schema, JSX, a literal constant |
| `runtime` | `runtime` | a component, a hook, a schema, JSX, a literal constant |
| `state` | `machine` | nothing here: rule `state` reads it |
| `value` | `shape` | a component, a hook, JSX; and the file must export its stem |
| `rules` | `functions` | a component, a hook, a schema, JSX, a literal constant |
| `data` | `constants` | a component, a hook, a function, a schema, JSX |
| `browser` | `browser` | a component, a hook, a schema, JSX, a literal constant |
| `hook` | `hooks` | any name that is not `use<X>` |
| `form` | `form` | a component, a hook, JSX |
| `main` | `entry` | every export |

## What it reads and leaves out

- **Reads** every file of a UI package (`internal/uiPackages.ts`) whose layer holds its kind and whose row has a
  `uiHolds` other than `machine`, through oxc's syntax tree (`internal/uiHoldsCode.ts`): each `export const`,
  `function`, `class`, `default`, `export { … }` and `export … from`. A component is what `uiComponentsOf`, the one
  finder of components, says is one; a hook is a `use<X>` name. Both are known by the local's own name, whatever name it
  is exported under (`export { Row as RowLine }`, `export { ItemsPage as default }`, `export default function
  useItems`). In a screen or a component file a capitalised export the finder does not name (an opaque call, a flat
  compound built with `Object.assign(() => <tr />, { Cell })`) may be a component and passes.
- **A hand-on** (`export … from`) of a file of another kind is one line in every row, unless the other file is a
  `.state.ts` (rule `state`'s), of the same kind, or of no kind the registry knows (an `internal/` file with no
  ending). A specifier's `.js` is read through (`./Items.atoms.js` is an atoms file).
- **Passes in every kind**: a tagged error (a class whose superclass chain calls `TaggedError…`), a type or an
  interface, and a name ending `Words` or `Sentence` (`laws words`').
- **Not read**: a file under `internal/` (rule `internal`'s), a test, the kit's vendored folders, a file vendored
  from beep-effect, a `.state.ts`, and a file its layer does not hold (refused for its ending already). A file whose
  kind has no UI row is not read either: 10 today, `.schema.ts` 3 (`packages/review/src/ReviewDecision.schema.ts`),
  `.layer.ts` 5, `.config.ts` 1 and `.metrics.ts` 1 (`apps/inventory/src/web/lib/Otlp.layer.ts`, `Settings.config.ts`).
- **The two names**: a UI `.value.ts` exports the name its file is named for; a slice's root runtime
  (`src/<Context>.runtime.ts`) exports `<Context>Client` and `<context>Api`. Both of today's root runtimes pass.
- **The library lift**: a file of the kit or the form package with no ending was held as a library's file named for its
  module; `place` now gives it `NoEnding` when the package is UI, and that line is counted as rule `holds`' place.
  Another library's such file is still held. The lift covers the kit's seven files the UI layers' batch of kinds names
  and the form package's `Form.ts`, an eighth, under that decision's reason ("in every UI package"). It also changes
  rule `internal`'s words, not its count, for the three ui-system files under `internal/`
  (`form/src/internal/errorMessage.ts`, `form/src/internal/NormalizedFieldProblem.ts`, `ui/src/internal/browser.ts`):
  each is now told to take the ending of its kind in place of keeping its name.
- **Each refusal** names the export, what it is, what its file holds, and where it goes: the file of its kind beside
  it, only a kind the layer holds. An export with no such home is refused too, and told that its layer holds no kind
  for it and that it moves to the package that uses it (Benjamin, 2026-11-30, "an export its layer holds no kind for
  is refused"): the client holds no data and no hook kind, so a literal constant or a hook in a client `.atoms.ts` is
  one. None today.
- **The runtime row** refuses a component, a hook, JSX, a literal constant and a schema (Benjamin, 2026-11-30, "a
  runtime file refuses a literal constant and a schema"). No runtime file exports either today, so no ledger moved.

## Its places

77 places in 32 files, counted with every ledger emptied. Rules `internal` (96) and `state` (91) found what they
found before, to the place.

| Package | Places | Files |
| --- | ---: | ---: |
| `packages/catalog/web` | 25 | 9 |
| `packages/foundation/ui-system/ui` | 16 | 10 |
| `packages/foundation/ui-system/form` | 10 | 2 |
| `packages/review` | 10 | 3 |
| `packages/access/web` | 8 | 3 |
| `apps/inventory` (`src/web/`) | 4 | 3 |
| `packages/client` | 4 | 2 |

| Kind | Places | Two of them |
| --- | ---: | --- |
| `screen` | 27 | `ItemsPage.screen.tsx` exports `itemColumns`, no component; `ActivityPage.screen.tsx` exports `chosenView` |
| `atoms` | 18 | `Session.atoms.ts` exports `changedKey`, a literal constant, and `StaleNoSession`, a schema; `Tab.atoms.ts` hands on `browserLocks` from `./Storage.browser.ts` |
| `component` | 13 | `AppSidebar.component.tsx` exports `appPages` and `addressInAnother`; `FormHook.component.tsx` holds 9 |
| no ending (the lift) | 8 | `Theme.tsx` and `PageRuntime.ts` in the kit, `Form.ts` in the form package |
| `hook` | 7 | `SavedProgress.hook.ts` exports `saveFile` and `progressOf`, functions |
| `rules` | 3 | `ImportReview.rules.ts` exports `storedChoice`, a literal constant; `ReviewDraft.rules.ts` exports `RevertHow`, a schema |
| `runtime` | 1 | `Access.runtime.ts` hands on `accessKeys` from `./Access.data.ts` (the only one) |

The design's census counted about 94 in 41 files. It counted the names a web `.state.ts` lacks, which are rule
`state`'s, and read a few type annotations as what a value is (`apiRuntime: Atom.AtomRuntime`), which the syntax tree
cannot. An opaque call passes, so a file whose export is a call the parser cannot name is not refused.

31 of the 40 `screen` and `component` places are the exports `fast-refresh:check` counts already; `FormHook`'s 9 are
not, because that law does not read the form package. Some are also atoms `laws atom-builds` lists where they are
built: 10 of the screen and component files with a holds line are in an `atom-builds.json` too
(`TableAssistant.screen.tsx` exports `assistantScreen` and `assistantPresent`, atoms built in a screen). Each pair of
lines falls together when the export moves to its own kind's file, and each law keeps its own count (Benjamin,
2026-11-30, "an export two UI laws count stays in both ledgers").

## The ledger

It rose once, for `holds` alone: `ledgers/block-files.reads.json` says `["internal", "state", "holds"]`, and each
package's part was written from a run with its ledger emptied. `bun run block-files:check` passes against the branch's
base and with `LEDGER_BASE=6329490c` (whose marker is `internal`, `state`), so the rise is `holds`' places and no
others. The parts: review 35 to 38 files (45 places), client 7 to 9 (11), access web 8 to 11 (16), catalog web 76 to
83 (156), the kit 4 to 14 (20), the form package 2 to 4 (12), and the app's new part 3 files (4).

## Proven

Each by breaking it once, seeing the test fail, and restoring it:

- The atoms row refusing no literal constant: the per-kind test, the sentence test and the rise test fail.
- `isTaggedError` seeing no `TaggedError`: the tagged-error test fails.
- The data row holding JSX: the data test fails.
- Holds reading files under `internal/`: the internal test and the holds internal/test case fail.
- Holds' places counted as none: the rise test fails.
- `place` not lifting the ui-system library: Kinds' lift test and two block-files tests fail.
- A UI row without `uiHolds`: Kinds' row test fails.
- The `Unheld` sentence changed: its row in `Findings.test.ts` fails.
- The components row refusing a component: the pilot test fails on `KeptNotices` and `PageHeader`.
- A hand-on from another kind passing, or a `.js` specifier read as no kind: the hand-on test fails.
- A `Words` or `Sentence` name read: the words test fails.
- The components row refusing a capitalised value, or a capitalised value that draws JSX: the capitalised test fails.
- A renamed component or hook judged by its exported name: the own-name test fails.

## Not checked

- Nothing was seen on screen: the change moves no UI file.
- Whether a function or a call in a `.atoms.ts` answers an atom, whether a `.runtime.ts` export works through the
  registry, whether a `.rules.ts` asks for no service, whether a `.browser.ts` function returns an `Option` or an
  `Effect`, whether a `.form.ts` is one form, and whether a `.value.ts` holds a second shape: each needs the types.
- A type-annotated declarator is read by its value, not its annotation.

## Left to the type-checker, by `rg`

Over the seven UI packages' sources, `internal/` left out:

| What | Count |
| --- | --- |
| `.atoms.ts` exports | 194 in 24 files |
| of them, built by `Atom.` or a runtime | 46 in 14 files |
| of them, functions (whether each answers an atom) | 51 in 12 files |
| of them, with a type annotation | 32 in 9 files |
| `.rules.ts` files / with a `yield*` (a service asked) | 10 / 1 (`ColumnMatch.rules.ts`, 2 lines) |
| `.browser.ts` exports (whether each returns an `Option` or an `Effect`) | 21 in 8 files |
| `.runtime.ts` exports (whether each works through the registry) | 28 in 8 files |
