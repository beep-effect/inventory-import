---
type: History
title: "Step 6, module-folders: a package lists its modules, every file sits in one, every test in test/<Module>/"
description: What the module-folders law reads and leaves out, how a package lists its modules and how the law knows a package's context, its ledger by package with real examples, what was proven by breaking it, what was not checked, and the create-package question it leaves open.
from: goals/ui-grammar
---

# The module-folders law, 2026-11-30

The rule is Benjamin's, in five decisions of explorations/module-taxonomy:
[a web package has module folders named for what the person sees](../../../explorations/module-taxonomy/decisions/2026-11-29-a-web-package-has-module-folders-named-for-what-the-person-sees.md),
[review and the app get module folders, the client and the kit stay flat](../../../explorations/module-taxonomy/decisions/2026-11-29-review-and-the-app-get-module-folders-the-client-and-the-kit-stay-flat.md),
[only the context's own files sit at a module package's root](../../../explorations/module-taxonomy/decisions/2026-11-30-only-the-contexts-own-files-sit-at-a-module-packages-root.md),
[every test of a module package sits in a module's folder](../../../explorations/module-taxonomy/decisions/2026-11-30-every-test-of-a-module-package-sits-in-a-modules-folder.md) and
[a flat package's tests stay flat](../../../explorations/module-taxonomy/decisions/2026-11-30-a-flat-packages-tests-stay-flat.md).
The law is `bun run module-folders:check` (`bun run beep laws module-folders`), in its own
`Laws/ModuleFolders.check.ts`, with the placing of one path in `Laws/internal/moduleFoldersCode.ts`. It reads paths
and `package.json` files, never a file's text. No file moves here: each moves in its package's step.

## How a package lists its modules

`BeepBlock` in `Repo.schema.ts` gained `modules`, an optional list of names (schema first: the manifest's decoding
is the one place the list is read). The four packages with module folders write it in this change:

```json
"beep": { "family": "context", "context": "catalog", "layer": "web", "modules": ["Notices"] }
```

`packages/access/web` and `packages/review` list `[]`, and `apps/inventory` gains its first `beep` block,
`{ "modules": [] }`; `layerOf` reads an app by its folder, so nothing else reads it differently. The pilot had
written no list: `Notices` is listed here, which is what lets the pilot pass.

- **The list is one array, not a record keyed by root** as the design proposed. Where the source is comes from
  `Laws/internal/uiPackages.ts`, the one answer to which files are UI: a package's `src/`, an app's `src/web/`. The
  test root is the same path with `src/` made `test/` (`test/`, the app's `test/web/`).
- **Which packages must list modules** is the 2026-11-29 decisions' answer, read from the registry: a workspace of
  layer `web` (a slice's web package), `review` (the review region) or `app` (the app's `src/web/`). **A missing list
  is a finding of its own, not a ledger line**: "lists no module folders, though its package has them". The decision
  says a package states its module folders in its `package.json` so a law can refuse a stray one; an absent list
  read as empty (the design's choice) would let a new web package pass in silence until its first folder. A list on
  any other package (the client, the kit, the form package, a domain) is refused too, and none of their files is
  read, as the flat-package decision says.
- **The context's name** is the manifest's `beep.context`, made a stem as `@beep/identity` spells a name
  (`catalog` is `Catalog`, `stock-count` is `StockCount`): no table. The review region has no context, so nothing
  sits at its root. The app's entry, `web.main.tsx` and `index.css`, is the one list the law writes, as the
  2026-11-30 decision names those two files.
- **A listed name is checked as a folder name**: one name, no slash or dot, never `values` or `internal`, not twice,
  and a listed module with no source file is refused. No case rule or naming rule is read: the decisions name none.

## What it reads

- **Source**: every file git would commit under the source root, any extension (`.css` too), outside any
  `internal/` folder and the kit's vendored folders. Allowed: `<Module>/<Stem>.<kind>.<ext>` and
  `<Module>/values/<Name>.value.ts` for a listed module; at the root, a file whose stem is the context's and the
  app's entry. Refused, each with its fault: `root`, `stray` (a folder that is no listed module, `lib/`,
  `components/`, `pages/`, and a package-level `values/`: the 2026-11-30 root decision sends everything but the
  context's own files into a module, and the ui-shape decision of 2026-11-29 gives `src/values/` to flat packages
  only; the brief's point (4) named `values/` beside the modules, and the decision stands over it), `deep` (below a
  module's folder or its `values/`), `loose-value` (a `.value.ts` outside
  `values/`), `not-a-value` (a file in `values/` that is no `.value.ts`).
- **Tests**: a file ending `.test.ts` or `.test.tsx` (the `.fold`, `.slow`, `.property` and other projects
  included) under the test root sits in `test/<Module>/` of a listed module, at any depth. Any other file under the
  test root (in `test/support/`, `test/fixtures/`, the helpers `csvCorpus.ts`, `xlsxParityCases.ts`,
  `fixture-inline.d.ts`) is no test and is not read; a `*.test.ts` put in `test/support/` would be one vitest runs,
  and is read. Neither is the app's `test/` outside `test/web/` (`test/server`, `test/stack`, ...), nor
  `test/Encoded.types.test.ts`, the drift test `//#encoded:write` writes at that fixed place and `.gitignore`
  ignores (`packages/access/web` holds a committed copy, which is a cleanup of its own).
- **Where it says a file goes**: a path when the path makes it plain (a `.value.ts` to its `values/`, a file too
  deep to its module, a file whose stem starts with a listed module's name to that module, `NoticesKept.test.ts` to
  `test/Notices/`), else "into the folder of the module that shows it" (a value: "into the values/ of the module
  that reads it"; a test: "into `<test root>`<Module>/ of the module whose screen it drives", the app's
  `test/web/<Module>/`). Where the package lists no module yet, a root file's and a test's sentence add that the
  module's folder must be made and listed in `beep.modules` first. Of two listed modules a stem starts with, the
  longest is named (`ItemsPage` goes to `Items/`, not `Item/`). It reads
  no import, so it never guesses a module from what a file imports.

## Which law owns which line

- **block-files** owns every file under an `internal/` folder of a UI package (`src/internal/` holds `identity.ts`
  and nothing else). This law does not read those folders at all, so the files under an `internal/` folder (40 in
  catalog-web, 36 in review, 9 in access-web, `identity.ts` among them) are block-files' alone. When one moves out
  of `internal/` to the root, it enters this law's reach and must go into its module in the same move.
- **module-folders** owns where a file sits among the modules, `values/` placement in the module packages (block-files'
  `foldered` reads a domain and a contract only) and `test/<Module>/`. No other law reads either, so no file is in
  two ledgers for one reason. A file may be in both ledgers for two reasons: `apps/inventory/src/web/lib/Api.runtime.ts`
  is here for `lib/`, and in other ledgers for what it holds.

## The ledger

`<package>/ledgers/module-folders.json`, keyed by the file's path from the root, each at 1. A stray folder is a line
a file, not one line for the folder, so each move takes its own line off and a `git mv` carries a line. Its first
run on this branch found 163 files; the review took off one, `packages/access/web/test/Encoded.types.test.ts`, a
generated drift test the law no longer reads, which left 162. `main` moved before the merge (pull requests 411, 413
and 417, and a runtime file in the app's `lib/`) and added eight: seven in catalog-web (`ColumnMatch.hook.ts`,
`ColumnMatch.rules.ts`, `MatchNotices.atoms.ts`, `TakeBack.rules.ts`, `UndoStays.rules.ts` and the tests
`ModelColumnMatch.test.ts` and `UndoStays.test.ts`) and one in the app (`src/web/lib/CatalogViteReads.runtime.ts`).
The first ledger takes them, so it holds 170:

| Package | Source | Tests | Examples |
| --- | --- | --- | --- |
| packages/catalog/web | 33 | 60 | `src/LazyScreen.atoms.ts` (root, no context stem), `test/reviewParity.test.ts` (a test at the test root) |
| apps/inventory | 28 | 14 | `src/web/lib/Api.runtime.ts` (stray `lib/`), `src/web/components/app/AppSidebar.component.tsx` (stray `components/`) |
| packages/review | 10 | 13 | `src/ReviewRegion.component.tsx` (root, the review has no context), `test/CountStart.property.test.ts` (a flat test) |
| packages/access/web | 6 | 6 | `src/People.screen.tsx` (root), `test/AddPerson.form.test.ts` (a flat test) |

Against the decisions' census (about 70 source files, catalog 27, access 6, review 10, app 27; 88 tests, catalog 57,
app 14, review 13, access 4): the source is 77, six more in catalog-web and one in the app, where catalog-web's
`src/` now holds 35 files beside `Notices/` (33 out of place, `Catalog.runtime.ts` and `Catalog.data.ts` allowed);
the tests are 93, catalog-web 60 and access-web 6, because main gained tests in those two since the count. The pilot passes: its seven files under
`src/Notices/` and its one test, `test/Notices/StoredNotices.test.ts`, are in place; no pilot test is flat.

## What was proven

Each by breaking it once, seeing `test/ModuleFolders.test.ts` (and `test/Findings.test.ts`) fail, and restoring it:

- the root rule let every root file pass: the root, app-entry and repository tests failed;
- `placeTest` placed every test: the test-folder and repository tests failed;
- `internal/` read: the repository test (the pilot's `internal/identity.ts`) and the reading test failed;
- a module's `values/` held any file: the placing test failed;
- an unlisted misplaced file passed: the refusal and ledger tests failed;
- a listed file's standing ignored: the move-into-its-module test failed;
- a list on a flat package passed, and a missing list on a module package passed: the list test failed each time.

After review, each with a test of its own: an app test's sentence names `test/web/<Module>/` (it named a bare
`test/<Module>/`, which the law does not read, so following it took the test out of reach); a package that lists no
module says to make and list one; a package-level `src/values/` is refused; the generated drift test is not read;
and of two listed modules a stem starts with, the longest is named (a sort the tests did not hold before).

The ledger's own rules (a line not on main refused, a number raised refused, a gone file's line, a line carried by
a `git mv` to another wrong place, a line taken off when the file moves into its module) are shown in the same file.
Every sentence is in `test/Findings.test.ts`, in a block of its own.

## What was not checked

- Nothing a person sees changes, and nothing was looked at on screen: the law reads paths.
- `bun run beep create-package` makes a web or review shell with no `beep.modules` and a `test/Identity.test.ts` at
  its test root. This law refuses the first and would refuse the second, and the create-package slow test does not
  run it, so no test is red, but a new web or review package no longer passes `bun run check` with no edit. Said in
  `docs/standards/new-packages.md`; how the command should write those two is a question for Benjamin.
- The turbo task's inputs (`{apps,packages}/**/{src,test}/**`, each `package.json`, the ledgers, the CLI's source)
  are not proven complete; the task is `cache: false`, as every ledgered law, so they do not decide a replay.
- CI's run of the ledgered laws against the last passing push names `//#module-folders:check`; it was not run here.
