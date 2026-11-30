---
type: Research
title: "The twelve decisions against the laws, the tools and the stored data"
description: "Where the first twelve decisions on the UI grammar meet the repository's laws, ledgers, generator, documents and stored keys: fifteen confirmed problems with file and line, the stored-key literals a move must not change, the documents to correct, and the goals in flight that touch the same files."
from: explorations/module-taxonomy
---

# The twelve decisions against the laws, the tools and the stored data

> A dry run, made on 2026-11-29 by a reading agent at `a567efc6`, after the first twelve decisions on the UI packages
> and before the ten that answered what it found. Every placement below is a proposal from reading the files: no
> check, test or build was run and nothing was seen on screen. Where a decision of
> [the packet](../decisions/) or of [ideal-architecture](../../ideal-architecture/decisions/) made later that day
> says otherwise, the decision holds. "The earlier censuses" it names were working notes of the same day and are not
> in the repository. The goal it serves is [ui-grammar](../../../goals/ui-grammar/SPEC.md).

I read everything in the worktree `.claude/worktrees/ui-grammar` at `a567efc6`, plus the twelve untracked decision
files. I ran no check, test, build or git command that changes state. The one remote read was `gh pr list` and
`gh pr view 306`. Line numbers are as of that commit. "Confirmed" means the file says so. "Plausible" means the code
points that way but I could not run anything to prove it.

---

## A. Confirmed problems, worst first

### A1. A split of a ledgered or exempted file is refused. Thirty UI files carry counted places.

- `packages/tooling/tool/cli/src/commands/Laws/internal/ledger.ts:1-28` sets the ledger rules:
  - A file the base ledger does not name is refused, and so is a file added to a ledger.
  - A move keeps its number only while git sees a rename. That needs both paths staged and about 50% similarity.
  - Splitting one file into several is never a rename. The new files are new files.
- These ledgers name UI `src` files, with the vendored kit left out:
  - `fast-refresh.json`: 17 files, 50 places.
  - `promises.json`: 11 files, 30 places.
  - `waits.json`: 4 files, 6 places.
  - `unsafe-asserts.json`: `ListTable.component.tsx`, 2 places. Both sit on `ListScope`, the very atom the atoms
    decision moves out of that file.
- Laws that name files by path, each a Benjamin-given exception:
  - `Laws/Defaults.check.ts:91-245` names 13 UI files, 8 of them under `internal/`. Its own header says "Code that
    reads a cell lives in a file named here, and nowhere else". Any stale entry fails the run (`:38`, `:655`).
  - `Failures.check.ts:144-151`: the `runs:check` exception for `packages/catalog/web/src/internal/reader.worker.ts`.
  - `IdiomRules.check.ts:88`: `internal/spreadsheet/read.ts`.
  - `ShapeRules.check.ts:143`: `ReviewRegion.schema.ts`.
  - `Promises.check.ts:100-102`: `web.main.tsx` and `Locks.browser.ts`.
- What this means for the decisions:
  - "About 45 local components move into 15 to 20 files" and "about 123 atoms move" are splits.
  - Every split file whose places are still counted is refused until those places are fixed in the same commit.
  - Each moved exemption is an exception path to rewrite, and "an exception is Benjamin's to give" (CLAUDE.md).
- Open PR #306 (`merge-conflicts/step-4-ledgers-per-package`) moves every ledger into
  `<package>/ledgers/<law>.json`. Once it merges, a file moved between packages also moves its line between two
  ledgers. That happens to everything that moves into the new browser package.
- Smallest correction:
  - Order each lane as "clear the file's ledgered places, then split it" (`git mv` first where the file only moves).
  - Ask Benjamin once, up front, for a standing rule that a moved exemption keeps its reason under its new path.

### A2. "Only `.atoms.ts` and `.runtime.ts` import `effect/reactivity/Atom`" is the wrong test

Counted by `rg` over the UI `src` folders, the 113 vendored files left out:

- 54 files have a value import of `effect/reactivity/Atom`: 23 `.atoms.ts`, 15 `.screen.tsx`, 7 `.component.tsx`,
  1 `.hook.ts` and 8 with no ending (all under `internal/`). Thirty of the 31 outside `.atoms.ts` call a
  constructor (GridGallery's `Atom.make<…>(` included).
- 2 files have a type-only import: `review/src/internal/schema/props.ts` and `internal/atomContext.adapter.ts`.
- 17 non-atoms files name an `Atom.X` type. Components still need `Atom.Atom<A>` and `Atom.Writable` in their props
  after the move (`ReviewRegion`'s `RegionInput`).
- `effect/reactivity/AtomRegistry` is imported by 21 files, 6 of them outside atoms and runtime files:
  - `Form.ts`
  - `AddPerson.form.ts`
  - `People.screen.tsx`
  - `ItemEditor.screen.tsx`
  - `TableAssistant.screen.tsx`
  - `apps/…/lib/OfThisPage.rules.ts`
- `@effect/atom-react/ScopedAtom` builds 10 scoped atoms. Five are in components or `internal/*.tsx`
  (`TableSearch.component.tsx:28`, `ListTable.component.tsx:222`, `ReviewQueue.tsx:159`, `parts.tsx:118,491,715`,
  `WorkList.tsx:102`, `CellForms.tsx:46`). An import rule on `effect/reactivity/Atom` does not see them.
- Screens build atoms through helpers and never import `Atom` for it:
  - `perKey(` at `ReviewStep.screen.tsx:96-153` (6), `TableAssistant.screen.tsx:156-199` (7),
    `ResultStep.screen.tsx:178,181`, `ImportPage.screen.tsx:82`, `ItemsPage.screen.tsx:597`.
  - `optimisticWrite({` at `People.screen.tsx:119,133` and `ItemEditor.screen.tsx:276`.
  - The same applies to `ofMember`, `makeApiAtoms`, review's `kept()` and form's `formState`.
- So the rule as worded refuses legitimate type uses and misses atoms built through helpers.
- It also clashes with "a `.atoms.ts` exports atoms and writes only". The client's atoms files export atom
  factories, functions, types and schemas:
  - `Api.atoms.ts`: `perKey`, `makeApiAtoms`, `invalidate`, `apiNow`, `answerOf`.
  - `Member.atoms.ts`: `NotSentElsewhere`, `memberKey`.
  - `Model.atoms.ts`: `makeModelAtoms`.
  - `Optimistic.atoms.ts`: `optimisticWrite`.
  - `Tab.atoms.ts`: `lockOf`.
- `review/src/Kept.atoms.ts` exports one factory, `kept`. The form library's `Form.ts:511` (`formState`) builds
  `Atom.family`.
- These factories must import `Atom` with a value import, and must export functions. No kind lets them do both.
- Smallest correction: write the law as two rules.
  1. Outside `.atoms.ts` and `.runtime.ts`, `effect/reactivity/Atom` and `@effect/atom-react/ScopedAtom` are imported
     with `import type` only.
  2. Outside those files, no module-scope binding has a value whose type is an `Atom` or a scoped atom. The checker
     reads this, as `Promises.check.ts` already does through `internal/promiseTypes.ts`. Rule 2 also catches
     `perKey`, `optimisticWrite` and `kept`.
- Benjamin also has to name a home for atom factories: client, review, form.

### A3. `laws exports` refuses every wildcard in the kit, and the kit exports CSS and a test twin

- `Laws/Exports.check.ts:125-126` refuses any key or target containing `*`. It runs for the whole `@inventory/ui`
  package from its `check` script.
- The ui-packages brief of 2026-11-18 (`explorations/ideal-architecture/DECISIONS.md:233-243`) rejected "a wildcard
  export".
- The pattern-key decision keeps the 113 exact vendored keys and gives the kit's house files pattern keys, so the law
  refuses the package.
- The kit also exports:
  - `./theme.css` and `./utilities.css`. Two importers, including `@import "@inventory/ui/theme.css"` in
    `apps/inventory/src/web/index.css:5`.
  - `./StorageTwin` → `./test/support/Storage.twin.ts`. Eleven importers, all tests across four packages.
- Neither is a kind, so "one pattern key per kind" cannot export them.
- Smallest correction: the exports law refuses a wildcard only on targets under `src/components` and `src/hooks`.
  The decision lists the CSS and test keys as kept exact keys.

### A4. Test fixtures are exported today, one into an app's `src`

- `packages/catalog/web/package.json` exports `./CsvCorpus` and `./XlsxParityCases` from `./test/`. Both are read by
  `apps/inventory/cli/src/commands/Parity/Record.command.ts`.
- `packages/review` exports `./fixtures/*` → `./test/fixtures/*.ts`. These are read from the app's `src`:
  `apps/inventory/src/web/pages/ReviewGallery.screen.tsx:32` and `pages/gallery/JobsReview.screen.tsx:19,27`.
- `docs/standards/imports.md:89` (IM-6) uses that very import as its example.
- No kind covers a test fixture, and the decision says nothing about these keys.
- Smallest correction, one of:
  - a `fixture` kind with its own pattern key (`./*.fixture` → `./test/*.fixture.ts`);
  - a sentence that test-side keys stay exact.

### A5. The pattern-key law is hard-wired to `.ts` and to the domain and contract

- `Kinds.schema.ts:562-565`: `patternKey` returns `./src/*.${kind}.ts`. `Boundaries.check.ts:512` limits
  `keysAgainstKinds` to `["domain","contract"]`, and `:537` compares the target with that `.ts` string.
- So `"./*.screen": "./src/*.screen.tsx"` is neither checked nor accepted by the law.
- A kind whose files mix `.ts` and `.tsx` in one package cannot be opened by one key. Today no UI kind mixes them
  (counted: every `component` and `screen` file is `.tsx`, the rest are `.ts`). The grammar will create mixes,
  because `internal/format.tsx` (words plus JSX) and the `*.tsx` pieces must split.
- Research 03 of module-taxonomy proved pattern keys in six tools for `.ts` targets only.
- Each half is used today: exact `.tsx` targets (catalog-web's 14 screen keys), and nested pattern keys
  (`@inventory/catalog-domain/Import/events/ActCounted.event`). Their combination is not used anywhere and is
  unverified in TypeScript, Vite, vitest and `ReachableSources`. `ReachableSources` substitutes the `*` the same way
  (`apps/inventory/src/build/ReachableSources.service.ts:73-76,95`), so it probably resolves the combination.
- Smallest correction:
  - The registry row carries the extension, or `patternKey(kind, ext)` takes it.
  - Each kind has one extension per layer.
  - One experiment proves the combination: one key, `./*.screen` in access-web, tried in tsgo, the dev server,
    `vite build`, vitest, and `laws boundaries`, `laws imports` and `laws screens`.

### A6. The ref-callbacks law finds hook modules by exact export key

- `RefCallbacks.check.ts:161-169` (`hookModulesOf`) turns each exports entry whose target is `*.hook.ts` into the
  specifier `<name>/<key>`.
- Under `"./*.hook": "./src/*.hook.ts"` that specifier is the literal `@inventory/review/*.hook`, which no import
  matches.
- So a `use…` from a hook module is no longer taken for a hook, and its result in a `ref` is judged as a call:
  refused, or passed wrongly.
- Smallest correction: resolve hook modules by pattern, the way `importPathsCode.ts:153-171` (`exportedAs`) already
  does.

### A7. A foundation package for browser code cannot be made by `create-package` as it stands

- `CreatePackage.schema.ts:131`: `FoundationKind` is `modeling | primitive | testing | typing`. The package lands at
  `packages/foundation/<kind>/<name>` (`CreatePackage.rules.ts:162`).
- `hasScreens` is `false` for foundation (`CreatePackage.rules.ts:173-179`). The package then gets:
  - `tsconfig` `"types": ["node"]` and no `DOM` lib (`CreatePackage.data.ts:186,196`);
  - no `.oxlintrc.json`, so neither the atoms lint nor the web lint reads it.
- The browser helpers it must hold use DOM types: `window`, `Storage`, `IDBFactory`, `LockManager`, `HTMLElement`
  (`client/src/Storage.browser.ts`, `review/src/internal/browser.ts`, `Locks.browser.ts`).
- Its name would be `@beep/<name>` (`CreatePackage.rules.ts:149`), not the sketched `@inventory/browser`.
- `runs:check` reads browser code by folder (`Laws/internal/failuresCode.ts:59-65`): the app's `src/web`,
  `packages/*/web/src`, client, review and the ui kit. A new foundation package is outside that list, and so is
  `@inventory/form` today.
- rich-telemetry step 1 plans another new foundation package, `packages/foundation/observability`
  (`goals/rich-telemetry/PLAN.md:15`). Its step 6 plans "one browser runtime under hot reload" (`:20`). That is the
  same page runtime the shared-browser decision moves.
- What works:
  - `laws boundaries` lets every family import a `foundation` package (`Boundaries.check.ts:395`), the client
    (`web-kit`), the kit (`ui-system`) and the slices included.
  - A foundation package may import only foundation packages (`:388-402`: no branch for `a.family === "foundation"`
    but the `b.family === "foundation"` line).
  - The helpers and both page runtimes import only `effect` (read: `PageRuntime.browser.ts`, `PageRuntime.ts`,
    `Storage.browser.ts`, `Locks.browser.ts`, `File.browser.ts`, `review/internal/browser.ts`, `keptStore.ts`), so
    they fit.
  - The exception is `Chunk.browser.ts` and `Early.browser.ts`: they import `PageRuntime` and `Http.runtime`, and
    `Http` stays in the client.
- Smallest correction:
  - Add a foundation kind (`browser` or `platform`) to `create-package`, which gives that kind the DOM `tsconfig`, the
    web and atoms lint, and a `browserFolders` entry.
  - Settle with rich-telemetry which package holds the page runtime.

### A8. `internal/identity.ts` cannot survive "no exemption" under "the registry names no file by its path"

- `create-package` writes `src/internal/identity.ts` into every package (`CreatePackage.data.ts:375,408`;
  `docs/standards/new-packages.md:34`).
- The UI packages with one today: access-web, review and form.
- The internal decision left identity "not decided here". Once `Kinds.schema.ts:697` stops exempting `/internal/` for
  UI layers, `block-files` refuses each of these files. Naming the file by its path is barred by "The registry names
  no file by its path" (`Kinds.schema.ts:13-14`, goals/module-kinds-everywhere step 15).
- `place()` takes only the layer (`:696`). The kit (`ui-system`/`library`) and modeling (`foundation`/`library`) are
  both `library`, so "the kit takes endings, the other libraries are named for their module" needs the family as
  well.
- Smallest correction:
  - An `identity` kind (`<Pkg>.identity.ts`), held by every layer, which `create-package` writes.
  - `place` reads the family, so `ui-system` libraries are asked for an ending.

### A9. Two renames in the batch name the wrong kind, and one renames a file that is to be deleted

- `ui/src/internal/FontFamily.codec.ts:12` exports a function, `fontFamilyWithDefault`.
  `access/web/src/internal/Session.decode.ts:19` exports a function, `decodeSession`.
- Neither is a schema, and a `.value.ts` must export its stem (`BlockFiles.check.ts:645-666`). Both are `.rules.ts`,
  unless a value schema is written first with the function beside it.
- The batch renames the kit's `PageRuntime.ts` to `Page.runtime.ts`. The shared-browser decision deletes the kit's
  copy. Rename nothing that is to be deleted.

### A10. Four web `.state.ts` files, and one is no state machine

- The state decision names three shapes (Draft, Upload, ItemEditor). There are four files:
  - `catalog/web/src/Conversation.state.ts`;
  - `Draft.state.ts`, 45 exports;
  - `ItemEditor.state.ts`;
  - `Upload.state.ts`.
- `Conversation.state.ts` is a stored record of the assistant's conversation, not a machine. It holds:
  - `conversationKey` → `progressKey({...scope, screen: \`assistant:${table}\`})` (`:158-162`);
  - `readConversation` and `writeConversation` over `localStorage` (`:165-185`);
  - a version-1 decoder.
- It has no transitions and cannot take State, Message, Intent, initial and update.
- `Draft.state.ts` exports 45 names (`Side`, `Named`, `HeldBack`, `Waiting`, `Line` and more). These are read by name
  from `Notices.atoms.ts:32`, `Draft.atoms.ts:42-43`, `ReviewDraft.atoms.ts:73-74`, `ReviewStep.screen.tsx:45-46` and
  `internal/storedWaiting.ts:20`.
- "Exports State, Message, Intent, initial and update" does not say whether that list is exact or a minimum.
- The domain reads its own state files whole under `<Stem>State`, not `<Stem>`:
  - `import * as AllowanceState` (`usage/domain/src/Allowance/*.ts`);
  - `import * as ImportState` (catalog-domain tests).
- So `import * as Draft` breaks that pattern, and `Draft` is also the name of catalog-domain's module folder `Draft/`.
- Decision 7 says `.state.ts` means one thing in every layer, yet the domain's transitions live in `.transition.ts`.
  Putting `update` into the web's `.state.ts` gives the ending two contents.
- What I did not find:
  - Nothing refuses `import * as Draft from "./Draft.state.ts"`. The `roles` table that enforces namespace reads covers
    only `event` and `command` (`BlockFiles.check.ts:278-281`), and IM-1 to IM-8 forbid no namespace import of our own
    files.
  - Nothing enforces the namespace read either.
  - `Message` and `Intent` clash with no export of the domain, contract, kernel or client.
  - The vendored `components/message.tsx:73` exports a component `Message`, but a namespace read keeps them apart.
- Smallest correction:
  - The five names are the minimum.
  - Schemas the machine needs move to `values/`.
  - The namespace is `<Stem>State`, as the domain writes it.
  - `Conversation.state.ts` becomes `Conversation.value.ts` and `Conversation.browser.ts`, with its key literal kept.
  - A `state` row in `roles` is limited to the `web` layer.

### A11. The value row's checks run only in a domain or a contract

- `BlockFiles.check.ts:938` sets `declares = layer === "domain" || "contract"`. `named` (exports its stem) and
  `foldered` (`values/`) run only under `declares` (`:980-983`, `:999-1004`).
- So giving `value` to web, review and library passes their placement check, and nothing else of the row is read.
- `Notices/values/Notice.value.ts` fits `named`: `Notice` is a `S.TaggedUnion` const plus its namespace
  (`internal/notices.ts:21-44`), and for a value the law allows other names.
- "One schema a file" is a stronger rule, not written into the law. `internal/notices.ts` also exports `NoticesKept`
  (`:72`), a second schema and the stored form.
- The flat client and kit would need `src/values/`, a folder in a "flat" package.
- The client holds no `value` in the batch, so its schemas (`NotSentElsewhere` in `Member.atoms.ts`) take `.schema.ts`.
  That breaks "a schema goes to `.value.ts`".
- Review has 7 `.schema.ts` files, one of them the 900-line `ReviewRegion.schema.ts` with ~30 schemas. The batch says
  nothing about whether `schema` stays in review and library.

### A12. Paths the build and tooling name, which a move breaks in silence

- `apps/inventory/vite.config.ts:190`: `optimizeDeps.entries` names `../../packages/catalog/web/src/internal/reader.worker.ts`.
  - If the file moves, Vite skips the missing entry without a word. The comment above it explains why the entry
    exists: on a cold dev server the first file's upload "stopped before it was saved".
- `vite.config.ts:118`: `developmentPages` names `${web}/pages/GridGallery.screen.tsx`.
  - If it moves, the walk follows the data grid's page again, and 19 kB of its classes go back into every page's
    stylesheet (the comment at `:115-117`). Nothing fails.
- `packages/catalog/web/src/Upload.atoms.ts:253`: `new Worker(new URL("./internal/reader.worker.ts", import.meta.url), …)`.
  - The string is unchecked by tsgo. A missed edit compiles, and the upload fails at run time with "The reader's code
    did not load".
  - `test/ReaderWorker.test.ts:74` imports the path and would fail loudly, which is good.
  - The worker chunk's name changes (`reader.worker-*.js` → `Reader.main-*.js`). `docs/qa/QA.md:766,780,781,799`
    route `**/reader.worker*`.
- `.fallowrc.jsonc:31-33`: the cycle allowance names `apps/inventory/src/web/lib/Otlp.layer.ts` and `Telemetry.layer.ts`.
  Moving `lib/` makes fallow report the cycle.
- `apps/inventory/components.json` aliases `"components": "@/components"` and `"lib": "@/lib"`. Removing `lib/` and
  `components/` sends the next `shadcn add` in the app back into the old folders.
- `apps/inventory/index.html:22` loads `/src/web/web.main.tsx`. Its comment at `:17` names `src/web/lib/Actor.atoms.ts`.
  `ReachableSources`' entry is `${web}/web.main.tsx` (`vite.config.ts`), and `Promises.check.ts:101` names it.
  `web.main.tsx` must stay at `src/web/` and not go into `Shell/`.
- `FastRefresh.check.ts:47-53` (`screenFolders`) uses prefixes, so module folders are still read.
  `packages/foundation/ui-system/form/src/` is missing from it today (a gap that already exists).

### A13. The `main` row and the worker

- `Kinds.schema.ts:513-517`: `main` is "a process's entry: it wires the Layers and runs", held by ontology, tool and
  app, imported by everyone. The `web` layer must join, with an `elsewhere` sentence.
- The rename touches:
  - the `new URL` string;
  - `optimizeDeps` (A12);
  - the `runs:check` exception path (`Failures.check.ts:147`);
  - `docs/laws.md:141`;
  - `ReaderWorker.test.ts:74`;
  - QA.md.
- `fn-gen.json:100` names `ReaderWorker.test.ts` by path. That file does not move.

### A14. The compound law refuses the form layer's field components that forms steps 4 to 7 extend

- Counted exported component names that do not start with the file's stem:
  - `FormHook.component.tsx`: `TextField LongTextField ChoiceField SwitchField FormProblem`. These are TanStack Form's
    `fieldComponents`, read as `field.TextField`.
  - `PageHeader.component.tsx`: `LineSkeleton Views`.
  - `ProposedValue.component.tsx`: `SourceMark ProposedChip`.
  - `Skeletons.component.tsx`: seven.
  - `SignedIn.component.tsx`: `StalePage`.
- Renaming `FormHook`'s exports does not have to rename the keys of `fieldComponents`, but that has to be decided.
- The atoms lint's named exception (`.oxlintrc.atoms.jsonc`, the `@tanstack/react-form` message) and
  `docs/architecture.md:337` name `FormHook.component.tsx` by path.

### A15. "Every write is a write atom" changes run-time behaviour, and not all 13 are writes

- Functions that take a registry and are not writes:
  - `apiNow(registry): DateTime.Utc` (`Api.atoms.ts:152`), a read;
  - `onceSignedInKnown` and `settledBeforeOwnSwitch` (`Member.atoms.ts:196,339`) return Effects that other atoms
    compose.
- Writes that might be affected: the `Draft.atoms.ts`, `Notices.atoms.ts` and `ReviewDraft.atoms.ts` functions that
  write the person's kept decisions.
- A write atom (`Atom.fn`) is the registry's to dispose of when unmounted. `goals/atoms/PLAN.md:386` (fix 1) records
  the result: "An item's save was cut off when its row left the screen". `Optimistic.atoms.ts` had to be made
  uninterruptible.
- Turning a save into a write atom with no keep-alive can interrupt a save mid-flight.

---

## B. The questions, one by one

### 1. Pattern export keys for the UI packages

- **Exports law.** It refuses any wildcard in `@inventory/ui` (A3).
- **Boundaries law.**
  - It checks keys only in a domain or a contract, and expects a `.ts` target (A5).
  - `resolveExport` (`Boundaries.check.ts:474-509`) resolves a pattern for any package. `closedKind` asks only of
    context packages (`:720`), so the web layer's kinds are checked and the client, review and kit are not.
- **TypeScript, Vite, vitest.** Unproven for the combination (A5). The UI packages use `"moduleResolution":
  "bundler"` (`packages/catalog/web/tsconfig.json`). The kit's `paths` `"@inventory/ui/*": ["./src/*"]` shadows its
  exports inside the kit, so the kit's own type-check cannot catch a missing key there. That gap exists today.
- **The domain today.** `"./*.event": "./src/*.event.ts"` and so on, 14 keys plus `./package.json` in catalog-domain.
- **What differs for `.tsx`.** Only the target's extension, and the law's string.
- **The registry.** `exportedBy` must name `web`, `review`, `library` (and `client`) on every kind they open, and
  `keysAgainstKinds` must run for them.
- **What each package must open,** from what other packages import today (`rg` of import specifiers):

  | Package | Kinds it must open |
  | --- | --- |
  | catalog-web | `screen`; `component` (the 7 screens that become components; app imports ItemEditor, TableAssistant, PastImports, ImportDecisions, KeptNotices); `atoms` (Imports 17, Upload, LazyScreen); `runtime` (Catalog); `data` (Keys); `rules` (ImportReview, ImportWords, ItemText, CellDrafts, AnsweredByWords, Route); `state` (Conversation, UploadMachine); `value` (TableViewState); whatever the spreadsheet reader becomes (9 + 2 + 2 importers, apps/inventory tests and own tests); and a fixture key (A4) |
  | access-web | `runtime`, `atoms`, `screen`, `component` (AuditEvents), `form` (AddPerson) |
  | review | `component`, `value` or `schema` (ReviewTypes 44, ReviewDecision, SavedProgress), `data`, `rules` (ReviewDraft 29), `hook`, `atoms`, fixtures |
  | client | `runtime`, `browser`, `rules`, `atoms` |
  | kit | `component`, `atoms`, `rules`, `browser`, plus exact CSS and twin keys |
  | form | its own ending for `Form.ts`, and `component` |

### 2. Flat compounds and fast refresh

- `.oxlintrc.fast-refresh.jsonc` runs `react/only-export-components` as an error with default options. Under that
  rule:
  - a `.tsx` file may export several components, and type exports are ignored;
  - `.ts` files are not read, so `RegionScope` in an `.atoms.ts` is fine;
  - a constant beside a component is refused (`allowConstantExport` is unset; it is `true` only in the warning profile,
    `.oxlintrc.web.jsonc`).
- So flat compounds pass, and a component plus a props type passes.
- The ledger holds 17 files and 50 places today. Every one is a non-component export that the grammar moves out:
  - atoms: `readAgainWhenBack`, `shownRows`, `itemColumns`, `keptColumns`, `assistantOf`, `chosenView`, `pageRegistry`,
    `gridAtom`, `pastImportColumnsShortAtom`;
  - columns and captions: data or atoms;
  - words: `importWords`, `reviewStepWords` (to `data` and `rules`);
  - `useTableView` and `useTheme` (to `.hook.ts`);
  - `someColumns`, `regionLayout`, `codeFace`, `longValue`.
- Done whole, the grammar takes the fast-refresh ledger to 0.
- It adds nothing, as long as no new `.component.tsx` exports a constant. The ledger refuses a split file that keeps a
  place (A1).
- `screenFolders` misses `@inventory/form` and the new browser package. The new package needs no entry if it holds no
  `.tsx`.

### 3. Who needs `effect/reactivity/Atom`

The counts are in A2. The rule must be "a type import only outside atoms and runtime files, and no module-scope atom
value outside them, read by type". The law then reads like this:

> "A file that is not `.atoms.ts` or `.runtime.ts` imports `effect/reactivity/Atom` and `@effect/atom-react/ScopedAtom`
> with `import type` only, and binds no module-level value whose type is an Atom (read by TypeScript's checker)."

### 4. `import * as Draft from "./Draft.state.ts"`

Nothing refuses it (A10):

- the block-files `roles` cover only events and commands;
- the IM rules forbid no namespace import of our own files;
- the language-service `namespaceImportPackages` covers `effect`, `@effect/*` and `@beep/*` only.

`Message` and `Intent` clash with nothing in the domain or the contract. Recommend `<Stem>State` as the namespace name,
as the domain writes it.

### 5. `value` for UI shapes

- What fails if web, review and library hold `value`: the row's checks are not run outside domain and contract (A11),
  and `exportedBy` must widen.
- `Notice` fits "exports its stem".
- "One schema a file" is a new check.
- The flat packages gain a `values/` folder.
- `FontFamily.codec.ts` and `Session.decode.ts` are not values (A9).

### 6. `main` for the worker's entry

See A13 and A12. The rename breaks no URL if the `new URL` string is edited in the same commit. It breaks the
dev-server pre-bundling without a word. The test fails loudly. The Vite worker build (`worker: { format: "es" }`)
follows the new string.

### 7. Identity and storage: what a person's kept data depends on

No storage key, IndexedDB name, lock name or reactivity key is built from a file path or a module name. Every one is a
string literal:

| What | Where | Pinned by a test? |
| --- | --- | --- |
| `progress:v1:<org>:<member>:<screen>` | `review/src/SavedProgress.schema.ts:44-45` | yes |
| screens `upload` | `UploadStep.screen.tsx:360` | no literal test found |
| `import:<id>` | `ReviewDraft.atoms.ts:203` | |
| `import:<id>:waiting[:<tab>]`, `import:<id>:takenBack` | `Draft.atoms.ts:164-188,449` | yes |
| `notices:<tab>` | `Notices.atoms.ts:49,110` | yes |
| `assistant:<table>` | `Conversation.state.ts:162` | yes |
| IndexedDB `saved-progress` / `files` (the chosen file) | `SavedProgress.hook.ts:26-27` | no literal test found |
| `review-density` | `Density.atoms.ts:34` | yes |
| `theme` | `Theme.tsx:35`, also read by `apps/inventory/public/theme-init.js:9` | yes |
| `inventory:tab` (sessionStorage) | `Tab.atoms.ts:25` | yes |
| `inventory-tab:` / `inventory-taking:` locks | `Tab.atoms.ts:43,52` | |
| `inventory-kept:` claims | `Draft.atoms.ts:206` | no literal test found |
| `inventory:signed-in-changed` | `Session.atoms.ts:119` | no literal test found |
| `inventory:leaving-app` | `ui/src/Route.atoms.ts:63` | no literal test found |

- Identity strings are written by hand: `$ReviewId.create("SavedProgress")`, `"internal/ReviewText"`,
  `"internal/CountStart"`. So is the service key `"@inventory/catalog-web/Catalog.runtime/CatalogClient"`
  (`Catalog.runtime.ts:54`).
- None of them reaches stored data. Stored JSON is the encoded form, with no schema identifier in it.
- None changes when a file moves, unless someone "fixes" the string to match the new path.
- The real risks to the person's data:
  - **Silent loss through a changed encoded shape.** `SavedProgress.schema.ts:1-8` says a draft from an older
    version "reads as none, and the next write replaces it". The same goes for `NoticesKept`, `Conversation`
    (version 1) and `storedWaiting`'s `StoredSide`, `StoredLine` and `OlderClosed`. A "pure move" that changes a
    field, an Option's encoding or a tag (`Notice`'s `TakenUp` or `Removed`, `storedWaiting`'s `toTaggedUnion("kind")`)
    discards the person's kept decisions, held-back rows and notices on their next visit, with no error.
  - **A renamed key literal.** Changing `screen: "import"` to `"review"` to match a new folder, `tabSlot`, or `theme`
    orphans everything stored under the old key.
  - **A tab-identity move.** Moving `Tab.atoms.ts` and `Storage.browser.ts` into the foundation package must keep
    `inventory:tab` and the lock names byte for byte. Kept waiting decisions are keyed by the tab's id.
- Smallest guard, done before any move:
  - one test per stored schema that decodes a stored JSON fixture captured from today's `main`;
  - one `data` file or test that pins every key literal above.
  - Several of these keys and schemas have no test that pins them today.

### 8. The new foundation package

See A7:

- **Imports into it:** allowed from the client, the kit, review and the slices.
- **Its own imports:** only foundation packages. What it would hold needs only `effect`.
- **Its layer:** `library`. The registry must add `browser`, `runtime` and `hook` to library, as the batch says.
- **`create-package`:** cannot make it with a DOM `tsconfig` and the lints as it stands.
- **`runs:check`:** does not read it.

### 9. Documents to correct in the same pull requests

- **`docs/architecture.md`:**
  - `:399-409` (block-files "outside `internal/`");
  - `:447-458`, with the kinds table at `:458-472`: the web, client, review kit and library rows' counts and endings;
  - `:478-480` (`Upload.state.ts`, `Upload.atoms.ts` examples);
  - `:482-489` (values only in a domain and a contract);
  - `:491-503`. "Every other package keeps a key for each file it exports (`@inventory/client/Api`,
    `@inventory/ui/Theme`)" becomes false.
  - `:141`, `:186`, `:218`, `:260-288`: the screen paths, `internal/format.tsx`, `src/web/components/app/…` and
    `src/web/pages/ActivityPage.screen.tsx`.
  - `:334-340`, the layout tree: the kit's "shared screen pieces", form's `FormHook.component.tsx`, and a new line for
    the foundation package.
- **`docs/laws.md`:**
  - `:141` (the reader worker's path);
  - `:196-205` (block-files: "A file under `internal/`, a library's file named for its module … are not asked";
    values in a domain and a contract only; namespace reads for events and commands only);
  - the boundaries paragraph after it (pattern keys "a domain and a contract").
- **`docs/standards/imports.md`:**
  - IM-4 (`:70-72`, "A file the package does not export (`src/**/internal/`) is imported by its relative path");
  - IM-6 (`:88-90`, the `@inventory/review/fixtures/jobs` example);
  - IM-8 (`:113`, `@/lib/Api.runtime`).
- **`docs/standards/new-packages.md:34`:** `src/internal/identity.ts`.
- **`docs/standards/building-screens.md:20`:** `Theme.tsx`.
- **`docs/building.md:36-43`:** "UI in the web package (`ItemsPage.screen.tsx`). A read is an atom, made once at module
  level". The new home is `.atoms.ts`.
- **`docs/review-table.md:150`:** "atoms, made at module level beside the file's own atom".
- **`docs/kit.md`:**
  - `:18-32` (the table of pieces with `internal/SheetChooser.tsx`, `UploadStep.screen.tsx`, `Skeletons`' names);
  - `:194`, `:266`, `:312-327`, `:354`, `:363`, `:372`, `:395`, `:463-464`;
  - `:136`, `:203`, `:213`, `:327` ("at module level" in a screen).
- **`docs/ui.md`:** `:32`, `:44` (`internal/format.tsx`), `:45`, `:54`, `:62`.
- **Other docs:**
  - `docs/standards/errors.md:91,110`;
  - `docs/standards/working.md:29`;
  - `docs/patterns.md:432`;
  - `docs/qa/QA.md:766-799`;
  - `README.md:174`.
- **`CLAUDE.md`:**
  - "Use what exists before building" names `startUpload`, `uploadState`, `cancelUpload` and `useSavedProgress`.
    The names survive, but the atom-naming rule may rename a few.
  - "UI, in short" is unchanged in rule but names `importWords`.
- **`.claude/agents/frontend.md`:**
  - `:42-59` (`src/web/components/app`, `src/web/pages`, `internal/SheetChooser.tsx`, the screen list);
  - `:109-112` ("A read is an atom, made once at module level").
- **`.claude/agents/domain.md`:** `:231` and `:305-309` (`Draft.state.ts` names, `internal/storedWaiting.ts`,
  `Conversation.state.ts`, `Upload.state.ts`).
- **`.agents/skills/effect-first-development/references/observability-here.md`:** `:92` (`internal/protocol.ts`) and
  `:194`.
- **Lint and law messages:**
  - `.oxlintrc.atoms.jsonc`, the form exception message, names `FormHook.component.tsx`;
  - the `runs:check` sentence (`Failures.check.ts`) names `@inventory/client/PageRuntime`.
- **Frozen logs.** `DECISIONS.md` and the frozen packet logs keep their old paths, and that is correct.

### 10. Goals in flight that touch the same files

- **forms, steps 4-7, all `todo`** (`goals/forms/PLAN.md`):
  - Step 4 rewrites `SignIn.screen.tsx`.
  - Step 5 rewrites `internal/CellForms.tsx`, which is exempt in Defaults.
  - Step 6 moves `ItemEdit.form.ts` into catalog-web over `optimisticWrite` and deletes `formOf` from
    `ItemEditor.state.ts`. That collides with "ItemEditor becomes a component" and "ItemEditor.state.ts takes the
    five names".
  - Step 7 deletes the vendored `components/form.tsx`, so the "113 vendored files" become 112.
  - `FormHook`'s field components (A14) grow in steps 4 and 5.
- **promise-ledger, steps 4-6, `todo`:**
  - Step 4 is catalog-web: 19 files and 61 places, "the upload's atoms and worker first, then the screens' handlers".
  - Step 6 is `apps/inventory` `src`.
  - Both use path-keyed ledger lines. A split before these steps runs into A1.
- **test-services:** step 2 (client) is `doing`. Step 3 (catalog screens, TC-27, 29, 30) and step 4
  (`ui/src/Dates.ts:35`, which becomes `Dates.rules.ts`) are `todo`. Each step names lines by path.
- **package-quality-loop:** waves C to H are open: `@inventory/client` (C), `access-web` (D), `catalog-web` (E) and
  `apps/inventory` (H). Each walks a package whole and opens a pull request for it.
- **rich-telemetry, steps 1-7, `todo`:** step 1 is a new `packages/foundation/observability`. Step 2 renames span names
  ("outlier and duplicated names fixed"). Step 6 is "one browser runtime under hot reload". These collide with the
  shared browser package and the page runtime.
- **merge-conflicts:** open PR #306 moves the ledgers per package (A1), and PR #307 is the conflict census.
- **Done goals:** atoms (11 steps) and dual-everywhere (4 steps) are both `done`. No collision.

### 11. Other problems

- **Files that belong to the whole package.** "Every file falls into exactly one folder" leaves no place for them:
  catalog-web's `Catalog.runtime.ts`, `Catalog.data.ts`, `LazyScreen.atoms.ts`, and review's `ReviewRegion.*`. Is
  `src/` itself allowed?
- **Module folders listed in the package's `package.json`.** The app's one `package.json` covers `src/api`,
  `src/server` and `src/build` as well as `src/web`. The law must scope the list to `src/web`.
- **Some atom names cannot be read from the file.** Noun-read against verb-write cannot be told apart by the exported
  name alone, and the `Of` suffix is also used by plain functions (`formOf`, `progressOf`, `fileNameOf`,
  `answerOf`). Inside `.atoms.ts` the law can read: no `Atom` suffix, scoped atoms PascalCase ending `Scope`, and a
  keyed atom is a function named `…Of`. The noun or verb part is the review's.
- **The batch stretches some kinds past what their rows say.** `runtime` ("the context's atom runtime") would cover a
  `ManagedRuntime` holder. `hook` ("a function a framework calls back") would cover `use<X>` only. `value` ("one value
  object") would cover a UI props shape. Each needs an `elsewhere` sentence (decision 25e).
- **One decision does not match the code.** "A slice's component may read its slice's atoms and a kit component cannot:
  laws boundaries holds that by package already" is true: `Boundaries.check.ts:398` lets `ui-system` import only
  `ui-system` and the foundation.

---

## C. Counts

- 12 decisions read.
- UI `src` files named by path in laws or ledgers: 30 distinct in four ledgers, plus 18 exception paths in five laws.
- Fast-refresh ledger: 17 files, 50 places. The grammar can take it to 0.
- Atom module: 54 value imports, of which 31 are outside `.atoms.ts` and 30 of those build atoms. 2 type-only imports.
  17 non-atom files that need the types. 6 non-atom files that import `AtomRegistry`.
- 10 `ScopedAtom.make` calls, 5 of them outside atoms files.
- About 20 module-level atoms built in screens through `perKey` or `optimisticWrite`.
- 4 web `.state.ts` files, against the 3 the decision names.
- 5 component files whose exports break the flat-compound rule.
- 113 vendored kit files. Forms step 7 deletes one.
- Export keys that are no kind:
  - 3 test-fixture keys (catalog-web 2, review 1);
  - 2 CSS keys;
  - 1 test twin.
- Stored keys found: 14 literals, at least 5 with no test that pins them.
- Open PRs that touch the same ground: #306, #307.

---

## Needs Benjamin

Each ruling lists the options. The recommended one comes first.

1. **`internal/identity.ts` in a UI package.**
   - (Recommended) An `identity` kind (`<Pkg>.identity.ts`), held by every layer and written by `create-package`. It
     keeps "the registry names no file by its path".
   - Name the file as one exception: simpler, but it breaks step 15's rule.
2. **Where atom factories live** (`perKey`, `makeApiAtoms`, `optimisticWrite`, `kept`, `formState`).
   - (Recommended) A `.atoms.ts` may export functions that return atoms. The law reads atom values by type.
   - A separate `atomsKit` or `.rules.ts` kind for factories, with value imports of `Atom` allowed there.
3. **Export keys that are no kind** (CSS, `StorageTwin`, test fixtures).
   - (Recommended) They stay exact keys, and the exports law allows a wildcard only for `src/components` and
     `src/hooks`.
   - A `fixture` kind with its own pattern key, with CSS kept exact.
4. **The `.state.ts` export list.**
   - (Recommended) The five names are the minimum. The machine's schemas go to `values/`.
   - The list is exact, which splits `Draft.state.ts`'s 45 exports.
5. **`Conversation.state.ts`.**
   - (Recommended) It becomes `Conversation.value.ts` plus `Conversation.browser.ts`, with its key literal kept.
   - It stays a state file under an `elsewhere` sentence.
6. **The namespace for a state file.**
   - (Recommended) `<Stem>State`, as the domain writes it.
   - `<Stem>`, as decided, which clashes with the domain's `Draft/` module.
7. **The `schema` kind in review and library** (review's 7 `.schema.ts`, the 30 schemas in `ReviewRegion.schema.ts`).
   - (Recommended) `schema` stays for files holding several schemas. `value` is for one value object.
   - Everything moves to `values/`, one schema to a file.
8. **The foundation package for browser code.**
   - (Recommended) A new `FoundationKind` (`browser`) with a DOM `tsconfig`, the lints and a `browserFolders` entry. It
     holds the page runtime, which rich-telemetry step 6 then uses.
   - Fold it into rich-telemetry's `packages/foundation/observability`.
9. **Files that serve the whole package in a module-folder package** (`Catalog.runtime.ts`, `Catalog.data.ts`,
   `LazyScreen.atoms.ts`).
   - (Recommended) They are allowed at the `src` root.
   - A `Shared/` or `Package/` module folder.
10. **Defaults and other path-named exemptions when a file moves or splits.**
    - (Recommended) A standing rule: an exemption moves with its code under the same reason, and each move is listed in
      the pull request.
    - Ask afresh for each one.
11. **The order of work against goals in flight.**
    - (Recommended) The grammar waits for PR #306 and goes package by package, behind forms steps 4-7 and
      promise-ledger steps 4-6 in catalog-web and the app. Test-services step 2 finishes first.
    - The grammar goes first and the other goals rebase.

## Risks to stored data and the running app

- A changed encoded shape decodes as none, and the next write erases saved progress, kept rows, notices or
  conversations without a word.
- A renamed key literal orphans what is stored under the old key: progress screens, `theme`, `review-density`,
  `inventory:tab`, the lock names.
- A missed edit to the worker's `new URL` string breaks the upload at run time.
- A moved worker drops out of `optimizeDeps`, and on a cold dev server the first upload is lost again, with nothing
  failing.
- A moved `GridGallery.screen.tsx` puts 19 kB back into every page's CSS, again with nothing failing.
- Turning saves into write atoms can cut off a save when its component unmounts.
