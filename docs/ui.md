---
type: Standard
title: "UI"
description: "The house style for screens of dense business tables: components, colour, type, buttons, tables, numbers, missing values, status words, the import's steps, layout by room, state as atoms, and writing for the person."
---

# UI

Moved here from `CLAUDE.md` word for word on 2026-11-26 (goals/focus-and-friction, step 4); `CLAUDE.md` keeps a line that links each section.

## UI

The house style for screens of dense business tables: quiet chrome, a hairline grid, numbers that line up, and colour
only where it means something.

- Components are in `packages/foundation/ui-system/ui/src/components` (`@inventory/ui`): our wrappers on ui-sdk
  (`@ui-sdk/react`), which handles focus, the keyboard and the top layer while the wrapper gives it the theme. Compose
  them; a screen imports them from `@inventory/ui/components/*`, never from `@ui-sdk/*`. Do not add another UI
  library. How a component is meant to be used is in ui-sdk's own docs, at the installed version:
  `node_modules/@ui-sdk/react/docs/llms.txt`, then the component's page (`docs/kit.md`, "Finding and adding a
  component").
  `bun run check` holds this: a raw `button`, `input`, `select`, `textarea`, `label` or table outside `ui/` fails, and so
  does a colour, size or restyle that does not come from the theme (`docs/kit.md`, "The two design lints").
- The [API reference](../goals/doc-site/SPEC.md) uses `effect/ui` in `apps/docs`. Its pages are prerendered, and
  CSS follows the reader's system theme. The React-specific component and atom rules apply to the inventory app.
- Colour comes from tokens in `packages/foundation/ui-system/ui/src/theme.css` (`bg-background`, `text-muted-foreground`, `bg-success
  text-success-foreground`, and so on). No hex values, no Tailwind palette colours like `text-red-500`. Both themes
  must work. Colour carries meaning only: status, errors, negatives. The filled button, the mark and the focus ring
  are the brand's forest green; ticks, links and progress are ink. Nothing decorative: no glow, gradient or
  decorative colour.
- Class names are in Tailwind's order, read from the theme (`sortTailwindcss` in `.oxfmtrc.json`, also inside `cn(...)`
  and `cva(...)`). `bun run beep laws format` refuses a class string out of order and `bun run format -- <files>` repairs
  it; the kit's wrappers in `packages/foundation/ui-system/ui/src/components` are left out of the sort (an override in
  `.oxfmtrc.json`).
- **Type** is IBM Plex Sans for text, names, quantities and money. Codes are set in a monospace face (JetBrains Mono)
  whose 0 and O, and 1, l and I, cannot be confused, and numbers keep plain figures that line up.
- **Red text is `text-destructive`.** `bg-danger text-danger-foreground` is the tinted pair for chips and cells;
  `text-danger` alone is the pale tint and unreadable as text.
- **One filled primary button per surface**, last in the top-right action group. Other actions are outline or ghost.
- **Tables** are the main surface: the workspace's frame already gives every page the full width (`Workspace.component.tsx`
  passes `fill` to `AppShell`), no card around the table, about 36px rows, no zebra, the record's name first in
  semibold. `Table` already draws the grid (hairline row and column lines, a 36px
  header row with grey labels): do not restyle `TableHead`.
- **Numbers** are right-aligned (tables set tabular figures; a total outside a table takes `tabular-nums`). Quantities
  carry their unit ("250.00 kg"), money is "$874.07", negatives are red, thousands separators via `Intl.NumberFormat`.
- **Missing values**: a missing required value is a red-tinted cell with the reason. A missing optional value is
  "Not set" in muted text. Never show "null", "N/A" or "-".
- **Status** is words plus colour, never colour alone: `StatusPill`, mapped once: Ready `info`, Needs a decision
  `warning`, Cannot import `danger`, Imported `success`, Already there `neutral`, Draft `outline`. The words are each set once: the review region's defaults (Needs you, Can't fix
  here, Ready, Left out, All, Already there, …) in `defaultReviewWords` (`packages/review/src/Region/ReviewWords.data.ts`), passed as
  `words` on the region, and the import's (Imported, Already there, Not imported, Taken back, All) in `importWords`
  (`packages/catalog/web/src/Import/ImportWords.data.ts`): change them there, and nowhere else. A value named `...Words` is
  such a table of constants and sits in a `.data.ts` file; a function that builds a sentence is named `...Sentence`
  and sits in a `.rules.ts` file; a type or a schema class named `...Words` is a table's shape and sits anywhere
  (`bun run beep laws words`).
- **An import reads as steps**, and the app's already does (`packages/catalog/web/src/Import/ImportPage.screen.tsx`): Upload, Match (our field
  on the left, the file's column on the right, required fields marked; headers are matched by name, ignoring case,
  spaces and punctuation, and the step opens by itself only when a required field found no column; Review waits
  until every required field has a column and names the ones left), Review (the views "Needs you N · Can't fix here
  N (when there are any) · Ready N · All N"), Confirm, a result with counts. Say the duplicate policy before the
  person commits.
- **AI output is a proposal.** It lands as Draft or Needs a decision, shows its reason, and the person confirms it.
  Show what the model did as past-tense lines ("Mapped 12 columns", "Flagged 3 rows").
- Every async view has four states: loading (skeleton), empty (what to do next), error (what happened and what to
  try), and data. Skeletons in the real boxes are in the kit's `TableSkeleton.component.tsx`, `TablePageSkeleton.component.tsx` and
  `StepsSkeleton.component.tsx`, a screen's own in a component file of the screen's module (`ReviewStepSkeleton`), but for the page header's (`PageHeaderSkeleton`, beside its parts in `@inventory/ui/PageHeader.component`) and the saved views'
  (`ViewsSkeleton`, beside `Views` in `@inventory/ui/Views.component`).
- **Codes in `font-mono`**: a record's code, a SKU, a part number, a barcode, a lot or serial, a document number,
  anything a person compares character by character, wherever a table or card shows it. In `ReviewRegion` that is
  `code: true` on the column; elsewhere wrap the value in `Code`. Names, descriptions, quantities and money stay in the text face.
- The kit's `TableCell` does not wrap. A column of sentences (a reason) takes `whitespace-normal min-w-72 max-w-md`
  and sits before the number columns; row buttons stay in reach with `data-sticky="end"` on the cell and its header
  (`table.tsx` draws the sticky edge; a collapsed table border does not stick). A plain helper is never named
  `useSomething`: the linter reads it as a hook.
- **The shell names the job**: `AppShell` `title` (in `App.component.tsx` and `Workspace.component.tsx`) and `<title>` in `index.html`.
  **The `h1` is the job** ("Review records"); the file name, row count and duplicate
  rule go in the grey line under it.
- **Title row**: `PageHeader`, a flat compound (`flex flex-wrap justify-between gap-4`): `PageHeaderContent` (the
  title block, `min-w-0 flex-1 basis-60`) holds `PageHeaderTitle` and `PageHeaderLine` (`loading` keeps its height),
  then `PageHeaderActions` (`flex flex-wrap gap-2`).
- **Decide a layout from the room the page has**, not the window: the atoms `isNarrow` and `contentBelowOf(px)` from
  `@inventory/ui/ContentWidth.atoms` (read with `useAtomValue`) already subtract the sidebar. A `md:` class or
  `useIsMobile()` in a page is wrong on a tablet with the sidebar open.
- **State is atoms** (`effect/reactivity`, read with `@effect/atom-react`; goals/atoms). A value a screen holds is
  `Atom.make`; one worked out from others is `Atom.readable` or `Atom.map`; state that belongs to one component on
  screen is a `ScopedAtom`; something outside (the window, a table's own store) is followed by an atom that
  subscribes and cleans up with `get.addFinalizer`; a value followed after the draw is `useAtomSubscribe` with one
  function for the component's life. `bun run check` refuses `useState`, `useReducer`, `useMemo`, `useCallback`,
  `useContext` and every effect hook in our own code, with no exception for effects, and refuses a `ref` that is not
  a DOM ref or a callback that stays the same across draws (`refs:check`). `useRef` is for a DOM node only. The
  vendored kit (`packages/foundation/ui-system/ui/src/components`, `packages/foundation/ui-system/ui/src/hooks`) keeps its own.
- **An atom is built in a `.atoms.ts` or a `.runtime.ts`**, never in a screen, a component or a hook, which read
  atoms and build none, and a keyed atom is made with `perKey`, which keeps every entry while the page is open
  (explorations/module-taxonomy, decisions of 2026-11-29 on where atoms are built, refined after the dry run, and on
  `perKey`, and of 2026-11-30 on tests and on a runtime file's registry functions): a factory that makes a kit of atoms, and a function or an Effect that works through the registry, go to
  the module's `.runtime.ts`; `Atom.family` is called only in the package that holds `perKey`. A test may build the
  atoms its case is handed. Check: `bun run beep laws atom-builds` reads the source of
  the UI packages and refuses a build outside those two files and `Atom.family` outside that package; review holds a
  build it cannot see, made through a helper of another file (`perKey`, `ofMember`, a kit's `query` or `write`).
- **An atom is named for what it is**, never for being one (explorations/module-taxonomy, decisions of 2026-11-29 on
  how an atom is named and on `perKey`): no `...Atom` suffix, since the file's ending says it; a read is a noun
  (`notices`), a write an imperative verb (`dismissNotice`); a keyed atom, made with `perKey`, ends in `Of`
  (`noticesOf(key)`), and a scoped one, made with `ScopedAtom.make`, in `Scope` (`RegionScope`). Check: `bun run beep laws atom-names` reads the exported names of every `.atoms.ts` file of the UI
  packages and refuses a name ending in `Atom`, a `perKey` or `Atom.family` export not ending in `Of` and a
  `ScopedAtom.make` export not ending in `Scope`; review holds what it cannot read: noun against verb, and a name
  ending in `Of` that is a plain function (`lockOf`).
- **A web state file is one machine, read whole** (explorations/module-taxonomy, decisions of 2026-11-29 and
  2026-11-30): a slice's web package keeps a screen's machine in `<Stem>.state.ts`, which exports `State`, `Message`,
  `Intent`, `initial` and `update`, the state's own cases and guards beside them, and every file reads it whole,
  tests too: `import * as DraftState from "./Draft.state.ts"`, then `DraftState.State`, `DraftState.update`, never
  `import { Draft } from "./Draft.state.ts"`. Check: `bun run beep laws block-files` (its
  rule `state`) refuses a missing name, a name picked out of the file, a namespace of another name, a name handed on
  by `export { … } from` and every name handed on flat by `export * from`, each hand-on counted as a named pick
  (decision of 2026-11-30, "a hand-on of a web state file counts as a named pick"); the UI packages have no exceptions.
  `update` returns the next state and its intents. The atoms run those intents after installing the state.
- **Saved views** ("All 30", "Needs attention 7") are ghost `Button size="sm"` with `aria-pressed`; the button draws the
  selected one (`bg-muted`), so pass no class for it.
- **Columns**: name, Status, Reason, then the file's columns, then Line. Reason text is ink; grey is for "Not set".
- **Counts mean what they sit on.** A total adds only like with like: money per currency, a quantity of one item in
  one unit, never quantities of different items ("138 each" of jars and labels). A tab's count is the rows its list
  shows, and a number shown in two places is the same in both.
- **A filter with no rows keeps the table**: its header and one `colSpan` row with a sentence and a link back to All.
- Write for the person doing the job: plain verbs, their nouns, no developer words. Say what will happen before a
  button does something that cannot be undone.
- Keyboard works, focus is visible, inputs have labels. Before building a screen with controls or a table, read
  `docs/patterns.md` section 8: nine rules, each from a point a real review screen lost in an audit. Before one that
  shows quantities, units or money, read `docs/glossary.md`: the trade words, each with the mistake an import makes.
- Benjamin points at UI with React Grab (dev only): a pasted block naming a component and file is him showing you
  exactly which element he means. Change that element, not one that looks similar.
