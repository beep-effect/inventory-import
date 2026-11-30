---
type: History
title: "Step 6, atom-names: what the law reads, its first ledger, and what was proven"
description: The law of atom names built standalone in step 6, what it reads in a UI package's .atoms.ts files and what it cannot read, its first run's 36 names in 7 files (49 in 8 once main was merged) by package, the tests proven by breaking what each guards, and what was not checked.
from: goals/ui-grammar
---

# atom-names, 2026-11-30

The law of [how an atom is named](../../../explorations/module-taxonomy/decisions/2026-11-29-how-an-atom-is-named.md),
with [perKey as the one key](../../../explorations/module-taxonomy/decisions/2026-11-29-perkey-is-the-one-way-to-key-an-atom.md):
`bun run atom-names:check`, `bun run beep laws atom-names`, in
`packages/tooling/tool/cli/src/commands/Laws/AtomNames.check.ts` with its reading in `Laws/internal/atomNamesCode.ts`.
It is built standalone, as the critic asked: no import resolution, no type checker, nothing of `atom-builds`.

## What it reads

The exported names of every `.atoms.ts` (or `.atoms.tsx`) file of the UI packages, as `Laws/internal/uiPackages.ts`
names them, their tests and the kit's vendored folders left out. An app's UI is its `src/web/`. Each exported value
name is one place at most:

- made by `perKey(…)` or `Atom.family(…)` and not ending in `Of`: refused, `importView` becomes `importViewOf`;
- made by `ScopedAtom.make(…)` and not ending in `Scope`: refused;
- ending in `Atom`: refused, `regionAtom` becomes `region`.

`perKey` is the local name its named import binds, from whatever module (`@inventory/client/Api` today, `./Api.atoms.ts`
in the client), a namespace import's `.perKey`, or the file's own declaration. The scoped constructor is `make` of
`@effect/atom-react/ScopedAtom` (read in the installed source; the package's root re-exports it under the same name),
which the code here imports as `import * as ScopedAtom from "@effect/atom-react/ScopedAtom"`. A value is read through
`as`, `satisfies` and brackets, and a `.pipe(…)` through what it is called on. `export { x }` is read by what the file
declares `x` with; a name handed on from an import or re-exported is read for its suffix only.

## What it leaves out

- Noun against verb: no name says whether it reads or writes.
- The converse: a name ending in `Of` or `Scope` that is made otherwise passes (`lockOf` and `takingOf` in
  `packages/client/src/Tab.atoms.ts` are plain functions). A false refusal here was judged worse than a miss.
- Types (`export type`, interfaces, `export { type A }`, a name bound only by `import type`), an ambient
  `export declare const` (the parser marks it a type), the bare name `Atom` (a namespace handed on), names not exported (six
  keyed atoms today, `draftOwner` and `waitingAt` in `Draft.atoms.ts` among them), a default export, and every file of
  another kind: a screen's atoms are `atom-builds`', a `.runtime.ts` holds free names.
- A keyed or scoped atom made through a helper of another file, and `perKey` under a name bound otherwise
  (`const key = perKey`).

## The ledger, by package

The first run found 36 names in 7 files, the design's census to the name (its line numbers have moved since). Main
then added thirteen with the live review (pull request 403): `followModelDraft = perKey(…)` in
`ReviewDraft.atoms.ts`, and a new file, `LiveReview.atoms.ts`, with twelve keyed atoms that do not end in `Of`. The
ledger the pull request carries lists them as it found them: 49 names in 8 files, ReviewDraft at 20, LiveReview at
12 and catalog/web at 45. The table is the first run's:

| Package | Names | Files | Two of them |
| --- | --- | --- | --- |
| `packages/catalog/web` | 32 | 4 (ReviewDraft 19, Imports 6, ItemEditor 6, Draft 1) | `ReviewDraft.atoms.ts:96` `reviewLocal = perKey(…)`; `Imports.atoms.ts:173` `removeImport = Atom.family(…)` |
| `packages/review` | 3 | 2 | `ReviewRegion.atoms.ts:637` `regionAtom`; `internal/ReviewGrid.atoms.ts:564` `gridAtom` |
| `packages/foundation/ui-system/ui` | 1 | 1 | `ContentWidth.atoms.ts:63` `contentBelow = Atom.family(…)`, the only one |

By fault: 33 keyed names not ending in `Of`, 3 ending in `Atom`, no scoped one: the 10 scoped atoms all end in `Scope`
(`RegionScope`, `TableScope`, `GridScope` are the exported ones). The client, the access web package and the app's
`src/web/` hold none, and the form package has no atoms file. The pilot passes: `Notices.atoms.ts` exports `noticesOf`
(made with `perKey`), `notices` and `dismissNotice`; `PageHeader.component.tsx` and `Views.component.tsx` are no atoms
files and are not read.

## What was proven

Each guard was broken once and its test seen to fail, then restored: the `Atom` suffix rule; `perKey` read from its
named import; the scoped constructor's `make`; a `.pipe(…)` read through its receiver; the client's own `perKey`; a
type-only name handed on in an export list (the first run of that break passed, so the test gained the case before it
failed); tests left out; only UI packages read; the ledger held; a listed file that stops parsing said as unread, never
told to lower its number (the guard removed, that test failed); the scoped constructor through a namespace of the
package's root (read as the module's namespace is; the narrower reading failed the test). On the real tree, the review package's number lowered
by one was refused, and passed once restored. `test/Findings.test.ts` holds every sentence and failed when one word
changed.

## Not checked

- CI's step that runs the ledgered laws again against the last passing push (`.github/workflows/ci.yml`, "The bans'
  ledgers against the last passing push") now names `//#atom-names:check` too, as the waits law did when it came; that
  step was not seen to run, since nothing was pushed.
- Nothing a person sees changed, so nothing was looked at on screen.
