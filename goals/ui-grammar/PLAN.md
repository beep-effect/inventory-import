---
type: Plan
title: UI grammar plan
description: The steps that bring the UI and client packages to one grammar, a pilot, then the laws, then each package in its turn, with what each must show.
---

# UI grammar plan

[Specification and acceptance checks](SPEC.md)

The counts are from the dry run of 2026-11-29, which placed every file by reading it and ran nothing:
[catalog/web](../../explorations/module-taxonomy/research/05-catalog-web-placed.md),
[the client, access/web, the form package and the app](../../explorations/module-taxonomy/research/06-the-client-access-web-form-and-the-app-placed.md),
[the review region and the kit](../../explorations/module-taxonomy/research/07-the-review-region-and-the-kit-placed.md),
[the decisions against the laws](../../explorations/module-taxonomy/research/08-the-twelve-decisions-against-the-laws.md).
A step's own census corrects them.

| Step | What | Finish and record | Status |
| --- | --- | --- | --- |
| 0. Benjamin reads the goal | This pull request: the SPEC, the twenty-two decisions, the four reports | His word that the SPEC is what he decided. Nothing is built before it | done [his answer](../../explorations/module-taxonomy/decisions/2026-11-29-the-ui-grammar-spec-is-what-he-decided.md) |
| 1. What is stored is pinned | A test for each stored key and stored shape the moves touch: the 14 literals of research 08, the notices' `_tag` values, the theme's bare word | The tests pass on `main` as it is, before any move | done [what is pinned](history/2026-11-30-step-1-what-is-stored.md) |
| 2. The registry's batch | The holders of the batch decision in `Kinds.schema.ts`, each UI row's sentence of what its file holds; `internal/` of a UI package still unasked until its package's step | `bun run check`; no file renamed | done |
| 3. Pilot: the notices | `packages/catalog/web/src/Notices/`: the values, the rules, the atoms, `KeptNotices.component.tsx`; the first pattern keys with a `.tsx` target, proven in the type-check, the Vite build and the tests | Seen on screen: a notice after another tab takes up rows, then dismissed. What the pattern key needed is written here | done [the pilot](history/2026-11-30-step-3-the-notices-pilot.md) |
| 4. Pilot: `PageHeader` | The kit's `PageHeader` as a flat compound, its skeletons beside it; its callers | Seen on screen on People and Items, desk and phone width | done [the pilot](history/2026-11-30-step-4-the-page-header-pilot.md) |
| 5. Benjamin reads the pilot | The two pilot pull requests; the open rulings the pilot met | The grammar stands or is corrected. His | done [his answer](../../explorations/module-taxonomy/decisions/2026-11-30-the-ui-grammar-stands-as-the-pilot-shows-it.md) |
| 6. The laws | One law a pull request, each with a ledger of today's failures: what a UI file holds, `internal/` holds `identity.ts`, a screen's one component and a component's names, where an atom is built and `Atom.family`, an atom's names, pattern keys, the module folders a package lists, the four conventions | Each law refuses a new failure in a test; each ledger's count is written here | done |
| 7. The shared browser package | `create-package` learns the foundation kind `browser`; the package is made, `@beep/browser`; the DOM and storage helpers, the page runtime and `perKey` move in; the three `browser.ts` copies and the kit's `PageRuntime.ts` go | The app installs one page runtime. Seen on screen: the app loads, a table sorts, a theme change is kept after a reload | done [the package](history/2026-11-30-step-7-the-shared-browser-package.md) |
| 8. The kit's house files, and the form package | 24 files: 7 move, 7 split, the endings of the batch; `Skeletons` splits, the review's and the upload's skeletons leave the kit; 4 hooks nothing calls are deleted; pattern keys | Seen on screen: the loading page of each screen, with the network held | done [the kit and the form](history/2026-12-01-step-8-the-kit-and-the-form.md) |
| 9. The client | 18 files, flat: 7 split, the factories to `.runtime.ts`, `SayError` in three files; about 152 import lines elsewhere change | The tests; seen on screen: a refused save says its words | done [the client](history/2026-12-01-step-9-the-client.md) |
| 10. The review region | 45 files into seven module folders; the two re-export files become values and rules files; `parts.tsx` splits; `onState` and `onAct` renamed | The tests; seen on screen: the review at desk and phone width, a decision, undo | done [the review region](history/2026-12-01-step-10-the-review-region.md) |
| 11. `packages/access/web` | Five module folders; People and Session split. After step 4 of the forms goal | Seen on screen: sign in, the People page, add a person | done [access-web](history/2026-12-02-step-11-access-web.md) |
| 12. `packages/catalog/web` | Eleven module folders in the thirteen steps of research 05, the reader first; the draft machine a rename, the upload and the item editor rewritten to `update`. After steps 5 and 6 of the forms goal | Each step seen on screen as research 05 says; an upload on a cold dev server and in a build | done [catalog and checks](history/2026-12-03-ui-grammar-close.md) |
| 12a. A decision that is saved reads as not saved | After a group act the review shows "1 decision is not saved yet. The server did not take it" for about five seconds, though every request answered 200 and the decision is saved (seen on staging and on older builds). After step 12 closes | Seen on screen: a group act on the messy sample, with what the line read and for how long | done [screen checks](history/2026-12-03-ui-grammar-close.md) |
| 12b. The confirm button after a group act | On the messy sample's review, three seconds after "Accept for the 2 ticked" the button still read "Import 155, skip 45". Look on `main` first, wait more than five seconds and say whether the count ever comes right; if it never does it breaks "the confirm button says what it will do" and comes before 12a | Seen on screen: the button's words before the press and after it, with the seconds waited | done [screen checks](history/2026-12-03-ui-grammar-close.md) |
| 12c. Activity lists every confirmed import | The Upload step's note "N older imports are listed under Activity, Imports." points at a table that caps the same rows; [Benjamin chose](../../decisions/2026-12-03-older-imports-are-shown-in-activity.md) to show them in Activity. After step 12 closes | Seen on screen: more imports than the short list holds, each one listed under Activity, Imports and its result opened | done [52 imports](history/2026-12-03-ui-grammar-close.md) |
| 13. The app's web folder | `Shell/`, `Activity/`, `Gallery/` and the rest; `lib/`, `components/` and `pages/` go | Seen on screen: every page reached from the sidebar | done [screen checks](history/2026-12-03-ui-grammar-close.md) |
| 14. Close | The ledgers are empty; the documents say the grammar; the closing note | `bun run check:full` | done [closing note](history/2026-12-03-ui-grammar-close.md) |

## Step 6, the laws in order

The design of 2026-11-30 read the code and took a census for each law (four readers and a critic, nothing built).
Each rule has one owner and each law its own check file and ledger. The laws meet in a handful of shared files
(`docs/laws.md`, `docs/commands.md`, CI's ledger step, the commands' list), so the pull requests are stacked, each
built on the one before and saying so in its body. A count is the law's own first run, with what `main` added before
it merged.

| Pull request | What it holds | Ledger today | Waits for | Status |
| --- | --- | --- | --- | --- |
| `ui-groundwork` | No law (#390): one list of which files are UI and which are vendored, one finder of a `.tsx` file's components, the law commands in name order | none | | done |
| `ledger-carry` | No law (#395): a ledger line follows a split, held against the sum of its sources on `main`. Before step 8 | none | | done |
| `block-files-internal` | In a UI package `src/internal/` holds `identity.ts` only; block-files gets its first ledger (#404) | 96 files | | done |
| `event-props` | A prop named `on<X>` is a function, never an atom (#409) | 2 places in 1 file | `atom-names` | done |
| `atom-names` | No `...Atom` suffix; a keyed atom ends `Of`, a scoped one `Scope` (#408) | 48 names in 8 files | | done |
| `props-types` | An exported component takes `<Component>Props`, declared in its file; every capitalised function at the top of a UI `.tsx` is a component (#412) | 59 in 36 files | `event-props` | done |
| `component-names` | A screen declares one component, named for its stem, a lazy screen constant and a capitalised function counted; a component file's exports start with its stem; a component declared inside a screen's component is a second one, and a screen's skeleton is a component file of its own (#430) | 64 places in 15 files | `props-types`, which changes the finder | done |
| `pattern-keys` | One pattern key for each kind a UI package opens; the key's maker gives `.tsx` for a screen and a component (#406) | 82 exact keys | | done |
| `words` | `...Words` is a table in a `.data.ts`; a sentence builder is `...Sentence` in a `.rules.ts`; the client holds no word tables (#414) | 48 places in 27 files | `props-types` | done |
| `module-folders` | A package lists its module folders; every file sits in one, every test in `test/<Module>/` (#424) | 170 files | | done |
| `block-files-state` | A web `.state.ts` exports the five names and is read whole; the ledger may rise once for a rule its law newly reads; a hand-on of a state file is a named pick (#431) | 132 files for `internal` and `state` | | done |
| `atom-builds` | No atom built outside an atoms or a runtime file; `Atom.family` only where `perKey` lives; what syntax can tell (#425) | 145 places in 34 files | | done |
| `create-package-module` | No law (#432): `create-package` names a new web or review package's first module with `--module`, and writes its `<Module>.data.ts` | none | `block-files-state` | done |
| `block-files-holds` | Each UI file's exports are what its kind's row says, as far as syntax can tell; a runtime file refuses a literal constant and a schema, and an export its layer holds no kind for is refused (#444) | 77 places in 32 files at its first run; 161 files for the three rules after #443 | `block-files-state` | done |

Three share `BlockFiles.check.ts` and one ledger a package, so they are built one after another. The rest are built
side by side: each adds its script, its turbo task and its command where its name sorts.

## Current blocker

Step 12 (`packages/catalog/web`) is being planned: reference-grade's step 6 (pull request 704) has merged, no open
pull request touches the package, and the Alchemy domain uptake's later screen work merges `main` on top of it. A
step that needs a screen check asks Benjamin for a dev server.

Step 11 is done, with pull request 703: access-web is five module folders with seven pattern keys, and keeps two
ledgers (`literal-aliases`, `test-asserts`). It opened the value and browser kinds to a slice's web package.

Step 10 is done, with pull request 655: the review region is seven module folders and keeps four ledgers (`test-asserts`,
`test-bodies`, `unchecked`, `unsafe-asserts`). Seen on its dev server and the same on `main`, left for Benjamin: every press on the review
shows the toast "Updated with what changed on another screen" with one screen open, and on plain Vite an import made
before the dev server restarts stays on the review's loading skeleton.

Steps 8 and 9 are done, with pull requests 487 and 551: the kit and the form package have no ledger left, and the
client keeps only its two test ledgers. Four answers of the night of 2026-12-01 wait for Benjamin to confirm, each
said in its decision file: the client's toast file, its call runtime's name, the review region's two write props and
where an in-memory union sits.
Steps 6 and 7 are done: every law is in `main` (the last with pull request 444), and `@beep/browser` with pull
request 463. A step's pull request merges through the gate (`bun run beep pr merge <n> --wait --head <sha>`), which
refuses while `main`'s last finished run is red.

Left open by step 6, each said in its law's history: the type-checker half of `atom-builds` (about 17 builds through
a house builder) and of `block-files`' rule `holds` (whether a function in an atoms file answers an atom, whether a
runtime export works through the registry, whether a browser function returns an `Option` or an `Effect`). Neither
blocks a later step. What `update` answers is asked at step 12.

Other sessions merge into `main` while a law's pull request is open, sometimes past a failing check: pull request 417
named five keyed atoms and moved one sentence that 411 merged past the laws, and 427 moved a test 422 added. After a
merge of somebody else's, the laws are run on `main` again, and the code is fixed, since a ledger takes no new file.

## How the steps merge

Benjamin, by dialog on 2026-11-30: each step's pull request is queued to merge itself when its checks pass
(`gh pr merge <n> --merge --auto --match-head-commit <sha>`), but the pilot's two (steps 3 and 4), which wait for
him to read them (step 5). He read them the same day and said both merge.

## What the dry run found that a step must not miss

- A split is not a rename a ledger follows: 30 UI files have counted places in four ledgers, and five laws hold 18
  exceptions by path. They are carried in the same commit.
- The worker is loaded by a URL in a string, which the type-check does not read, and Vite's `optimizeDeps` names the
  same file. A stale path breaks every upload in a build, or the first upload on a cold dev server.
- `developmentPages` in `vite.config.ts` names `GridGallery.screen.tsx`; missing it puts 19 kB of classes on every
  page.
- The Items page's cells and columns are built once at load; built again, an open item editor closes when a save
  changes a category.
- Two splits make an import cycle that can leave a value undefined at load: the Items cells with the item editor,
  and `Draft.state.ts` with its transition rules once `update` moves in.
- A lazily loaded module's name changes with its file, so a tab opened before a deploy says "A newer version is
  out" once. The default exports that `App.component.tsx` reads as `module.default` keep their lines.
- The shell imports the skeletons statically. A skeleton that moves to its own package imports only the kit, or the
  loading page pulls that package's code.
- The pattern key's maker writes `.ts` targets and its check runs for the domain and the contract only. Step 3
  proves a `.tsx` target before anything else relies on it.
- `AppPath`, the workspace's page paths, is an unexported schema in `Workspace.component.tsx`, and the preload
  (`Preload.browser.ts`, in the first chunk) still compares the paths by hand: it cannot import the workspace's code,
  and `src/web` had no module for a values file. Step 13 gives `AppPath` a values file in its module and moves the
  preload's path half onto it (schema-and-unions census of `apps/inventory`, line 32; decision of 2026-12-01).
- `Session.atoms.ts` and `Actor.atoms.ts` do work when they are imported. Moved later in the load, the first paint
  is slower.

## Choices made along the way

- Step 1 (2026-11-30): what a package's tests could not reach without a source change (the upload step's screen name,
  the sign-in keys as a whole page writes them, the theme script) is pinned from the app's own tests, so no source
  file changed. A pin is proved by breaking the literal once and seeing the test fail.
- Step 1: the tests wait by giving the fibers turns (`Effect.repeat(Effect.yieldNow, { until, times })`), never by a
  real sleep, so no file joins `ledgers/waits.json`.
- Step 3 (2026-11-30): `leaveTakenUp` and `leaveRemoved` are in `Notices/Notices.runtime.ts` as the plain functions
  they were, which work through the registry. No test shows a save that outlives its component, so they are no write
  atoms; an Effect would change their callers and two tests' bodies. Whether a module's runtime file may hold such a
  function under a free name is asked of Benjamin with the pilot.
- Step 3: `NoticesKept` has a value file of its own, since other files import it; the bounds `keptFor` are a
  `Notices.data.ts`, since a rules file holds functions.
- Step 3: `"./*.component"` opens every `.component.tsx` under `src`, at any depth: a key opens a kind, not a file.
- Step 3, for step 6: the pattern key's maker writes a `.ts` target and its check compares the target exactly. Before
  the check reads a web package's keys, a kind whose file is `.tsx` (`screen`, `component`) gets a `.tsx` target from
  the maker, with a test; otherwise the law refuses the pilot's own key.
- Step 4 (2026-11-30): the title and the line share their block through a part, `PageHeaderContent`, as shadcn's
  `ItemContent` does; the root does not sort its children. `Views` has a file of its own, as Benjamin was shown, not
  `PageHeaderViews` as the dry run proposed. Both are asked of him with the pilot.
- Step 4: the house parts take children only, no `className`, so no screen restyles the header.
- Step 4: the skeleton is drawn from the header's parts, which gave its title block `basis-60`. The shell then holds
  a place for a page's action only for the person who gets one (an editor on Items, an admin on People), so the
  skeleton matches each person's header on a phone.
- Step 5 (2026-11-30): he said the grammar stands, with three rulings: a module's runtime file may hold free-named
  functions and Effects that work through the registry; `PageHeaderContent` stays and `Views` is a file of its own;
  `noticeWords` is renamed in step 12, and step 6's words law lists it in its ledger.
- Step 6 (2026-11-30): `<Component>Props` is owned by `props-types`, `test/<Module>/` and `values/` by
  `module-folders`, the web state names by `block-files-state`; no rule is read by two laws. The form package has no
  step of its own in the dry run; it goes with the kit in step 8.
- Step 6: the commits a lane's agent writes carry the trailer of the model that wrote them (Opus 5.5); the
  orchestrator's carry Fable 5.2.
