---
type: Guide
title: The review region
description: How to wire ReviewRegion, the Review step of an import, to real rows and a pure check in minutes.
tags: [ui, components, import, review]
---

# The review region

`ReviewRegion` (`@inventory/review` (`packages/review`)) is the Review step of an import as one region that fills the screen and
never scrolls the page: the title and one line, then one card holding a toolbar (the search at the left, then Undo and
Redo and the icon buttons for columns, filter, row height, the download of the rows not imported and the activity, at
fixed places; the views "Needs you 42 · Can't fix here 3 · Ready 133 · All 178" as a button group and one button at the
far right, "Import 133, skip 45"), a work list
of the problem kinds beside the table, the rows with each problem and a button that says what it will do about it, and a
footer with what will not be imported and how many decisions are left. It is built only from `@inventory/ui` parts
(`sticky-table`, `data-table` headers, `Button` variants) and passes both design lints. It holds no product words and
fetches nothing: you give it rows and it gives you back what to write. See it at `/gallery/review` while `bun run dev`
runs (states in the grid icon, top right; "Records with a parent", `?state=parent`, is a page of jobs with the region
for the questions on their lines; "One line, several records", `?state=months`, is a file with a count per month, each
month its own row of the region, labelled "3 · Feb").

## What you pass

| Prop | What it is |
| --- | --- |
| `title`, `noun` | Required. The `h1` ("Review items_messy.csv") and what a row is called, `["record", "records"]`, for the button |
| `columns` | Our fields in order. The first is the record's own column, pinned when the table scrolls sideways. `size`: `"Fit"` (the default: as wide as its longest value and its header, measured from the rows in view, never cut; a code, a unit, a price, a short choice) or `"Fill"` (shares what is left and ends in an ellipsis, the whole text in a hover card; a name, a description). `width` is the least width (a `Fill` column's default is 160). `priority`: short of room the lowest `Fit` column moves into the row's detail first (higher stays longer; `core` counts as 1, others 0; ties go from the right). `unit` is a second header line ("$", "days"). `align: "right"` for numbers, `under` to show it under the name when it gives way, `hidden` to start it hidden (the Columns menu shows it), `facet` for a filter by its values, `search` to search it with the name, `context` for the phone card's one line, `code` for an identifier compared character by character (a SKU, part number, barcode, lot or serial: set in the monospace face), `match` to say which file column fed it, `display` for how a value is shown when not as the file has it (money: "1.2" as "$1.20"; only what is drawn changes, the edit, the checks and the result keep the file's text) |
| `rows` | One per file line, or one per record when a line holds several (`id` its own, `line` shared, `label` "8 · Feb" for the region's sentences: [patterns](patterns.md) section 16): `{ id, line, label?, cells: { [columnId]: text }, problem?, applied?, stored? }`. `label` names the row in "Leave row 8 · Feb out", "Keep row 8 · Feb", the "row 8 · Feb" link and the download; the Row column keeps `line`. Cells are already formatted text. A row with no `problem` is ready. `stored: true` is a record already in the system: it counts apart (Already there), shows under All with its tag, and offers nothing, not even "Leave out" |
| `problemKinds` | An atom of `{ id, label, tone, help?, fixable? }`, in the order the work list shows them: the tag in the Problem column, three words at most. `Decision` is amber, `Blocker` is red. `help` is one line under the kind's heading. `fixable: false` is a kind nothing on this screen can settle (the item it names is not in the system yet): its rows are counted under Can't fix here, offer no answer and never hold the import back |
| `problem` | `{ kind, reason?, column?, ask?, note?, fix?, rivals?, choices? }`: `kind` is a `problemKinds` id; `reason` is the row's sentence, naming the column and the value ("Code is empty."), shown on every row whatever its kind, a fix or none, and in `result.held` and the download (without it the kind's `help`, then its label, stand in); `column` the cell it is in, `note` a few words beside the tag ("row 31") |
| `problem.fix` | A proposal: `{ column, to, by?: "Rule" \| "Model", kind, group?, label?, reason?, confidence, why: { basis, detail?, alternatives? } }` (`confidence` is an `Option` the caller always gives: `O.some("High")`, or `O.none()` when nothing rated it). Shown struck-old, green new value, button "Use pcs". `by` names who prepared it ("Rule", a sparkle for a model); left out, the change is called a suggestion and names nobody. `reason` is what is wrong with the value, the row's sentence while the fix waits (a rule's lossless fix has no `problem` of its own). Same `group` on identical changes gives a heading above those rows with "Use pcs for 9". `confidence: "Low"` makes it a question: the person picks `to` or one of `why.alternatives`, and there is no accept for the group |
| `fix.label` | What a group's heading and button call the change when its rows end in different values: one reading of a column, `label: "a decimal point"` for 1,5 → 1.5 and 2,25 → 2.25. The heading reads "1,5 (1) · 2,25 (1) → a decimal point" and the button "Use a decimal point for the 2 ticked"; each row still shows its own old and new value, and an accept gives each row its own `to` |
| `problem.choices` | A pick with no default: `[{ value, label, note?, suggested? }]`, with a `column` and no `fix`. Equal outline buttons, nothing proposed in the cell; one choice is its own button, several open from one (`problem.ask`, or "Choose"). A pick is the person's own value for `column` (your `recheck` sees it) and the row then says "Chosen". `suggested: true` with the reason in `note` reads "40 L, as 6 of 7 lines say (suggested)": said in words only, never picked for the person, never the filled button |
| `problem.rivals` | Ids of rows that cannot all go in (the same code). The row gets "Keep row 5" and a "row 56" link that shows the two side by side. A keep is the kept row's decision alone: nothing is written on a rival. A rival nobody kept or gave a value (typed, or picked from its choices: a pick is the person's own value) is then left out by rule, counted under Left out with the reason "Row 5 was kept, so this row is left out." in the Left out view's Reason column and no "Put back": it offers "see row 5" and the question's own typing button, and a value typed there makes it its own row again; the toast counts them ("Row kept, 2 other rows left out"). A rival someone kept or gave a value keeps its decision, and it and the kept row both wait, the kept row's question then naming only the rivals that still contend. A rival whose own row shows another problem first, with no `rivals` on it, is left out by the keep all the same. Take the keep back, or leave the kept row out, and each rival reads from its own decision again. A kept row reads "Kept" only while a row is left out for it: once every rival has its own value, or was left out by the person, it reads Ready like any other row |
| `row.leftOut` | Your own word that your rule leaves the row out, as the sentence that says why: where your rows are derived again from the decisions after every press (as the import's are, by `review`), a rival of a kept row arrives with no `problem`, so say it here. The row counts under Left out, shows the sentence in the Reason column of the Left out view (a row the person left out reads "You left this row out." there) and offers no "Put back". A row the person left out and puts back while its rival is kept stays out by the rule, and the message says so with this sentence ("Row 133 stays out. Row 6 was kept, so this row is left out."). Give it a `problem` whose `rivals` is the kept row, with the `column` the two share and its `ask`, and it offers "see row N" and that typing button; the problem is not asked or counted (`RowView.rival` holds it) |
| `row.applied` | Lossless rule fixes already made (a spelling). Shown with a check and "Auto-fixed"; the "17 auto-fixed" chip lists them by group, each with Undo |
| `recheck` | Your pure check of one row, run after the person types a value. Return a `Problem` or `undefined` |
| `onImport(result)` | `result.ready` (id, line, final cells) is what to write; `result.held` has a reason per row |
| `summary`, `activity` | Extra past-tense chips, and the Activity drawer: steps tagged Read, Rule or Model, what it was allowed, facts |
| `state`, `onMatchColumn`, `emptyAction`, `importing` | `"loading" \| "error" \| "ready"`; a column the file did not answer |
| `readOnly` | An atom of a boolean: true while the person may look but not decide. The region's buttons, its keys and the width of its answers follow it |
| `ruleFixes` | An atom of `"Propose"` (the default) or `"Apply"`: see "Asking first" below |
| `embedded` | Inside a page with its own heading, counts and import button: the title is an `h2`, the toolbar keeps Undo and Redo, and the region shows neither its own tally nor its import button, so `onImport` is never called. See "When records have a parent" |
| `words` | An atom of the task's own words for the tabs and the statuses, each set once and used on every tab, tag, count, sentence and downloaded file; what is left out keeps its default (`defaultReviewWords` in `packages/review/src/Region/ReviewWords.data.ts`). The tabs: `needs` (Needs you), `cannot` (Can't fix here), `ready`, `out` (Left out), `all`; a row's tag: `stored` (Already there), `auto` (Auto-fixed), `accepted`, `kept`, `edited`, `chosen`; and `nothingNew` ("Nothing new: this file is already in") and `nothingToImport` ("Nothing here can be imported") in place of the import button. `{ needs: "Waiting on you" }`. The table's caption follows them |
| `totals` | `[{ label, value }]`: the sums that matter, worked out by you from the rows you will import ("Purchase $3,771.18"), shown in the footer. Never add different units or currencies in one |
| `rowAction` | An atom of `Option<(row) => ({ label, onSelect }) \| undefined>` (none while there is no such answer): one more answer on a row that needs the person, for rows with a parent ("Leave job J-2044 out"). Each such row keeps its own answers, under a group heading too (no ticks there; the heading's button then says "for all 3"): its fix, pick or typing, then "Other answers" with typing a value beside a fix, "Leave row 8 out" and yours, each in full; a phone card lists them as buttons. Return `undefined` for a row it does not fit. The widths of the table's answers are worked out from it, so it is an atom like the rows: `Atom.make(O.some(fn))` at module level, or a derived atom when it reads the page's state |
| `decisions` | The person's decisions with their undo and redo, as the caller's own atom (`Atom.Atom<ReviewState>`). The region reads it and never writes it: after every press it hands the decisions as they stand to `keepState` (`saved(state)` is the plain data), and whoever keeps them writes them where `decisions` reads; a caller's own writable atom is given as both. Start it with `proposing(rows)` (the rules' fixes as proposals), `emptyState`, or `restored(saved)` for decisions kept as plain data (a new history). A caller whose server records each step gives the region `history` as well, and Undo and Redo come from there, after a refresh too |
| `keepState` | Where the decisions go after every press, an undo and a redo too (`Atom.Writable<unknown, ReviewState>`): the caller's own `decisions` atom, or a write that saves them |
| `keepAct` | Optional. Where each press that changed something goes as one act (`Act`): a `row` act with its step, the row and the row's whole decision, or a `group` act with its step, its rows split by the exact patch each got, and their count. Undo and redo hand on no act |

## From the spreadsheet reader to the review

`readSpreadsheet({ file })` (`packages/catalog/web/src/Reading/Spreadsheet.rules.ts`, pattern 7) returns a `SpreadsheetTable`: columns with the
header as found, rows with the row number the person sees in Excel, and notes. The review takes it from there:

```tsx
import type { SpreadsheetTable } from "../../domain/Spreadsheet.ts"
import { Activity } from "@inventory/review/Region/values/Activity.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import * as R from "effect/Record"

const headers = { name: "Name", unit: "UOM", qty: "Qty on hand" } // our field id -> the file's header

export const toReviewRows = (table: SpreadsheetTable): ReadonlyArray<ReviewRow> =>
  table.rows.map((row) => {
    const cells = R.map(headers, (header) => {
      const cell = row.cells[table.columns.findIndex((column) => column.label === header)]
      return cell === undefined ? "" : (cell.shown ?? cell.text)
    })
    const problem = check(cells) // your pure rule, below
    return ReviewRow.make({
      id: `row-${row.rowNumber}`,
      line: row.rowNumber,
      cells,
      ...(problem === undefined ? {} : { problem })
    })
  })

// The reader's notes are sentences, so they go in the Activity drawer, not in a chip.
export const toActivity = (table: SpreadsheetTable): Activity =>
  Activity.make({
    steps: table.notes.map((note, index) => ({ id: String(index), by: "Read" as const, label: note.message })),
    allowed: ["Read the uploaded file"],
    facts: [{ label: "File", value: table.fileName }]
  })
```

What you hand the region (a row, a column, a problem kind, a problem, a fix, the activity) is built with its schema's
`make`, which checks it: `ReviewRow.make({...})`. The parts inside may be plain objects, so one `make` on the outside
is enough. A row id or a column id is 1 to 64 characters.

`line` is Excel's row number, so the Row column and every "row 56" match what the person sees in the file. A header the
file does not have is a `match: { state: "Unmatched", candidates }` on that column (below), not a guess. Then
`<ReviewRegion rows={toReviewRows(table)} activity={toActivity(table)} summary={[`${table.rows.length} rows read`]} …
/>`. 

## Wiring it to a pure review function

```tsx
import { AppShell } from "@/Shell/AppShell.component"
import { ReviewRegion } from "@inventory/review/Region/ReviewRegion.component"
import { Problem } from "@inventory/review/Region/values/Problem.value"
import { ProblemKind } from "@inventory/review/Region/values/ProblemKind.value"
import { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"
import * as R from "effect/Record"

const columns: ReadonlyArray<ReviewColumn> = [
  ReviewColumn.make({ id: "name", label: "Name", width: 220, core: true }),
  ReviewColumn.make({ id: "unit", label: "Unit", width: 150, core: true }),
  ReviewColumn.make({ id: "qty", label: "On hand", width: 90, align: "right", core: true })
]
const kinds: ReadonlyArray<ProblemKind> = [
  ProblemKind.make({ id: "unit", label: "Unknown unit", tone: "Decision" }),
  ProblemKind.make({ id: "qty", label: "Below zero", tone: "Blocker" })
]
const kindsAtom = Atom.make(kinds) // what the region works from is an atom of the caller's
const spellings: R.ReadonlyRecord<string, string> = { ea: "pcs", each: "pcs" }

// The same pure function the server runs. One problem per row: the first rule that fails.
const check = (cells: R.ReadonlyRecord<string, string>): Problem | undefined => {
  const unit = cells.unit ?? ""
  const to = O.getOrUndefined(R.get(spellings, unit))
  if (to !== undefined) {
    const why = { basis: `Fixed rule: "${unit}" means ${to}.` }
    const fix = { column: "unit", to, by: "Rule" as const, kind: "unit", group: `unit:${to}`, confidence: O.none(), why }
    return Problem.make({ kind: "unit", column: "unit", fix })
  }
  if (!["pcs", "kg", "m"].includes(unit)) return Problem.make({ kind: "unit", column: "unit" })
  if ((cells.qty ?? "").startsWith("-")) return Problem.make({ kind: "qty", column: "qty" })
  return undefined
}
const review = (file: ReadonlyArray<Record<string, string>>): ReadonlyArray<ReviewRow> =>
  file.map((cells, index) => {
    const problem = check(cells)
    return ReviewRow.make({ id: `line-${index + 2}`, line: index + 2, cells, ...(problem === undefined ? {} : { problem }) })
  })

export function ReviewStep(props: { file: ReadonlyArray<Record<string, string>>; onImport: (cells: unknown) => void }) {
  return (
    <AppShell fill title="Import records">
      <ReviewRegion title="Review items_messy.csv" noun={["record", "records"]} columns={columnsAtom} rows={rowsAtom}
        decisions={decisionsAtom} problemKinds={kindsAtom} summary={[`${useAtomValue(rowsAtom).length} rows read`]}
        recheck={recheckAtom}
        onImport={(result) => props.onImport(result.ready.map((row) => row.cells))} />
    </AppShell>
  )
}
```

- `AppShell fill` gives the region the screen below the header. Inside another frame, give its parent a height.
- `rows`, `columns`, `recheck` and `decisions` are atoms, made at module level beside the file's own atom
  (`const rowsAtom = Atom.map(fileAtom, review)`, `const columnsAtom = Atom.make(columns)`,
  `const recheckAtom = Atom.make(O.some(({ cells }) => check(cells)))`,
  `const decisionsAtom = Atom.make(emptyState)`): the region derives everything from them, once per change.
- A model's proposals are the same `fix` with `by: "Model"`; they get a sparkle. Merge them into `rows` when they
  arrive. A row the person already decided keeps the person's decision. Give the region a new `key` for a new file.
- The server still decides: send `result.ready` to an endpoint that runs the same `check` and refuses what it refuses.

## When records have a parent (orders with lines)

The region reviews one level: one row per thing the person decides. When the file's lines belong to a parent (an
order and its lines, an invoice and its items), the screen is split this way (the other way round, one line that
holds several records, is [patterns](patterns.md) section 16):

- **The table by parent is the project's own**: one row per order and what it becomes (its lines, its total, ready
  or waiting), in the app's data table (`RecordsTable` in `packages/foundation/ui-system/ui/src/components/data-table/data-table-records.tsx`: every
  table here is the data table or this region). The page's counts and its import button live
  there, and a waiting order opens its questions.
- **The questions go on `ReviewRegion`**: one region row per line (or per question) that needs the person, with its
  `problem` and `fix` as above, and a column for the parent's number (`code: true`, and `context: true` for the
  phone card), so every row says which order it belongs to. Pass `embedded`: the title becomes an `h2` under the
  page's heading, and the region shows neither its own tally nor its import button.
- **The page counts, not the region.** Read the decisions from the atom the region hands them to
  (`Atom.map(decisionsAtom, saved)`), turn them into the project's answers, and run the project's own pure review of the parents with them. That
  one function gives every count on the page and what its button imports: the region counts rows, and an order is
  ready only when every one of its lines is.
- **The filter words follow the task's own names.** Where the task calls the waiting ones "Waiting on you", pass
  `words={words}`, an atom made once in the page's `.atoms.ts` (`Atom.make({ needs: "Waiting on you" })`), and give the parent table's tabs the same words, so the page and the
  region say one thing.
- **A line's own answers, and its parent's.** `rowAction` adds the parent's answer to every line that needs the
  person ("Leave job J-2044 out"), beside "Leave row 8 out"; the page leaves the parent out and drops its lines from
  `rows`. A question with no default is `problem.choices`, one of them `suggested` with its reason in `note`.
- **Two views, one history.** A page that shows the parent table and the questions as two views unmounts the region
  when it switches. The decisions are the page's atom, and they outlive the region only while something still
  holds that atom: the app's registry lets an atom nobody reads go after 400 ms, and an `Atom.make` read again
  starts from its first value, with no answers and no history. So the page reads or mounts the atom in both views
  (`useAtomMount(decisions)`), or makes it `Atom.keepAlive`; the region then comes back with its answers and with
  "Undo last step". After a refresh, the plain decisions (`restored(saved)`) come back with a new history; a page
  whose server records each step passes `history`, and "Undo last step" comes back from there.
- **Twelve parent rows at 1440 by 900.** The parent table is the data table (`RecordsTable`), one line a row with
  the reason cut to one line and the whole sentence in its `title`, one status pill, the totals on one line beside
  the import button and the filters on the same row as the view tabs.

The gallery's "Records with a parent" state (`src/web/Gallery/JobsReview.component.tsx`, sample `jobs.ts`) is this
shape: 24 jobs, a reason on each, filters on the tab row; "Questions" holds the region with a unit to pick (one
choice suggested), a decimal comma under one labelled group, a SKU not in stock, and "Leave job … out" on every line.

## What it does, so you do not build it again

- Every button says its outcome: "Use pcs", "Set cost" (one field, then your `recheck`), "Keep row 5", "Leave out".
  A value with no `ask` is asked for as "Set" and the column's name ("Set item #"), so no article is guessed.
- A decision is one undo step. Undo and Redo are two icon buttons in the toolbar, each naming the step and its keys
  in a tooltip ("Undo: 5 fixes accepted (Ctrl+Z)"), dimmed with nothing to do. Ctrl or Cmd+Z undoes; Ctrl or
  Cmd+Shift+Z and Ctrl+Y redo; inside a text field the browser's own undo applies. Any new decision empties the redo
  stack. A step that settled several rows also shows a toast with Undo. That Undo takes back that step: a press before
  the step is recorded waits until it is the last one, and a press once a newer step is in force does nothing. Focus
  then moves to the next row that needs a decision in the kind on screen, then to the next kind
  on the work list, then to the import button (or the table, where there is none), never to the page's body.
- The problem kinds are a work list (`WorkList.tsx`): a rail beside the table on a desk, one row of toggle chips above
  it on a tablet, each kind with how many rows are left and a tick once none are. Needs you shows the kind picked on
  it, under a heading with what its rows need and its answers for all of them ("Accept 9 safe fixes", "Leave out 11").
  `J` and `K` step through its rows; "Next problem" in the footer goes down the list when a kind is done. The rail is
  there only on Needs you; Ready and All give the table its whole width.
- Each group of identical fixes is a heading above its rows, two lines lined up with the names below: the change (the
  file's spellings with their counts, an arrow, the proposed value, how many rows), then the reason in full with a
  Rule or Model badge. Its answers sit under the actions column: the accept (the screen's filled button while it is in
  view), then "Other unit" and "Leave out 9", quiet, or one "More answers" when they do not fit side by side. A line
  "5 rows to settle one at a time" says where the last group ends.
- "Why?" gives the reason in 25 words (`why.basis` + `why.detail`) and "here" or "all 9". It opens after a short
  pause on hover as well as on click, Enter and tap; it is a popover, so a screen reader meets it as a dialog.
- Widths (`Grid/ColumnPlan.rules.ts`, `planColumns`, tested): every `Fit` column is as wide as its header and the widest value it
  shows in the rows in view, a proposed change included ("ea.", an arrow, the new value in a chip, its "Why?"),
  measured on a canvas by `@inventory/ui/TextWidth.browser`, never on an element; the `Fill` columns share the rest. The Status
  column is as wide as its widest tag. Short of room the lowest-priority `Fit` column moves into the row's detail,
  opened by a button before the row number (an `under` column moves under the name instead), before any value is cut.
  A column the person turned on in the Columns menu and the column the kind on screen is about never move: when they
  do not fit, the table scrolls sideways under its pinned first column. A header is as wide as its column, its sort
  mark beside its own label (before it in a column of numbers); numbers are right-aligned.
- A value that ends in an ellipsis (a `Fill` cell, a struck-through old value cut short, a group's spellings) shows its
  whole text in a hover card on hover, on keyboard focus and on a tap; such a cell joins the tab order, one that fits
  does not. Nothing in the region uses a native `title`: a short hint is the app's Tooltip.
- A change with nothing a person could see struck through shows the new value alone, in its chip: an empty cell
  under a group heading that says "empty → Foot", and a value that only loses the spaces around it. A screen reader
  hears "was empty" or "spaces removed", a tooltip says what it was, and the group heading puts a value with spaces
  at its ends in quotation marks (“Foot ” → Foot), so the change can be seen. A short value (8 characters or fewer)
  is shown the same way in its row; a longer one (a SKU, a name) stands alone.
- Sort and hide from each column's header menu (the heading is one control as large as its cell); the Columns icon
  lists every column with a tick to show it and the file column it was read from (a column the file did not answer
  turns the icon amber and has its choice there); one search box searches the name and the `search` columns. Rows are
  virtualised; 5,000 are fine.
- "Filter" (an icon) is one panel: for each `facet` column, a tick box per value the file has, with how many rows of
  the showing view have it. Values that differ only by spaces around them are one choice. The icon is pressed while a
  filter is on, because hidden rows give no other sign, and "Clear filters" takes them all off. A long list scrolls
  inside the panel on a thin bar of its own (`ScrollArea`), as do the units to choose from and the Columns menu.
- Row height is compact (36 px) or comfortable (44 px), from the toolbar, remembered in this browser.
- The download icon gives the rows that will not be imported as a CSV with a reason on every line, written as the
  Result step's file is ([patterns](patterns.md), "The downloads").
- "Import 136 records" opens a confirm when rows are held: what will be imported and what will not.
- A column with `match: { state: "Unmatched", candidates }` turns the Columns icon amber, puts a select in that
  column's header and changes the button to "Match Unit to import".
- Widths are the page's own room, not the window's: the window less a sidebar beside the page, which the shell
  reports with `setContentInset` (`@inventory/ui/ContentWidth.atoms`; without one it is the window), less the card's margins and
  the rail. From 1101 px a full toolbar and the rail; 768 to 1100 px the toolbar on two lines (the search and the
  import, then the views and the tools) and the work list as chips; under 768 px one decision at a time (a group is
  one decision), with "Decision 3 of 14" counted the same way as the footer's "decisions left", Undo and Redo, 44 px
  buttons and bottom sheets, and the tabs' counts under their words so a long label never runs into its number.
- The Status column is left out while every row showing would say the same word ("Ready", before anything was
  decided), and on Needs you, where the heading says it. The import button says "Import 136, skip 42" on every tab
  and is outlined on every tab while a decision is open; on Needs you it is filled only when no group's accept is in
  view. With decisions open and nothing ready it says "No records ready yet" and is disabled. With nothing to import
  and nothing to decide it gives way to words, "Nothing new: this file is already in" (every row already there) or
  "Nothing here can be imported" (`words.nothingNew`, `words.nothingToImport`), and beside them `emptyAction`
  ("Choose another file").
- On a phone a group's rows are each the label of their tick box: the whole 44 px line toggles it.

## Asking first, who decided, and not losing work (the standards)

- **Nothing changes until the person accepts** (`ruleFixes`, default `"Propose"`): the rules' lossless fixes
  (`row.applied`) wait as proposals under Needs you, with "Accept 17 safe fixes" on their kind's heading and one
  heading per spelling. `ruleFixes={fixes}`, an atom of `"Apply"` made in the page's `.atoms.ts`, puts them in force on arrival with a tick, "17 auto-fixed" and Undo.
- **Who decided each thing** is in `onImport`'s result, ready for an Activity row per change:
  `result.ready[i].changes` is `{ column, from, to, source: "Rule" | "Model" | "Person", decidedBy: "Person" | "Rule",
  how, basis?, confidence }` (`basis` and `confidence` are the fix's `why.basis` and `confidence`, the latter an `Option`; `how` is `"AcceptedProposal"`, `"Typed"` or `"AppliedByRule"`, and
  `changeHowWords[how]`, from `@inventory/review/Region/ImportChange.data`, says it in an Activity row's words), `kept` marks a row
  kept over another, and `result.held[i].decidedBy` is `"Person"` for a row left out, `"Nobody"` for one still open.
- **A refresh does not lose work**: decisions are plain data. Keep them (`saved(state)`) and start again from them
  (`restored(saved)`), with a new history; the history survives a refresh only where the server records each step and
  the page passes `history` (the Review step reads the person's steps, `MySteps`):

```tsx
// One atom per file. Read: what is held, or the decisions that were kept. A write holds it and keeps the decisions
// (your server draft or localStorage; `readDraft` gives an Option of what `saved` made). `held` is kept alive: the
// registry lets an atom nobody reads go after 400 ms, and without it a region that comes back after the other view
// would read the kept draft again in place of what the person did since the last write landed.
const decisionsOf = perKey((fileId: string) => {
  const held = Atom.keepAlive(Atom.make<O.Option<ReviewState>>(O.none()))
  return Atom.writable(
    (get) => O.getOrElse(get(held), () => O.match(readDraft(fileId), { onNone: () => emptyState, onSome: restored })),
    (ctx, next: ReviewState) => { ctx.set(held, O.some(next)); writeDraft(fileId, saved(next)) }
  )
})
<ReviewRegion key={fileId} decisions={decisionsOf(fileId)} … />
```

## Not included

- Row selection and "ask about the selection" (Why flagged? What would you do?). The hook a caller would use is a
  selection state beside `rows`; the region has none today.

## What it deliberately does not do

- No parsing, fetching, storage or model calls. It never invents a value: without a `fix` the person types one.
- On a phone there is no sorting, filtering or search: the flow is the decisions, in order.
- One problem per row at a time. When it is settled, `recheck` may return the next.
- Editing is one field, the one that is wrong. For editing many cells use the data grid ([the kit](kit.md)).
- No sums of its own: it cannot know which columns add up or in what units. Pass yours in `totals`, and a check
  against the file in `summary` ("Totals match file").
- It keeps no decisions of its own: they live in the caller's `decisions` atom, for as long as the caller keeps that
  atom (read or mounted somewhere, or `Atom.keepAlive`: an atom nobody reads is let go after 400 ms and starts again
  from its first value), and across a reload only if the caller's atom writes them somewhere (see "A refresh does
  not lose work"). The
  undo and redo history lives in the state the atom holds, and the region keeps none across a refresh: a caller
  whose server records each step passes `history`, as the Review step does with the person's steps (`MySteps`).

## Wired to the example Record

The app's own Review step is the worked example: `packages/catalog/web/src/Review/ReviewBody.component.tsx` draws the region, and
`packages/catalog/web/src/Review/ImportReview.rules.ts` turns the pure review (`review` in `packages/catalog/domain/src/Review/Review.rules.ts`) into its rows,
columns and problem kinds and the region's decisions back into the saved draft. The region holds no record words and
the adapter holds no rules: a different kind of record changes `itemsOfRow` (`packages/catalog/domain/src/Review/Review.rules.ts`) and the adapter's columns, never the
region. `packages/catalog/web/test/Review/reviewParity.test.ts` drives the region's logic and `review` side by side on `items_messy.csv` and
requires the same statuses after every step.
