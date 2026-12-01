---
type: History
title: "Step 8, the kit and the form package: both halves, file by file, and every ledger line that fell"
description: How the kit's house files took the endings of the batch, which files split and into what, which four hooks nothing called were deleted, which skeletons left the kit for catalog-web, the pattern keys that replaced the kit's exact keys, every ledger line that fell, the tests that pin what could have moved, what the build showed, and what was not checked, for the kit and then for the form package.
from: goals/ui-grammar
---

# The kit and the form package, 2026-12-01

Step 8's status cell in [PLAN.md](../PLAN.md) is left to the orchestrator. This file records both halves, on
`ui-grammar/step-8-kit`, cut from `main` at `d0fcae1c` (after pull request 465): the kit's first, then the form
package's (`packages/foundation/ui-system/form`), in its own section at the end.

## What was built

One commit for each working step, in the plan's order.

1. **The registry opens a library's kinds** (`754abb63`). `exportedBy` gains the layer `library` on component, atoms,
   rules, browser, data, hook, value and runtime. Benjamin's answer of 2026-11-30 ("a hook file also holds the React
   contexts its hooks read") is in the same commit: rule `holds` of `laws block-files` reads a context from syntax only
   (a `createContext` call, or a name taken apart from one call beside a `use<X>` name), and the hooks row's sentence
   says so, with a test proven by breaking the row once. The form package's builder need not redo this.
2. **The kit's finished files are read by kind** (`b0dd8198`). The exact keys of AgentRun, Code, NotSet, PageHeader,
   ReferenceLine, StatusPill, Views, ListTable, TableSearch, ProposedValue and ShellSlots went; their readers name the
   `.component` or `.atoms` path. AgentRun, Code, ReferenceLine and StatusPill declare their props types, and
   `statusWords` moved to `AgentRun.data.ts`.
3. **The endings of the batch** (`88757b8b`). `Dates.rules.ts`, `Json.rules.ts` (the defaults exemption follows it),
   `SaveFile.browser.ts`, `TextWidth.browser.ts`, `FontFamily.rules.ts` (from `internal/FontFamily.codec.ts`) and
   `ListSearch.rules.ts` (out of `internal/`, its private token schema and helpers named `SearchTokens`,
   `readSearchTokens` and `matchTokens`).
4. **The table search** (`4506ff02`). `makeBox` and the `Searched` type went to `TableSearch.runtime.ts`; `BoxScope`
   left the component for `TableSearch.atoms.ts`. The kit has no `src/internal/` any more.
5. **The content width** (`21890bd6`). `ContentWidth.atoms.ts` keeps the atoms; the widths went to
   `ContentWidth.data.ts`, `sidebarWasOpen` with its cookie schema to `ContentWidth.browser.ts`. `contentBelow` is
   `contentBelowOf`, keyed with `perKey`. `useContentBelow`, `useContentWidth` and `useIsNarrow` were deleted: rg
   found no caller in any source, test or document of the repository.
6. **The address** (`773e389a`). `Route.atoms.ts` keeps `address` and `location`; `Route.browser.ts` holds `navigate`,
   `leaveApp`, `linkTo` and the one list of followers, which the address atom joins through `followNavigate`;
   `Route.data.ts` holds `leavingApp`. The browser file never imports the atoms file. `useLocation` was deleted (no
   caller).
7. **The theme** (`bab27369`). `values/Theme.value.ts`, `Theme.atoms.ts` (reading and writing through `sharedStorage`
   of `@beep/browser/Storage.browser`, the bare word under `theme`), `Theme.component.tsx` (`ThemeProvider` with
   `ThemeProviderProps`) and `Theme.hook.ts` (`useTheme`, for the vendored toaster).
8. **Proposals** (`a1a9c741`). `values/ProposalSource.value.ts`, `values/SourceWords.value.ts`,
   `values/ProposalAttribution.value.ts`, `ProposalSource.data.ts` and `ProposalSource.rules.ts`.
   `ProposedValue.component.tsx` is a flat compound: `ProposedValueSource` and `ProposedValueChip`, with the three
   props types.
9. **The held list** (`80205f3f`). `makeList` with `optionsOf` and the `ListColumn` and `ListInput` types went to
   `ListTable.runtime.ts`, `ListScope` to `ListTable.atoms.ts`, the four numbers to `ListTable.data.ts`, and the
   heading and the cell became `ListTableCellHeader` and `ListTableCell` in `ListTableCell.component.tsx`.
10. **The skeletons** (`d038e582`). The kit's `TableSkeleton.component.tsx` (`TableSkeleton`, `TableSkeletonGrid`),
    `TableSkeleton.rules.ts` (`someColumns`, `loadingColumns`, `frameColumnOf`), `values/SkeletonColumn.value.ts`,
    `TablePageSkeleton.component.tsx` and `StepsSkeleton.component.tsx`. `ReviewSkeleton` and `UploadSkeleton` left the
    kit as catalog-web's `Review/ReviewStepSkeleton.component.tsx` and `Upload/UploadStepSkeleton.component.tsx`, each
    importing the kit alone; catalog-web lists the modules `Review` and `Upload`.

The kit's exports are now `./package.json`, the six pattern keys (`./*.component`, `./*.atoms`, `./*.rules`,
`./*.browser`, `./*.data`, `./*.hook`), the named exceptions `./StorageTwin`, `./theme.css` and `./utilities.css`, and
the vendored exact keys. Value and runtime files stay closed to other packages; the kit's tests read them by path.

## Where the build differs from the plan

- **Route's dynamic import in the app's session test** reads `Route.data` alone: `leavingApp` is the one name it uses.
  The plan named `Route.browser` too.
- **The held list's cells** are drawn by a `ListDrawing` (`header`, `cell`) that `ListTable.component.tsx` makes of
  `ListTableCellHeader` and `ListTableCell` and hands to `makeList` with the list's input; the cell takes its content,
  its hover words and a look (number, name, sentence, plain), not the column's meta: the meta's type is the vendored
  `DataTableColumnMeta`, and widening it would change a vendored file. The runtime draws nothing and imports only the
  cells' props types. (The first build drew them in the runtime with `React.createElement`, which rule `holds` cannot
  see in a `.ts` file; a review moved the drawing to the component.) `ListColumn` is declared in the runtime file and
  handed on as a type by the component, so its readers kept their line.
- **`TableSkeleton.rules.ts` exports `frameColumnOf`** beside the plan's two: the component reads a page's column for
  the frame through it, and `readColumn` and `writeColumn` stay private as the plan says.
- **`Theme.atoms.ts` exports the `Resolved` type** for `Theme.hook.ts`.

## Every ledger line that fell

Nothing was carried. The kit's ledgers before the step (at `d0fcae1c`) and after:

| Ledger | Before: files, places | After |
| --- | --- | --- |
| atom-builds | 4, 11 (ListTable 5, Theme 4, TableSearch.component 1, ContentWidth 1) | removed |
| atom-names | 1, 1 (contentBelow) | removed |
| block-files | 12, 18 (ContentWidth 6, Route 2, Dates, Json, ProposalSource, SaveFile, TextWidth, Theme, Skeletons and three `internal/` files 1 each) | removed |
| component-names | 2, 7 (Skeletons 5, ProposedValue 2) | removed |
| fast-refresh | 2, 4 (Theme 3, Skeletons 1) | removed |
| pattern-keys | 20, 20 | removed |
| props-types | 7, 11 (ProposedValue 3, Skeletons 3, AgentRun, Code, ReferenceLine, StatusPill, Theme 1 each) | removed |
| words | 3, 5 (ListSearch 3, ProposalSource 1, AgentRun 1) | removed |
| assertions, readonly | 29, 86 and 78, 1,129 (vendored files) | unchanged |
| unsafe-asserts | 1, 2 (`ListTable.component.tsx`, two reasons) | unchanged, same path and reasons |

The two catalog-web files hold no place under any law. No ledger of another package changed.

## What the tests pin

Each new test was proven by breaking the code once and seeing it fail:

- `ContentWidth.test.ts`: one atom per width from `contentBelowOf`, and its reading (fails with the keying taken out).
- `Route.test.ts` (unchanged): the address follows `navigate`; it fails once the atom keeps a follower list of its own.
  `Session.storedKeys.test.ts`'s mock of `Route.browser` is live: pointed at another file, 7 of its tests fail.
- `Theme.test.ts` (unchanged): writing JSON in place of the bare word fails four of its tests. `themeInit.test.ts` and
  `refusedStorage.test.ts` pass unchanged.
- `ListTable.test.ts` (new): each kind of cell's markup, classes and hover words as the old component drew them, the
  free column's width and which columns hide; it fails once the plain-text hover is dropped.
- `TableSkeleton.test.ts` (new) and catalog-web's `Review/ReviewStepSkeleton.test.ts` and
  `Upload/UploadStepSkeleton.test.ts` (new): every skeleton's markup on a desk (1440 pixels) and a phone (390), as the
  length and hash of what the old `Skeletons.component.tsx` drew with the same inputs (the upload's literally). Each
  fails once a box changes.

## What the build showed

`bun run build` passed (3 tasks). In `dist/client/assets`, the shell's chunk (`Workspace.component-*.js`) imports
statically only the entry, three shared chunks (`dropdown-menu`, `rotate-ccw-clock`, `route`) and three skeleton
chunks: `TablePageSkeleton.component`, `TableSkeleton.component` and `ReviewStepSkeleton.component` (1,834
bytes, importing the entry and `TableSkeleton.component` only). It names no screen chunk: no ImportPage, UploadStep or
ReviewStep. 'Import items' is in the shell's chunk, 'Rows of the file' and 'The review, loading' in
`ReviewStepSkeleton.component`, which the shell's chunk loads with it. The stylesheet holds the held list's cell
classes (`leading-snug`, `whitespace-normal`, `tabular-nums`, `font-semibold`) and the skeletons' (`min-h-40`,
`grid-cols-label-value`).

## What was not checked

- Nothing was seen on screen: no dev server was started (the orchestrator does the screen check the plan describes).
- The build of `main` was not compared chunk for chunk; the plan expected the skeletons' words in the entry chunk,
  and in this build the shell is a chunk of its own that holds or statically imports them.
- `bun run check` (the full loop check) was not run; `bun run check:changed` passed before every commit.

## The form package

Built in one commit (`de3af878`), as the plan's step 10 asks: the package's two files hand each other values, so a
half-split package does not type-check. The hooks row's change for the form's contexts was already in `754abb63`; it
was checked, not redone (`BlockFiles.test.ts` holds both the four names passing in a `.hook.ts` and the two contexts
refused beside no hook).

### Every file and where it went

| Before | After |
| --- | --- |
| `src/Form.ts` | `values/FormSentence.value.ts` (`FormSentence`); `values/Problems.value.ts` (`Problems`, `noProblems`, `saidOfForm`, `hasProblems`); `Form.rules.ts` (`plainSentence`, `boxPath`, `problemsOf`, `across`, `fieldCodec`, `filled`, `mappedFields`, `shownOn`, `putProblems`, and the types `Words`, `PathIssue`, `FieldProblem`, `Refused`, `Opening`, `Across`, `FormSpec`, `Pressable`, `Submission`, `ErrorsHolder`, `ProblemsKey`, `StateHolder`); `Form.runtime.ts` (the private `define`, `validationLogic` and `revalidate`, the type `FormDefinition`, the tagged error `Unreadable`); `Form.atoms.ts` (`formState` is now `formStateOf`) |
| `src/FormHook.component.tsx` | `Form.component.tsx` (`FormTextField`, `FormLongTextField`, `FormChoiceField`, `FormSwitchField`, `FormProblem`, `FormSubmitButton`, each with its `<Component>Props`, and the private `Said`, `useProblem` and `invalid`); `Form.hook.ts` (`fieldContext`, `formContext`, `useFieldContext`, `useFormContext`, a leaf); `FormApp.hook.ts` (`useAppForm`); `FormFocus.browser.ts` (`drawnIn`, `focusFirstMarked`, the type `FirstMarked`, the private WeakMap); `Form.atoms.ts` (`boxRefOf`, with the private `boxRef`); `Form.runtime.ts` (its `makeForms` merged into the one, with `openedOn`, `focusingOnRefusal` and `focusing` private). `withForm` is deleted: rg found no user. |
| `src/internal/errorMessage.ts` | `values/ErrorMessage.value.ts` (`ErrorMessage`, with the private `MessageError`); its two readers are `errorSentence` and `formSentence` in `Form.rules.ts` |
| `src/internal/NormalizedFieldProblem.ts` | `values/NormalizedFieldProblem.value.ts` (the class `NormalizedFieldProblem`, exported in place of `{ schema }`) |
| `src/internal/identity.ts` | stays |

The one `makeForms` returns the definition and `saving`, `opening`, `useForm` and `useSave`, as the hook side's did,
so its two callers (`packages/catalog/web/src/Forms.runtime.ts`, `packages/access/web/src/internal/forms.ts`) change
only their import line. TanStack's keys are unchanged (`fieldComponents: { TextField: FormTextField, … }`,
`formComponents: { FormProblem, SubmitButton: FormSubmitButton }`), so every `field.TextField` and
`form.SubmitButton` a screen draws keeps its line. The identifiers keep their bytes: `$FormId.create("Form")` in
the value, runtime and atoms files, `$FormId.create("FormHook")` in `ErrorMessage.value.ts`.

Imports run one way, with no cycle: `Form.hook.ts` imports nothing of the package; `Form.component.tsx` reads it,
`Form.atoms.ts` and `Form.rules.ts`; `FormApp.hook.ts` reads the component and the contexts; `Form.runtime.ts` reads
`FormApp.hook.ts`, `FormFocus.browser.ts`, the rules and the values. The contexts sit in a leaf, so
`createFormHook` never runs before the fields it is handed exist.

`package.json`: `./Form` and `./FormHook` went; the keys are `./package.json`, `./*.rules`, `./*.value`,
`./*.runtime`, `./*.atoms` and `./*.browser`. `@beep/browser` joins the dependencies (for `perKey`), one line of
`bun.lock`. The test `Encoded.types.test.ts` was written again by `bun run beep laws encoded --write`; it now reads
five schemas (`Unreadable`, `ErrorMessage`, `FormSentence`, `NormalizedFieldProblem`, `Problems`), since the two
exported value schemas declare their encoded side as `laws schema-types` asks.

### Importers

| Where | Files | Lines |
| --- | --- | --- |
| access-web `src` | 3 (`AddPerson.form.ts`, `SignIn.screen.tsx`, `internal/forms.ts`) | 5 |
| access-web `test` | 2 (`AddPerson.form.test.ts`, `SignIn.form.test.ts`) | 4 became 6 |
| catalog-web `src` | 6 (`Dimensions.form.ts`, `Forms.runtime.ts`, `ItemEdit.form.ts`, `ItemEditor.atoms.ts`, `Vendors.form.ts`, `internal/CellForms.tsx`, with `formState` to `formStateOf` at its one use) | 8 |
| catalog-web `test` | 5 (`CellFormsFocus.test.ts`, `Dimensions.form.test.ts`, `ItemEdit.form.test.ts`, `ItemEditor.test.ts`, `Vendors.form.test.ts`) | 7 |
| the package's own tests | 3 and the fixture | every key line, the two relative `internal/` lines, and the bound fields read by their new names |
| other | `.oxlintrc.atoms.jsonc` (the comment and the message), the package's `.oxlintrc.json` comment, the comment in `Laws/internal/uiPackages.ts` | 4 |

The app (`apps/inventory`) imports nothing of the package; `vite.config.ts` names its folder only, unchanged.

### Every ledger line that fell

Nothing was carried. The package's six ledgers before (at `d0fcae1c`) and after:

| Ledger | Before: files, places | After |
| --- | --- | --- |
| atom-builds | 2, 4 (`Form.ts` 3, `FormHook.component.tsx` 1) | removed |
| block-files | 4, 12 (`FormHook.component.tsx` 9, `Form.ts`, `internal/errorMessage.ts`, `internal/NormalizedFieldProblem.ts` 1 each) | removed |
| component-names | 1, 6 (`FormHook.component.tsx`) | removed |
| pattern-keys | 2, 2 (`./Form`, `./FormHook`) | removed |
| props-types | 1, 6 (`FormHook.component.tsx`) | removed |
| words | 1, 1 (`Form.ts`, `plainSentence`) | removed |

31 places in all. No ledger of another package changed. The laws block-files, atom-builds, atom-names,
component-names, pattern-keys, props-types, words, event-props, fast-refresh, module-folders, defaults, exports,
imports and boundaries all passed after the commit, and so did `bun run check:changed`.

### What the tests pin

- `Form.test.ts`: `formStateOf` answers one atom for each form, the same on every read, and another for another form.
  Proven by taking the `perKey` keying out once: the test failed.
- `FormHook.test.ts` (a new case): `boxRefOf` answers one atom and one ref function for each form, the same across
  draws, and another for another form; a box drawn in no form, and an unmounted one, move no focus. Proven by taking
  the keying out once (failed), and by changing the selector the ref looks for once (failed, while that half still
  drove a stand-in form element; the stand-in needed a type assertion, which `assertions:check` refuses, so that half
  was dropped and is left to the screen check).
- TanStack's keys: renaming `TextField` to another key in `FormApp.hook.ts` once failed access-web's type-check and 8
  of its tests.
- Everything else the package did is held by its existing 78 tests, which pass unchanged but for their import lines
  and the bound fields' names: the house rule for when a box shows its problem, a refusal on its box, focus on a
  refused Save and on a form opened on a refusal, the alert with its reference, the button's wait.

### What differs from the plan, and why

- **The exported value schemas declare their encoded side.** `ErrorMessage` and `NormalizedFieldProblem` were
  private; exported, `laws schema-types` asks each for its written-out `Encoded`, so `Encoded.types.test.ts` reads
  five schemas, not three.
- **`errorSentence` reads through a private decoder** (`sentenceOf`), so the rules file exports a function, not a
  decoder value.
- **`useForm`'s `problems` is required.** In a `.ts` file `laws defaults` counts a parameter default (the old `.tsx`
  was not counted). The first build matched an absent `problems` to `noProblems` where it was handed on, which is the
  same fallback written where the law does not count it; a review refused that. Each screen that opens a form fresh
  now says `problems: noProblems` (5 calls: `People.screen.tsx`, `SignIn.screen.tsx` twice, `CellForms.tsx` twice),
  so every form still opens with `noProblems` put on it, as before.
- **The order of the work done at import changed by one place, a checked exception**: `revalidateLogic(…)` now runs
  after `createFormHookContexts()` and `createFormHook(…)`, where it ran before them. Read in TanStack's source
  (`form-core/dist/esm/ValidationLogic.js`, `react-form/dist/esm/createFormHook.js`): `revalidateLogic` only returns a
  function over its two options, and the other two make two React contexts and a hook of their own; none reads
  another's result or any state they share. Restoring the order would need `revalidate` in a module imported before
  `FormApp.hook.ts`, a file of no kind that holds it, so it was left. A cold load of the dev server on a form screen is
  part of the screen check.
- **The history is this file**, `2026-12-01-step-8-the-kit-and-the-form.md`, which the kit's half began, not a second
  file named `2026-11-30-step-8-the-kit-and-the-form-package.md`: one step, one history.

### What the build showed

`bun run build` passed (3 tasks, 1 replayed). The form layer's code (its validator's vendor word `inventory-form`) is
in the entry chunk (`index-*.js`, 1,353 kB); the shell's chunk imports the same chunks as in the kit's half (the
entry, `dropdown-menu`, `rotate-ccw-clock`, `route`, `ReviewStepSkeleton.component`, `TablePageSkeleton.component`,
`TableSkeleton.component`) and no screen chunk. The stylesheet holds the bound box's class `max-md:h-11`. Whether the
entry chunk held the form layer before the step was not compared with a build of `main`.

### Fixes after review

Two reviewers read the build; what each finding came to:

- **Pattern keys, one row a package.** The registry opened the union of the two libraries' kinds for the layer, so
  the form package could have gained `./*.component` and the law would have passed it, against the decision that each
  package opens the kinds others read of it. `libraryOpens` in `Laws/internal/uiPackages.ts` now gives the kit and the
  form package a row each, and `laws pattern-keys` reads it before the layer's: a kind outside the package's row is
  refused, and the message names the row. `PatternKeys.test.ts` refuses the form package's `./*.component` and the
  kit's `./*.value`; proven by letting every kind of the layer pass once (the test failed).
- **The hooks row's two boundaries** are pinned in `BlockFiles.test.ts`: a name taken apart from a call passes only
  beside a `use<X>` name of the same destructuring, and names taken apart from an object written out are refused.
  Each proven by loosening the rule once (dropping the `use<X>` condition, then the call condition: each failed).
- **The architecture table's hooks row** says the contexts pass beside the hooks, as the law reads them.
- **Comments**: the review region's width comment names `ContentWidth.data`; the vendored-folder file
  `data-table-state.ts` (house-written, "not part of the upstream component") has its changed line rewrapped at 120
  with a local-change note.
- **Form atoms kept for the page's life.** `formStateOf` and `boxRefOf` are keyed by `perKey`, which holds each entry
  until reload, and the key is the TanStack form object, made anew each time a form opens: each cell edit in the
  review leaves one entry. The perKey decision of 2026-11-29 accepts entries never freed; nothing was changed. The
  heap after many cell edits is part of the screen check.

### What was not checked

- Nothing of the forms was seen on screen: no dev server was started. The screen check is the orchestrator's.
- Where a box drawn in a form sends focus (the ref's `querySelector` of the first `aria-invalid` box) has no unit test
  after the change, as said above; its code moved without a change.
- A cold load of the dev server, where an import cycle shows first, was not run; the import graph was read by hand.
- `bun run check` (the full loop check) was not run; `bun run check:changed` passed before the commit.

## The screen check, and the merge with main

Main was merged in at `65e1a984`. It had split the vendored data table's state into four more files that read
`@inventory/ui/Json`; each now reads `Json.rules` with a Local change note (`633e3129`).

Seen on screen on 2026-12-01, on a dev server of this branch merged with main (port 5177, a fresh local database,
signed in as Dana Whitfield, headless browser, 1400 px wide unless said):

- **Cold load, People first:** the page drew with 3 people and no console error.
- **Add a person:** Add with the email empty: "Give the email the person signed up with.", the box marked, focus in
  it. Typed `nobody@example-works.test`: "Nobody has signed up with nobody@example-works.test yet. …", the box marked,
  focus in it. Typed `elena@sample-supply.test`: the dialog closed, "Elena Sokolova added as editor", 4 rows.
- **Held list (People):** Name, Desc: Priya, Marcus, Elena, Dana. The name cell is semibold, each cell carries its
  hover words. At 390 px the table is gone and each person is a card.
- **Sidebar:** folded: cookie `sidebar_state=false`, still folded after a reload; opened: `sidebar_state=true`.
- **Theme:** "Switch to dark theme": the page went dark, `theme` stored as `dark`, still dark after a reload.
- **Loading pages, the API held 4 s:** Items ("Items, loading", its nine column names), Activity ("Values that
  imports changed, and who decided each, loading"), People ("People in the organization, loading") each drew their
  skeleton inside the shell; Import drew its Upload step at once.
- **Import:** "Use items_messy.csv" from `/import`, then Continue: Review, 24 Needs a decision, 21 Cannot import, 155
  Ready, 200 in all. "Other vendors" for one row, a value typed, Save: 23, 22, 155, still 200. At 700 px the review
  shows its narrow layout ("Decision 1 of 19") with no sideways scroll. "Import 155, skip 45", confirmed: Result,
  "Imported 155", "Not imported 45".
- **Items:** `/` put focus in "Search items"; typed oak: the address became `?search=oak`, kept after a reload with
  the box filled; Name, Desc added `&sort=name.desc` and the first row became "Oak Zip Ties (100)".
- **Item editor:** unit cost `abc` and quantity `12.5`, Save: both boxes marked with their sentences, focus in Unit
  cost. Then `1.50` and `1264`, Save: "Saved HFF-5962", the row reads $1.50 and 1,264 BX.

The console showed only the live-read WebSocket failures a plain Vite server always has (it runs no model Worker).

Not seen on screen: the sign-in and sign-up forms' refused save; the Dimensions cell form; a held list's sort on
Activity; the upload's own loading skeleton; the heap after many cell edits (the form atoms are now kept per form
for the life of the page, as the perKey decision allows); two tabs. After the sample upload finished on `/import` the
page stayed on Upload and listed the open import only after a reload; the code that decides this (`Upload.atoms.ts`,
which moves on only from `/`) is unchanged by this step but for its import lines, and it was not compared with main
on screen.
