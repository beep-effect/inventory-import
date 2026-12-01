---
type: History
title: "Step 8, the kit and the form package: the kit's half, file by file, and every ledger line that fell"
description: How the kit's house files took the endings of the batch, which files split and into what, which four hooks nothing called were deleted, which skeletons left the kit for catalog-web, the pattern keys that replaced the kit's exact keys, every ledger line that fell, the tests that pin what could have moved, what the build showed, and what was not checked. The form package's half is a later builder's.
from: goals/ui-grammar
---

# The kit and the form package, 2026-12-01

Step 8's status cell in [PLAN.md](../PLAN.md) is left to the orchestrator. This file records the kit's half, on
`ui-grammar/step-8-kit`, cut from `main` at `d0fcae1c` (after pull request 465). The form package's half
(`packages/foundation/ui-system/form`) is not built here; its builder adds its section below.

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
- **The held list's cells** are named by the runtime with `React.createElement(ListTableCell, …)`, the cell taking its
  content, its hover words and a look (number, name, sentence, plain), not through the column's meta: the meta's type
  is the vendored `DataTableColumnMeta`, and widening it would change a vendored file. catalog-web's
  `LazyScreen.atoms.ts` already makes elements this way. `ListColumn` is declared in the runtime file and handed on as a
  type by the component, so its readers kept their line and no import runs back from the runtime to the component.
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

Not built in this half. The hooks row's change for the form's contexts is done (commit `754abb63`).
