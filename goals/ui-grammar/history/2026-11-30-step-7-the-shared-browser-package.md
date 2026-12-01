---
type: History
title: "Step 7, the shared browser package: what moved into @beep/browser, what was kept, and what was proven"
description: How create-package learned the foundation kind browser, how @beep/browser was made with it, which helpers moved in from the three browser.ts copies, the client and the kit, how many importers followed, where the copies differed and which reading was kept, the ledger lines that left, and what was not checked.
from: goals/ui-grammar
---

# The shared browser package, 2026-11-30

Step 7's status cell in [PLAN.md](../PLAN.md) is left to the orchestrator. Seven commits on
`ui-grammar/step-7-browser`, each one working step, then a merge of `main` (for its fix of catalog-web's fold test) and
one commit of fixes after two reviews ("After review" below).

The decision that offers the kind asked, before building, whether rich-telemetry's steps 1 and 6 still touch the page
runtime: that goal is closed (all seven steps `done` in `goals/rich-telemetry/PLAN.md`), so nothing of it does.

## What was built

1. **create-package learns the kind `browser`.** `FoundationKind` lists five kinds. A new schema, `PackageRuns`
   (`node`, `browser`, `screens`), says where a package's code runs, and `runsOf` reads it; `hasScreens` (`runsOf` says
   `screens`) decides the app's two screen lists. A browser shell has the client's DOM tsconfig without `jsx` and with no Node types in
   its source (`"types": []`), Node's types in its tests, the client's `.oxlintrc.json` (the browser lint and the atoms
   rule), the plain lint script and no screen files. `--module` is refused for it. The slow test makes a thirteenth
   package, `clipboard`, of the kind, and every listed law, config-sync, the formatter and its own check, lint and test
   pass on it.
2. **The package is made by the command**: `bun run beep create-package browser --family foundation --kind browser`,
   committed as the command wrote it (the shell, `bun.lock`, two fallow projects, one root tsconfig reference). The
   parity test holds the kind's shell to it with no difference; since the sibling came from the command, that case
   pins the shell against a later change, and does not hold it to an older practice.
3. **One page runtime.** `@beep/browser/PageRuntime.runtime` holds `installPageRuntime` and `pageRuntime`. The
   client's `PageRuntime.browser.ts` and the kit's `PageRuntime.ts` are deleted with their `./PageRuntime` keys, and
   `web.main.tsx` installs the app's runtime once.
4. **perKey** moves from the client's `Api.atoms.ts` to `@beep/browser/PerKey.runtime`, unchanged. `laws atom-builds`
   finds its home at `packages/foundation/browser/browser/` with no change to its logic.
5. **Storage and window.** `@beep/browser/Storage.browser` and `@beep/browser/Window.browser` take the client's
   `Storage.browser.ts` and the review region's storage and navigator reads. The client's file and its `./Storage` key
   go.
6. **The DOM.** `@beep/browser/Dom.browser` and `@beep/browser/Focus.browser` take the DOM reads of catalog-web, the
   review region and the kit, and catalog-web's `internal/dom.adapter.ts`. The three `internal/browser.ts` files and
   the adapter are deleted.

## Importers that followed

| Move | Import lines changed |
| --- | --- |
| The page runtime | 28 lines in 26 files: the client 5 source and 3 test files, access/web 3 and 2 (one a dynamic import after `vi.resetModules`), catalog-web 1 and 1, the review region 1, the kit's `SaveFile.ts` and 8 vendored files, and `web.main.tsx`, where two installs became one |
| `perKey` | 12 files: the client's `Model.atoms.ts` and 11 of catalog-web. None of its call sites changed |
| Storage and window | 13 files: the client's `Tab.atoms`, `Connection.atoms` and `StoredKeys.test`; catalog-web's `reviewActStorage`, `Draft.atoms`, `LiveReview.atoms`, `Conversation.state` and `Notices.runtime`; access/web's `Session.atoms`; the review region's `SavedProgress.hook`, `keptStore`, `ReviewRegion.component` and `SavedProgress.test`. `Tab.atoms` no longer re-exports `browserLocks` |
| The DOM and focus | 14 files: catalog-web's `Items.atoms`, `ItemEditor.atoms`, `UploadStep.screen`, `ReviewStep.screen`, `ImportPage.screen`, `internal/route.ts` and `CellFormsFocus.test`; the review region's `ReviewRegion.component`, `ReviewRegion.atoms`, `internal/parts.tsx`, `internal/WorkList.tsx`, `internal/ReviewGrid.atoms.ts` and `internal/atoms/regionTable.ts`; the kit's `internal/TableSearch.atoms.ts` |

The 8 vendored kit files each changed one import line, with a "Local change" note above it, as
[the kit's decision](../../../explorations/ideal-architecture/decisions/2026-11-29-the-kits-house-files-get-pattern-keys-the-vendored-files-stay.md)
allows. Research 07 had counted one such line; there are eight now.

## Where the copies differed, and what was kept

- `query`, `data` and `refCallback`: the same in catalog-web and the review region but for a doc comment. Kept as
  they were, with one comment.
- `closest`: generic in the review region (`<A extends Element = HTMLElement>`), not in the kit (it answered
  `Option<Element>`). The review's is kept. The kit's one caller asks only whether one was found, so nothing it reads
  changes; the difference is a type, not a behaviour.
- `restoreReviewFocus` (catalog-web only) became `focusReturned({ marked, move, within })`. The Review step passes
  `"data-import-button"` and one second, as the old body had them. The design named the callback `then`; the promises
  law refuses a call named `.then`, so it is `move`.
- The page runtime: the two copies were the same 26 lines but for two words of a comment. There were two holders,
  both installed with the same runtime; now there is one.
- Storage, kept apart on purpose: `sharedStorage` looks `window.localStorage` up again on every call, inside the
  refusal; `localStore` looks it up once, and the review's kept store is built on the one it got. Both stay, side by
  side in `Storage.browser.ts`, since merging them would change when a refusal happens for the review's kept row
  height and saved progress.
- The review's legacy bare-word reading (`StorageText`, `storedJson`, `refusal`) stays in the review region, in
  `internal/keptStore.ts`, its one user. Its identity is `$ReviewId.create("browser")` as before, so the schema's
  identifier `@beep/inventory/review/browser/StorageText` keeps its bytes. `storedJson` now reads through
  `storageText` and an `O.match` in place of `text === null`, with the same answers.

## Ledgers and exceptions

No ledger gained a file and no line was carried: each line left with its file or its place.

- `block-files`: 161 lines on `main`, 155 now. Left: the kit's `PageRuntime.ts` and `internal/browser.ts`,
  catalog-web's `internal/browser.ts` and `internal/dom.adapter.ts`, the review region's `internal/browser.ts`, and
  the client's `Tab.atoms.ts` (its one place was the `browserLocks` re-export, which went).
  `packages/review/src/internal/keptStore.ts` stays at 1, and it now also holds the review's legacy reading
  (`StorageText`, a schema, `refusal` and `storedJson`) that left `internal/browser.ts`: that code is still in a UI
  package's `internal/` folder, so the review's line leaving is a move, not a fix. It goes when the review region
  takes its module folders (step 10).
- `pattern-keys`: 82 lines on `main`, 79 now. Left: the client's `PageRuntime.browser.ts` and `Storage.browser.ts`,
  the kit's `PageRuntime.ts`.
- `defaults`: the exemption that named the review's `internal/browser.ts` (an absence place) is removed; no absence
  place is left.
- The sentences that named the old homes changed with them: `laws atom-builds`' header and its refusal,
  `atomNamesCode.ts`, the `@example` of `readAtomBuilds`, the runs law's "instead" sentence, `docs/laws.md`,
  `docs/patterns.md`, `docs/standards/errors.md` and the observability reference of the Effect skill.

## Which laws read @beep/browser

It is a foundation library, read as the layer `library` (`families.foundation` in `Laws/Kinds.schema.ts`) and not as
a UI package (`uiPackageOf` in `Laws/internal/uiPackages.ts`: UI is the layers `web`, `client` and `review` or the
family `ui-system`), as
[shared browser code lives in one foundation package](../../../explorations/ideal-architecture/decisions/2026-11-29-shared-browser-code-lives-in-one-foundation-package.md)
and [the UI layers' batch of kinds](../../../explorations/module-taxonomy/decisions/2026-11-29-the-ui-layers-batch-of-kinds.md)
say. `library` already holds `browser` and `runtime`, so no registry change was needed. The UI laws (block-files'
rules internal, state and holds, atom-builds, atom-names, component-names, event-props, module-folders,
pattern-keys, props-types, words) do not read it. The laws every package meets (boundaries, defaults, imports,
collections, promises, native-arrays and the rest) do, and it passes each with nothing set aside. `runs` reads it
too: its folders of browser code (`isBrowserCode` in `Laws/internal/failuresCode.ts`) name
`packages/foundation/browser/<name>/src/`, so an `Effect.runFork` there is refused; `loggers` leaves it out as browser
code. Rule `holds` of `laws block-files` reads its `.browser.ts` and `.runtime.ts` files too, known by the folder
`packages/foundation/browser/<name>/src/` (Benjamin, 2026-11-30, "rule holds reads the browser package's browser and
runtime files"): a constant or a schema exported from one is refused. Each of today's files passes, so no ledger
moved; a planted constant in `Storage.browser.ts` and in `PageRuntime.runtime.ts` was refused, each with its line.
`uiPackages.ts` is unchanged: the package stays a library.

## What was proven

- Each new test of the package was broken once in the code and failed: the page runtime's install, `perKey`'s memo,
  the storage's read, `browserLocks`, the focus mark, a search parameter's empty value. The create-package test failed
  when the browser kind was given the Node shell.
- `bun run check:changed` before each of the first seven commits: every task passed but
  `@inventory/catalog-web#check`, which failed on the branch's base too (`test/ReviewModelFold.fold.test.ts:1017`, a
  duplicate `byName`). `main` fixed it in `b96aa4e4`; the branch merged `main` after that, and catalog-web's check
  passes. One run also
  failed catalog-domain's `ImportPredict` property test once; it passed three times alone and on the next run.
- The stored-key pins of step 1 (the client's `StoredKeys.test`, access/web's `Session.storedKeys.test`, the review's
  `SavedProgress.test`) pass unchanged.
- `bun run --cwd apps/inventory build` exited 0, the reader worker among its chunks, and its identity check passed.
- The slow create-package test passed with thirteen packages, its `perKey` stand-in moved to `@beep/browser`'s path.

## Seen on screen

A plain Vite server on port 5177 (Benjamin allowed it by dialog), a fresh database, the headless browser, signed in as
Dana Whitfield, on the branch with `main` merged:

- The app loaded on the Upload step with no console error but the live reads' WebSocket.
- Pressed "Switch to dark theme": the page went dark, and after a reload it was dark and the button read "Switch to
  light theme".
- Pressed "Use items_messy.csv" on the cold server: the Review step came up, "200 rows read · 20 values fixed for
  you", Needs a decision 24, Cannot import 21, Ready 155. The step bar sat in the top bar.
- Pressed "Leave out 2": the counts read 20, 21, 157; after a reload they read the same and "Undo: 2 rows left out"
  was there.
- Chose Row height "Comfortable": after a reload the button read "Row height: comfortable".
- Pressed "Import 157, skip 43", then "Import 157 items": the Result step read "Imported 157", "Not imported 43".
- Items: "157 items". Chose Name, Desc: the first row read "Zinc-Plated Workbench", the address read
  `sort=name.desc,sku.asc`, and both were the same after a reload. Pressed `/`: focus went to "Search items".
- People: "3 people", the table drawn.

## Not checked

- Focus coming back to a waiting row's line after the Import dialog (`focusReturned`) was not seen on screen: the
  rows that wait come from another tab or a closed one, which the plain Vite server did not show. Its test,
  `CellFormsFocus.test.ts`, passes the same arguments.
- Two tabs of one import were not looked at: plain Vite has no model Worker, and its console showed the live reads'
  WebSocket refused (not compared with `main`).
- `bun run check` in full and `bun run check:full` were not run.
- The kit's `Theme.tsx` keeps its own storage read and write. Its comment now says `@beep/browser/Storage.browser`
  offers the same two calls and that the pair stays until the kit's house files move (step 8).

## After review

Two reviewers read the branch. What changed:

- `main` merged in, so catalog-web's type check passes on the branch.
- `runs` reads `@beep/browser` (above); `Failures.test.ts` refuses a `runFork` under
  `packages/foundation/browser/browser/src/`, and failed with the new folder taken out.
- The kit's one `closest` call asks for `closest<Element>`, as the kit's own copy typed it: the shared helper's type
  defaults to `HTMLElement`, which an SVG ancestor is not.
- `hasScreens` is written from `runsOf`, and the create-package `tsconfigs` matches on `PackageRuns`; the
  create-package tests pass unchanged.
- The atom-builds and atom-names test fixtures import `perKey` from `@beep/browser/PerKey.runtime`.
- `docs/laws.md`, `docs/standards/errors.md` and `docs/standards/new-packages.md` name the browser kind where the runs
  law is described and are wrapped again; `new-packages.md` says 35 laws in its description, as its body and the slow
  test do.
