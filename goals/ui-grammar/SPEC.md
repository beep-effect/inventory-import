---
type: Goal
title: One grammar for the UI and client packages
description: Give the slice web packages, the client, the review region, the kit, the form package and the app's web folder the structure the domain and contract packages have, module folders, a kind on every file that says what the file holds, export names by rule, each held by a law.
status: active
from: explorations/module-taxonomy
---

# One grammar for the UI and client packages

## Objective

A person who knows where a thing is in `packages/catalog/domain/src` finds its counterpart on the UI side by the same
reasoning: a module folder, a stem, a kind, and exported names that follow from the kind. Every rule is one a law
reads from a path, an ending, the exported names or the imports, so new code is held to it.

Asked for by Benjamin on 2026-11-29: "What would you suggest we could do to achieve a similar level of consistency
else where in the repository as we've done with the slice domain & contract packages", and, the same day, "the use of
the compound component style could help. similar to what the shadcn components do". He then answered five
rounds of questions by dialog; the answers are the twenty-two files under [Decisions](#decisions).

The packages: `packages/catalog/web`, `packages/access/web`, `packages/client`, `packages/review`,
`packages/foundation/ui-system/ui` (the kit) and `form`, and `apps/inventory/src/web`.

What was counted on 2026-11-29, before any change. On the domain side seven path rules cover 369 of 371 files and
the law checks what a file declares. On the UI side the law checks the ending and the layer only, and:

- `internal/`, which no naming rule reads, holds 80 of 301 files (33 of 60 in `packages/catalog/web`, 35 of 45 in
  `packages/review`), against 14 of 371 on the domain side.
- `.screen.tsx` names 15 files of six sorts, from a 26-line alert to an 825-line page.
- 123 of 281 atoms are built outside a `.atoms.ts` file, and 22 of the 24 `.atoms.ts` files export what is not an
  atom.
- The export keys are written by hand: `./UploadMachine` opens `Upload.state.ts`, and nine keys of
  `packages/catalog/web` open a file under `internal/`.

## The grammar

**Levels**, each told from its neighbour by where it lives:

| Level | Where | The test |
| --- | --- | --- |
| token | `ui/src/theme.css` | a value of the theme |
| primitive | `ui/src/components`, `ui/src/hooks` | vendored from a registry, kebab-case, never renamed |
| component | a house `<Stem>.component.tsx`, in the kit, the review region, a slice or the app | placed by a screen or another component; a slice's may read its slice's atoms, the kit's cannot (`laws boundaries`) |
| screen | `<Stem>.screen.tsx` in a slice or the app | fills the shell's content area: a page, or a step of a flow |
| shell | `apps/inventory/src/web/Shell` | the frame around the screens |

**Paths.** A slice's web package, the review region and the app's web folder have module folders, each named for
one thing the person sees (`Upload/`, `Review/`, `Items/`, `Notices/`) and listed in the package's `package.json`.
The client, the kit's house files and the form package are flat. Inside a module the layout is the domain's:
`<Module>/<Stem>.<kind>.ts` and `<Module>/values/<Name>.value.ts`. `internal/` holds `identity.ts` and nothing else.
Private means absent from the package's `exports`. A test sits in `test/<Module>/`.

**Kinds**, and what a law reads of each:

| Ending | The file holds | Its exported names |
| --- | --- | --- |
| `.screen.tsx` | one component, the screen; no other component, no atom built | `<Stem>` |
| `.component.tsx` | components only, a flat compound | `<Stem>` and names that start with it (`PageHeader`, `PageHeaderTitle`); props as `<Component>Props` |
| `.atoms.ts` | atoms, write atoms and functions that answer an atom | no suffix; a noun to read, a verb to write, `...Of` for a keyed one (made with `perKey`), `...Scope` for a scoped one |
| `.runtime.ts` | the atom runtime, a factory of a kit of atoms, a function or an Effect that works through the registry | in a slice's root file `<Context>Client` and `<context>Api`; in a module's, free names |
| `.state.ts` (web) | one machine | `State`, `Message`, `Intent`, `initial`, `update`, with the state's own cases; read whole as `<Stem>State` |
| `.value.ts` | one exported shape, with its helpers and the lists only it uses | the stem |
| `.rules.ts` | functions that ask for no service; a sentence builder is `...Sentence` | free |
| `.data.ts` | a table of constants; a table of words is `...Words` | free |
| `.browser.ts` | a browser API as calls that answer an Option or an Effect | free |
| `.hook.ts` | `use<X>` functions | `use<X>` |
| `.form.ts` | one form (decision 37) | unchanged |
| `.main.ts` | an entry: the spreadsheet reader's worker | none |

No atom is built outside a `.atoms.ts` or a `.runtime.ts` file; a type may be imported and exported anywhere. A prop
named `on<X>` is a function. A package exports one pattern key for each kind it opens
(`"./*.screen": "./src/*.screen.tsx"`), so an import reads `@inventory/catalog-web/Items/ItemsPage.screen`.

## Non-goals

- Nothing the person sees or does changes, and no stored data changes.
- The domain, contract, host, kernel, driver and tooling packages keep their rules, `internal/` included.
- The 113 vendored files of the kit keep their names, keys and bodies, but for the two changes
  [the kit's decision](../../explorations/ideal-architecture/decisions/2026-11-29-the-kits-house-files-get-pattern-keys-the-vendored-files-stay.md)
  names. The six house-written files inside the vendored folders stay there.
- The review region's machine (`ReviewState`, `Action`, `act`) keeps its shape.
- No new kind. beep-effect's `.machine.ts` and `.controller.ts` stay retired (decisions 34a and 34b).
- The last word of a compound's part is free: no closed list of part names.
- A `Data.taggedEnum` is not rewritten as a schema here; the schema-first rules own that.
- A test's own name is not changed, only its folder.

## Constraints

- **What a person has stored survives.** The stored keys are literals in the code (14 were found, at least 5 with no
  test that pins them), and a shape that decodes differently reads as nothing and is then overwritten. Before a file
  that builds a key or a stored shape moves, a test pins the key byte for byte and the encoded shape; that test
  passes unchanged to the end. Identity strings are not renamed to the new folders.
- Every step leaves the application working. One pull request a step, each from `main`, each seen on screen where a
  person sees the change, with what was typed and read written in the plan.
- A package's bulk move starts only when no open pull request touches that package; the slot is asked of the
  orchestrator. `packages/access/web` goes after step 4 of the forms goal, `packages/catalog/web` after its steps 5
  and 6.
- A moved or split file's ledger entries and law exceptions are carried to its new paths in the same commit, the
  total never growing, and the pull request's body lists each one carried. A new exception or a larger count is
  asked of Benjamin.
- Each law starts with a ledger of today's failures that may only shrink.
- What names a file by a string changes in the same commit as the file: the worker's `new URL(...)`, Vite's
  `optimizeDeps` and `developmentPages`, a lazily loaded module's specifier, `components.json`.
- A package is made with `bun run beep create-package`, never by hand.
- A function that takes the registry becomes a write atom only where a test shows the save still finishes after its
  component is gone.

## Acceptance

- [ ] A test pins every stored key and stored shape the moves touch, and it passes unchanged on the last pull
  request (`bun run test`).
- [x] The pilot's notices: `packages/catalog/web/src/Notices/` holds the values, the rules, the atoms and
  `KeptNotices.component.tsx`, read by the app through pattern keys with a `.tsx` target; the type-check, the Vite
  build and the tests pass (`bun run check`). Seen in the headless browser: a notice after another tab takes up
  rows, then dismissed.
- [x] The pilot's `PageHeader`: a flat compound with its skeleton in the same file. Seen in the headless browser on
  the People and the Items pages, at desk and at phone width: the title, the line while loading and loaded, the
  actions under the title on a phone.
- [ ] Each UI kind's row of `Kinds.schema.ts` states what its file holds, and `bun run beep laws block-files`
  refuses a file that holds something else. Its ledger is empty.
- [ ] `git ls-files 'packages/*/web/src/internal/**' packages/client/src/internal packages/review/src/internal
  'packages/foundation/ui-system/*/src/internal/**'` lists `identity.ts` files only, and `bun run beep laws
  block-files` holds it with an empty ledger. (The command as first written listed nothing for its two patterns,
  which match no file below a folder.)
- [ ] No `.screen.tsx` declares a second component, and every component a `.component.tsx` exports is named for its
  stem; the law's ledger is empty.
- [ ] No atom is built outside a `.atoms.ts` or a `.runtime.ts` file, and `Atom.family` is called only in the
  foundation package that holds `perKey`; the law's ledger is empty.
- [ ] Every web `.state.ts` exports `State`, `Message`, `Intent`, `initial` and `update` and is read whole as
  `<Stem>State`, [as the decision says](../../explorations/module-taxonomy/decisions/2026-11-29-a-web-state-file-has-one-shape.md);
  the upload's and the item editor's transitions are in `update`, their tests passing.
- [ ] Every UI package's `exports` are pattern keys, but for the exceptions the law names (the vendored files, the
  stylesheets, the test helper, the test fixtures); `bun run beep laws pattern-keys` passes with an empty ledger,
  and `bun run beep laws exports` passes.
- [x] The shared browser package exists, made by `create-package --family foundation --kind browser`; the app
  installs one page runtime; no `browser.ts` is written twice.
- [ ] The four conventions hold by law: `<Component>Props`, `on<X>` a function, `test/<Module>/`, `...Words` a table.
- [ ] `docs/architecture.md`, `docs/ui.md`, `docs/kit.md`, `docs/laws.md`, the standards, `CLAUDE.md`'s UI section
  and the agent files under `.claude/` say the grammar as it is
  ([research 08](../../explorations/module-taxonomy/research/08-the-twelve-decisions-against-the-laws.md) lists
  the lines).
- [ ] `bun run check:full` passes on the last pull request.

## Open, Benjamin's

Found by the dry run and not asked yet. Each is asked by dialog at the step that meets it, not before, since the
pilot tells more than a guess would.

- What `update` answers: answered on 2026-12-03, a record `{ state, intents }`
  ([the decision](../../explorations/module-taxonomy/decisions/2026-12-03-a-web-state-files-update-answers-a-record-of-state-and-intents.md)).
- Whether the unsafe-asserts ledger (a count by reason) carries a split, when a step splits a file it lists.

Each has its reading and its options in research
[05](../../explorations/module-taxonomy/research/05-catalog-web-placed.md),
[06](../../explorations/module-taxonomy/research/06-the-client-access-web-form-and-the-app-placed.md),
[07](../../explorations/module-taxonomy/research/07-the-review-region-and-the-kit-placed.md) and
[08](../../explorations/module-taxonomy/research/08-the-twelve-decisions-against-the-laws.md).

## Decisions

In `explorations/module-taxonomy/decisions/`:

- [a house compound component is spelled flat](../../explorations/module-taxonomy/decisions/2026-11-29-a-house-compound-component-is-spelled-flat.md)
- [a screen fills the content area, the rest are components](../../explorations/module-taxonomy/decisions/2026-11-29-a-screen-fills-the-content-area-the-rest-are-components.md)
- [a screen file holds one component](../../explorations/module-taxonomy/decisions/2026-11-29-a-screen-file-holds-one-component.md)
- [a web package has module folders named for what the person sees](../../explorations/module-taxonomy/decisions/2026-11-29-a-web-package-has-module-folders-named-for-what-the-person-sees.md)
- [the review region and the app get module folders, the client and the kit stay flat](../../explorations/module-taxonomy/decisions/2026-11-29-review-and-the-app-get-module-folders-the-client-and-the-kit-stay-flat.md)
- [atoms are built only in an atoms file](../../explorations/module-taxonomy/decisions/2026-11-29-atoms-are-built-only-in-an-atoms-file.md)
  and [the rule refined after the dry run](../../explorations/module-taxonomy/decisions/2026-11-29-the-atoms-rule-refined-after-the-dry-run.md)
- [how an atom is named](../../explorations/module-taxonomy/decisions/2026-11-29-how-an-atom-is-named.md)
- [perKey is the one way to key an atom](../../explorations/module-taxonomy/decisions/2026-11-29-perkey-is-the-one-way-to-key-an-atom.md)
- [a web state file has one shape](../../explorations/module-taxonomy/decisions/2026-11-29-a-web-state-file-has-one-shape.md)
- [the review region's machine keeps its shape](../../explorations/module-taxonomy/decisions/2026-11-29-the-review-regions-machine-keeps-its-shape.md)
- [the UI layers' batch of kinds](../../explorations/module-taxonomy/decisions/2026-11-29-the-ui-layers-batch-of-kinds.md)
  and [the app layer holds value and hook](../../explorations/module-taxonomy/decisions/2026-11-30-the-app-layer-holds-value-and-hook.md)
- [a UI shape is a file for each exported shape](../../explorations/module-taxonomy/decisions/2026-11-29-a-ui-shape-is-a-file-for-each-exported-shape.md)
- [four smaller conventions join](../../explorations/module-taxonomy/decisions/2026-11-29-four-smaller-conventions-join-the-ui-grammar.md)
- [the UI grammar is a goal, built pilot first](../../explorations/module-taxonomy/decisions/2026-11-29-the-ui-grammar-is-a-goal-built-pilot-first.md)
- [the UI grammar stands as the pilot shows it](../../explorations/module-taxonomy/decisions/2026-11-30-the-ui-grammar-stands-as-the-pilot-shows-it.md),
  with [a module's runtime file holds free-named registry functions](../../explorations/module-taxonomy/decisions/2026-11-30-a-modules-runtime-file-holds-free-named-registry-functions.md),
  [the page header keeps its content part](../../explorations/module-taxonomy/decisions/2026-11-30-the-page-header-keeps-its-content-part.md)
  and [noticeWords is renamed with catalog-web](../../explorations/module-taxonomy/decisions/2026-11-30-noticewords-is-renamed-with-catalog-web.md)
- for step 6's laws: [only the context's own files sit at a module package's root](../../explorations/module-taxonomy/decisions/2026-11-30-only-the-contexts-own-files-sit-at-a-module-packages-root.md),
  [every test sits in a module's folder](../../explorations/module-taxonomy/decisions/2026-11-30-every-test-of-a-module-package-sits-in-a-modules-folder.md),
  [the atoms law reads source, not tests](../../explorations/module-taxonomy/decisions/2026-11-30-the-atoms-law-reads-source-not-tests.md),
  [the words law reads values only](../../explorations/module-taxonomy/decisions/2026-11-30-the-words-law-reads-values-only.md),
  [the web state shape is a law from step 6](../../explorations/module-taxonomy/decisions/2026-11-30-the-web-state-shape-is-a-law-from-step-6.md),
  [a lazy screen constant is a second component](../../explorations/module-taxonomy/decisions/2026-11-30-a-lazy-screen-constant-is-a-second-component.md)
  [a capitalised function drawn as JSX is a component](../../explorations/module-taxonomy/decisions/2026-11-30-a-capitalised-function-drawn-as-jsx-is-a-component.md),
  [a table's cells are named components a data file names](../../explorations/module-taxonomy/decisions/2026-11-30-a-tables-cells-are-named-components-a-data-file-names.md),
  [a UI tagged error sits beside the code that fails with it](../../explorations/module-taxonomy/decisions/2026-11-30-a-ui-tagged-error-sits-beside-the-code-that-fails-with-it.md),
  [a skeleton is held by its name, not a slot](../../explorations/module-taxonomy/decisions/2026-11-30-a-skeleton-is-held-by-its-name-not-a-slot.md),
  [a flat package's tests stay flat](../../explorations/module-taxonomy/decisions/2026-11-30-a-flat-packages-tests-stay-flat.md),
  [every capitalised function at the top of a UI .tsx is a component](../../explorations/module-taxonomy/decisions/2026-11-30-every-capitalised-function-at-the-top-of-a-ui-tsx-is-a-component.md)
  [the client holds no word tables](../../explorations/module-taxonomy/decisions/2026-11-30-the-client-holds-no-word-tables.md),
  [a screen's skeleton is a component file named for the screen](../../explorations/module-taxonomy/decisions/2026-11-30-a-screens-skeleton-is-a-component-file-named-for-the-screen.md),
  [a component declared inside a screen's component is a second component](../../explorations/module-taxonomy/decisions/2026-11-30-a-component-declared-inside-a-screens-component-is-a-second-component.md),
  [a hand-on of a web state file is a named pick](../../explorations/module-taxonomy/decisions/2026-11-30-a-hand-on-of-a-web-state-file-is-a-named-pick.md),
  [an export its layer holds no kind for is refused](../../explorations/module-taxonomy/decisions/2026-11-30-an-export-its-layer-holds-no-kind-for-is-refused.md),
  [a runtime file refuses a literal constant and a schema](../../explorations/module-taxonomy/decisions/2026-11-30-a-runtime-file-refuses-a-literal-constant-and-a-schema.md),
  [rule holds reads the browser package's browser and runtime files](../../explorations/module-taxonomy/decisions/2026-11-30-rule-holds-reads-the-browser-packages-browser-and-runtime-files.md),
  [a hook file also holds the React contexts its hooks read](../../explorations/module-taxonomy/decisions/2026-11-30-a-hook-file-also-holds-the-react-contexts-its-hooks-read.md),
  [the client's toasts live in Toast.browser.ts](../../explorations/module-taxonomy/decisions/2026-12-01-the-clients-toasts-live-in-toast-browser.md),
  [the client's call runtime is Call.runtime.ts](../../explorations/module-taxonomy/decisions/2026-12-01-the-clients-call-runtime-is-call-runtime.md),
  [the review region's two write props are keepState and keepAct](../../explorations/module-taxonomy/decisions/2026-12-01-the-review-regions-two-write-props-are-keepstate-and-keepact.md),
  [an in-memory union sits in the rules file that reads it](../../explorations/module-taxonomy/decisions/2026-12-01-an-in-memory-union-sits-in-the-rules-file-that-reads-it.md),
  [access-web opens its value and browser files](../../explorations/module-taxonomy/decisions/2026-12-02-access-web-opens-its-value-and-browser-files.md),
  [a web state file's update answers a record of state and intents](../../explorations/module-taxonomy/decisions/2026-12-03-a-web-state-files-update-answers-a-record-of-state-and-intents.md),
  [a web state file keeps its guards, and its other functions go to rules](../../explorations/module-taxonomy/decisions/2026-12-03-a-web-state-file-keeps-its-guards-and-its-other-functions-go-to-rules.md),
  [catalog-web's package-wide files live in Catalog/](../../explorations/module-taxonomy/decisions/2026-12-03-catalog-webs-package-wide-files-live-in-catalog.md),
  [the draft machine's shapes are declared in Draft/values/](../../explorations/module-taxonomy/decisions/2026-12-03-the-draft-machines-shapes-are-declared-in-draft-values.md),
  and [an export two UI laws count stays in both ledgers](../../explorations/module-taxonomy/decisions/2026-11-30-an-export-two-ui-laws-count-stays-in-both-ledgers.md)

In `explorations/ideal-architecture/decisions/`, since each changes a rule of the whole repository:

- [internal/ is no exemption in a UI package](../../explorations/ideal-architecture/decisions/2026-11-29-internal-is-no-exemption-in-a-ui-package.md)
  and [identity.ts is the one file it holds](../../explorations/ideal-architecture/decisions/2026-11-29-identity-ts-is-the-one-file-internal-holds-in-a-ui-package.md)
- [a UI package exports one pattern key per kind](../../explorations/ideal-architecture/decisions/2026-11-29-a-ui-package-exports-one-pattern-key-per-kind.md)
  and [a slice's web package opens the kinds the app reads](../../explorations/ideal-architecture/decisions/2026-11-30-a-slices-web-package-opens-the-kinds-the-app-reads.md)
- [the kit's house files get pattern keys, the vendored files stay](../../explorations/ideal-architecture/decisions/2026-11-29-the-kits-house-files-get-pattern-keys-the-vendored-files-stay.md)
- [shared browser code lives in one foundation package](../../explorations/ideal-architecture/decisions/2026-11-29-shared-browser-code-lives-in-one-foundation-package.md)
  and [create-package offers a foundation kind, browser](../../explorations/ideal-architecture/decisions/2026-11-29-create-package-offers-a-foundation-kind-browser.md)
- [a moved file's ledger entries follow it and never grow](../../explorations/ideal-architecture/decisions/2026-11-29-a-moved-files-ledger-entries-follow-it-and-never-grow.md)
  with [a carried line's reach is held by review](../../explorations/ideal-architecture/decisions/2026-11-30-a-carried-ledger-lines-reach-is-held-by-review.md)
  and [a carried line names sources of its own law](../../explorations/ideal-architecture/decisions/2026-11-30-a-carried-ledger-line-names-sources-of-its-own-law.md)
- [a ledger may rise once, in the pull request that adds a rule to its law](../../explorations/ideal-architecture/decisions/2026-11-30-a-ledger-may-rise-once-when-its-law-reads-a-new-rule.md)
- [each UI package opens the kinds others read of it](../../explorations/ideal-architecture/decisions/2026-11-30-each-ui-package-opens-the-kinds-others-read-of-it.md)
  and [the client's TestWorld is a named exception](../../explorations/ideal-architecture/decisions/2026-11-30-the-clients-testworld-is-a-named-exception.md)
- [create-package names a new module package's first module](../../explorations/ideal-architecture/decisions/2026-11-30-create-package-names-a-new-module-packages-first-module.md)
  and [a new module's first file is its data file](../../explorations/ideal-architecture/decisions/2026-11-30-a-new-modules-first-file-is-its-data-file.md)
- [the shared browser package is @beep/browser](../../explorations/ideal-architecture/decisions/2026-11-30-the-shared-browser-package-is-beep-browser.md)
