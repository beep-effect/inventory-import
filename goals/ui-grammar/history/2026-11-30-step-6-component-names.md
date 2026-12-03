---
type: History
title: "Step 6, component-names: a screen declares one component named for its stem; a component file's exports start with its stem"
description: "The component-names law built in step 6, what it reads (the .screen.tsx and .component.tsx of the UI packages' source, through the one finder: at the top of the module, and in a screen at every depth) and leaves out, the choices the decisions left to it, its first run's 64 places in 15 files by package with real examples, every place listed, what was proven by breaking it, and what was not checked."
from: goals/ui-grammar
---

# component-names, 2026-11-30

One law of step 6 ([PLAN.md](../PLAN.md), "Step 6, the laws in order"), on the branch
`ui-grammar/step-6-component-names`, cut from the step-6 stack (main with atom-names, pattern-keys, event-props,
props-types, words and block-files' `internal/` rule). `bun run component-names:check`, `bun run beep laws
component-names`, in `packages/tooling/tool/cli/src/commands/Laws/ComponentNames.check.ts` with its reading of one file
in `Laws/internal/componentNamesCode.ts`. The rules are Benjamin's, in explorations/module-taxonomy/decisions:
[a screen file holds one component](../../../explorations/module-taxonomy/decisions/2026-11-29-a-screen-file-holds-one-component.md),
[a house compound component is spelled flat](../../../explorations/module-taxonomy/decisions/2026-11-29-a-house-compound-component-is-spelled-flat.md),
[a lazyScreen constant is a second component](../../../explorations/module-taxonomy/decisions/2026-11-30-a-lazy-screen-constant-is-a-second-component.md),
[every capitalised function at the top of a UI .tsx is a component](../../../explorations/module-taxonomy/decisions/2026-11-30-every-capitalised-function-at-the-top-of-a-ui-tsx-is-a-component.md),
[a skeleton is held by its name, not a slot](../../../explorations/module-taxonomy/decisions/2026-11-30-a-skeleton-is-held-by-its-name-not-a-slot.md),
[the page header keeps its content part](../../../explorations/module-taxonomy/decisions/2026-11-30-the-page-header-keeps-its-content-part.md),
and the two answers to the questions the first form of this law left open:
[a component declared inside a screen's component is a second component](../../../explorations/module-taxonomy/decisions/2026-11-30-a-component-declared-inside-a-screens-component-is-a-second-component.md)
and [a screen's skeleton is a component file named for the screen](../../../explorations/module-taxonomy/decisions/2026-11-30-a-screens-skeleton-is-a-component-file-named-for-the-screen.md).

## What the law reads

Every `.screen.tsx` and `.component.tsx` git would commit in a UI package's `src/` and an app's `src/web/`
(`internal/uiPackages.ts`), `internal/` included. Left out: tests (`isTest`), the kit's vendored `src/components/` and
`src/hooks/`, every package that is not UI, and every `.tsx` of another ending (the app's `main.tsx`, `Theme.tsx`, the
review kit's `internal/*.tsx`): which ending a file takes is `laws block-files`', so this law reads only the two whose
names it holds. The components of a file are the one finder's (`internal/uiComponentsCode.ts`): at depth `top` for a
component file, and for a screen at depth `top` and at depth `any`, the second filtered in this law; the finder is not
changed, so props-types and event-props, which read it, find what they found.

- **A screen** declares one component, named for its stem. Every other component it declares at its top, exported or
  not, is a second one (`second`); a constant the screen draws as JSX (the finder's declared `value`: made with
  `lazyScreen(…)` or `React.lazy(…)`, or an alias such as `const Title = CardTitle`) is told apart (`constant`), and its
  sentence says to draw a component by its imported name and one loaded lazily through the `LazyScreen` of step 12. A screen whose one component is named otherwise, or
  that exports it under another name, is refused (`unnamed`), and so is a screen that declares no component
  (`missing`). When none is named for the stem, the screen's component is taken to be the first it exports (else its
  first), and every other one is a second: a screen of `n` components and none named for its stem holds `n` places.
- **A component declared inside a screen's function** is a second one too (`nested`): what the finder gives at depth
  `any` and not at the top, a function declaration, an arrow or function expression bound to a capitalised name,
  `memo(…)` or `forwardRef(…)` (around a function written in place, or, after review, around another component the
  screen draws: `memo(Inner)`, which the finder gives as a drawn `value` and this law keeps), at any depth and inside
  any function of the screen. Its sentence says it is made anew on
  every draw and names the file to move it to, `<Name>.component.tsx` in the screen's module. A constant of another
  value declared there and drawn as JSX (the finder's `value` at depth, a local alias such as
  `const Icon = open ? A : B`) is left out in this law: the lazy-constant ruling speaks of a constant at the top of the
  module only, so at depth only a declared function component counts.
- **A component file**: every component it exports, by the name it is declared under and each name it is exported
  under, is its stem or starts with it (`prefix`). One place a component, whichever of its names breaks first.
- The stem is the file's name before its ending, never its folder: `Notices/KeptNotices.component.tsx` is
  `KeptNotices`. "Starts with" is read as written (`Codex` starts with `Code`).
- A default export with no name (the finder's empty name) is refused in both kinds: it has no name to give.

## Choices the decisions left to the law

- **Depth.** The first form of the law read depth `top` alone and put the nested question to Benjamin; he answered
  that a component declared inside a screen's component is a second one, so a screen is now read at every depth. A
  component file is still read at depth `top`: its rule binds its exports, which are at the top. On 2026-11-30 depth
  `any` finds exactly what `top` finds in all 40 files read, so the answer moved no place: the law ran before and after
  at 15 files, each at its number. The vendored kit's `Comp` and `*Primitive` constants, which the props-types history
  left for this lane, stay out of every reading: the vendored folders are left out by path, and they are not screens.
- **What a component file may declare without exporting: anything.** The flat-compound decision binds "every component
  a `<Stem>.component.tsx` exports", so a private part is free (`Bar` in `Skeletons.component.tsx`, `ListBody` in
  `ListTable.component.tsx`, the app's `PageSkeleton`, `Crumbs`, `SessionNotice` and `WorkspaceFrame` in
  `Workspace.component.tsx`). The seven `lazyScreen` constants of the app's `App.component.tsx` (three: `Workspace`,
  and `ReviewGallery` and `GridGallery` inside an `Option`, drawn as `<ReviewGallery.value />`) and
  `Workspace.component.tsx` (four) are not exported, so they pass: the lazy ruling is about a screen. The finder sees
  only `Workspace` of App's three: a constant drawn through a member has no name drawn, so a screen that wrote
  `<Step.value />` would not be read either. Widening the finder is its own pull request.
- **A component exported under another name** is held by both names, the one it is declared under (what React's dev
  tools show, the decision's reason) and the one it leaves under. **A default export** passes by its declared name.
  **`memo` and `forwardRef`** are the finder's components under the `const`'s name. **A re-export** from another file
  is that file's component and is not read.
- **A skeleton** is held by its name alone: in a component file it is one of its exports and starts with the stem
  (`PageHeaderSkeleton`, `ViewsSkeleton`). A component's skeleton is `<Component>Skeleton` in that component's file; a
  screen's is its own `.component.tsx` in the screen's module, named for the screen (`ReviewStepSkeleton.component.tsx`
  exports `ReviewStepSkeleton`; Benjamin's answer). The law needs no new case for it: such a file's stem is the
  skeleton's name. What changed is the sentences: a name alone does not say whether a skeleton stands in for a
  component or a screen, so a skeleton's sentence gives both homes for the person to choose, unless the file's own
  names make it plain (`ItemsPageSkeleton` declared in `ItemsPage.screen.tsx` stands in for that screen, and its
  sentence sends it to `ItemsPageSkeleton.component.tsx`). The kit's `TablePageSkeleton`, `ReviewSkeleton`,
  `UploadSkeleton` and `StepsSkeleton` stand in for screens and stay in the ledger until they move at steps 8 and 12.
  In a screen a skeleton is a second component, like any other, at its top or inside its component. No screen holds one
  today. An unexported skeleton in a component
  file passes, as any private part does (`PageSkeleton` in `Workspace.component.tsx`, `CardsSkeleton` and
  `GridSkeleton` in `Skeletons.component.tsx`). No `data-slot` is read.
- **Not read**: a constant of another value declared inside a screen's function (above), a component bound there with
  `let` or `var` (the finder reads `const` only), a `memo(Inner)` the screen does not draw, anything declared inside a
  component file's functions, a class component (the finder counts none; none exists today), and whether a component file has a
  root named exactly for its stem. The decision's law sentence binds the
  exports' names; `Skeletons.component.tsx` and `FormHook.component.tsx` have no root of their stem's name, and
  each of their exports is already a ledger place.

## The ledgers: 64 places in 15 files

The first run on this branch found 64 places in 15 files: 50 in 11 screens and 14 in 4 component files. The critic
recounted 37 second components in 8 screens, 2 screens not named for their stem and 14 exports in 4 component files
(53), "and about 10 more" by the rulings. The rulings add 10: the five `lazyScreen` constants in two screens and the
five capitalised functions that return text (`EventDate`, `ConfirmedDate`, `DecisionDate`, `ActiveCell`,
`LotTrackedCell`), which put `AuditEvents`, `ImportDecisions` and `PastImports` among the screens. The one more is
`LinesOf` in `ReviewStep.screen.tsx` (line 636, a component that draws JSX): the design counted 8 beside `ReviewStep`
and this run counts 9.

| Package | Files | Places | Two of them |
| --- | --- | --- | --- |
| `packages/catalog/web` | 8 | 45 | `src/ItemsPage.screen.tsx` 21 (`TableMenus` at 86, `second`; `DataTableSortMenu` at 74, `constant`); `src/PastImports.screen.tsx` 2 (`PastImportsList`, `unnamed`; `ConfirmedDate`, `second`) |
| `packages/access/web` | 3 | 5 | `src/People.screen.tsx` 3 (`PeoplePage`, `unnamed`; `AddPersonDialog`, `second`); `src/SignIn.screen.tsx` 1 (`CreateOrganization`, `second`) |
| `packages/foundation/ui-system/ui` | 2 | 7 | `src/Skeletons.component.tsx` 5 (`TableSkeleton`, `prefix`); `src/ProposedValue.component.tsx` 2 (`SourceMark`, `ProposedChip`) |
| `packages/foundation/ui-system/form` | 1 | 6 | `src/FormHook.component.tsx` 6 (`TextField`, `SubmitButton`, `prefix`) |
| `apps/inventory` | 1 | 1 | `src/web/components/app/SignedIn.component.tsx` 1 (`StalePage`, `prefix`) |

Every place, by package and file:

- `packages/catalog/web`
  - `src/ImportDecisions.screen.tsx` 1: `DecisionDate`.
  - `src/ImportPage.screen.tsx` 4: `MatchStep`, `ReviewStep`, `ResultStep` (`constant`), `NotReadAgain`.
  - `src/ItemEditor.screen.tsx` 2: `FromTheFile`, `EditDialog`.
  - `src/ItemsPage.screen.tsx` 21: `DataTableSortMenu`, `DataTableFilterMenu` (`constant`), `TableMenus`, `SortHeader`,
    `SortHeaderEnd`, `EditHeader`, `EditCell`, `NameCell`, `SkuCell`, `UnitCostCell`, `QuantityCell`,
    `ReorderPointCell`, `ActiveCell`, `LotTrackedCell`, `TagsCell`, `FirstReceivedCell`, `DiscontinuedCell`,
    `DimensionsCell`, `VendorsCell`, `AddedCell`, `QuickFilters`.
  - `src/PastImports.screen.tsx` 2: `ConfirmedDate`; `PastImportsList` (`unnamed`).
  - `src/ResultStep.screen.tsx` 2: `Changed`, `ChangedList`.
  - `src/ReviewStep.screen.tsx` 9: `ReviewBody`, `AboveReview` (exported), `NotSavedYet`, `ReviewRefusals`,
    `LinesAsking`, `LinesOf`, `MatchTakeBacks`, `NotImportedYet`, `ReaderWarnings`.
  - `src/UploadStep.screen.tsx` 4: `UploadProgress`, `FileNotKeptLine`, `OpenImport`, `PastImports`.
- `packages/access/web`
  - `src/AuditEvents.screen.tsx` 1: `EventDate`.
  - `src/People.screen.tsx` 3: `AddPersonDialog`, `AddPersonFields`; `PeoplePage` (`unnamed`).
  - `src/SignIn.screen.tsx` 1: `CreateOrganization` (exported).
- `packages/foundation/ui-system/ui`
  - `src/ProposedValue.component.tsx` 2: `SourceMark`, `ProposedChip`.
  - `src/Skeletons.component.tsx` 5: `TableSkeleton`, `TablePageSkeleton`, `ReviewSkeleton`, `UploadSkeleton`,
    `StepsSkeleton`.
- `packages/foundation/ui-system/form`
  - `src/FormHook.component.tsx` 6: `TextField`, `LongTextField`, `ChoiceField`, `SwitchField`, `FormProblem`,
    `SubmitButton`.
- `apps/inventory`
  - `src/web/components/app/SignedIn.component.tsx` 1: `StalePage`.

The pilot passes: `PageHeader.component.tsx` (six exports, each starting with `PageHeader`, `PageHeaderContent` and
`PageHeaderSkeleton` among them), `Views.component.tsx` (`Views`, `ViewsSkeleton`) and
`Notices/KeptNotices.component.tsx` hold no place. The review kit's `ReviewRegion.component.tsx` passes too (its three
other components are not exported).

## What was proven

Each rule was broken once in the law's code, its test seen to fail, and the code restored: a second component in a
screen not refused; a drawn constant not told apart as `constant`; a screen's component not named for its stem passed; a
screen exported under another name passed; a screen with no component passed; a component file's exported-as name not
read; a component file's unexported component read; depth `any` read in a component file (the nested-function test
fails); the stem taken from
the whole path (the pilot's test fails among 15); `.tsx` files of other endings read; tests read (after a test with a
`__tests__/` and an app's `test/` folder was added, since the first form of the test passed without `isTest`); the
vendored folders read; a file outside a package's `src/` read (a case added after review, since the first form
of the test passed without that clause); the ledger not held against main; an unlisted file passed; and a sentence's words changed
(`Findings.test.ts` and the law's own test fail).

The follow-up that applied Benjamin's two answers was proven the same way: nested components not read in a screen
(the function, arrow, `memo`, `forwardRef` and nested-skeleton cases fail); the finder's `value` at depth not left out
(the local alias case fails); a `memo(Inner)` drawn inside the screen's component left out with the aliases (its case,
added after review, fails); the reach narrowed to the screen's one component (the case of a component inside a
lower-case helper, added after review, fails); the top's components not told apart from the nested ones (eight screen tests fail);
nested components read in a component file (its case fails); a skeleton named for its screen given both homes (the
sentences' test fails); and the finder taking a lower-case name as a component (the two lower-case helper cases fail;
the finder was restored at once, and this pull request does not change it).

Other laws: the finder, the UI sources and every other law's code are untouched, so no other law's findings move. Run
before and after the follow-up: `component-names:check` 15 files each at its number, `props-types:check` 36 files,
`event-props:check` 1 file and `block-files:check` 96 files, the same each time. The same four counts after the review's fix (`memo(Inner)` kept at depth): no screen holds one today.

## Not checked

- No screen changes, so nothing was looked at on screen.
- The law takes no file arguments, so no edit hook answers it at once; it runs in `bun run check` as the other
  ledgered laws do, and in CI's step that runs the ledgered laws against the last passing push.
- Whether the law could tell from the module's own files that a skeleton stands in for a screen (a `<Name>.screen.tsx`
  beside it): it does not look, so beyond a skeleton named for the screen it sits in, its sentence gives both homes.
