/**
 * The widths the grid works out from the rows it is given, measured on a canvas, never on an element: each
 * column's need, the Status column's and the actions column's. Moved whole from `ReviewGrid.tsx`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { textWidth } from "@inventory/ui/TextWidth.browser"

import { RowAnswer, answerOf } from "../Draft/Answers.rules.ts"
import { askFor, choicesOf, decidedWord, rowName, shownWith, valueText } from "../Draft/DraftWords.rules.ts"
import { spellingOf } from "../Draft/Groups.rules.ts"
import { ReviewText } from "../Draft/ReviewText.rules.ts"
import { appliedFix } from "../Draft/values/AppliedHow.value.ts"
import { CellMark, markSourceOf } from "../Draft/values/CellMark.value.ts"
import { Entry } from "../Draft/values/Entry.value.ts"
import { MarkSource } from "../Draft/values/MarkSource.value.ts"
import { RowView, rivalOf } from "../Draft/values/RowView.value.ts"
import { TotalCells } from "../Draft/values/TotalCells.value.ts"
import type { RowActionFor } from "../Region/ReviewRegion.runtime.ts"
import { Choice } from "../Region/values/Choice.value.ts"
import { ColumnSize } from "../Region/values/ColumnSize.value.ts"
import type { Fix } from "../Region/values/Fix.value.ts"
import { Problem } from "../Region/values/Problem.value.ts"
import type { ProblemKind } from "../Region/values/ProblemKind.value.ts"
import { ReviewColumn } from "../Region/values/ReviewColumn.value.ts"
import type { ReviewWords } from "../Region/values/ReviewWords.value.ts"
import { longValue } from "../Row/CellValue.data.ts"
import { actionsChrome, expander, fillLeast } from "./GridWidths.data.ts"

// Each enum's own guard, made once: these run for every row and every cell.
const isCellMarkProposed = CellMark.guards.Proposed
const isEntryRow = Entry.guards.Row
const isNeeds = RowView.guards.Needs
const isOut = RowView.guards.Out

/** The Status column's most: it is measured from the tags in view, like a `Fit` column. */
const statusMost = 200
/** The actions column's least width; it grows to what the rows' answers need (`actionsFit`), up to the most. */
const actionsLeast = 240
/** With no row to answer on screen (Ready, All with nothing open): room for "Leave out" or "Put back" only. */
const actionsQuiet = 120
const actionsMost = 360

// Decide how an absent cell is drawn only where the screen needs text.
/**
 * Get the text used to size a grid cell, including an empty string for an absent value.
 *
 * @category getters
 */
export const cellText: {
  /**
   * Data-last. Reading an absent source column as empty text.
   *
   * **Example** (Reading an absent source column as empty text)
   *
   * ```ts
   * import { totalCells } from "@inventory/review/Draft/values/TotalCells.value"
   * import { cellText } from "@inventory/review/Grid/GridWidths.rules"
   *
   * const cells = totalCells([{ id: "sku" }], { sku: "Q-12" })
   *
   * cellText("note")(cells) // => ""
   * ```
   */
  (column: string): (cells: TotalCells) => string
  /**
   * Data-first. Reading the SKU from a completed row.
   *
   * **Example** (Reading the SKU from a completed row)
   *
   * ```ts
   * import { totalCells } from "@inventory/review/Draft/values/TotalCells.value"
   * import { cellText } from "@inventory/review/Grid/GridWidths.rules"
   *
   * const cells = totalCells([{ id: "sku" }], { sku: "Q-12" })
   *
   * cellText(cells, "sku") // => "Q-12"
   * ```
   */
  (cells: TotalCells, column: string): string
} = dual(2, TotalCells.textOrEmpty)

// A cell's own padding and rule (`p-2` and one hairline), and a few pixels for a face that has not loaded yet.
const cellChrome = 16 + 1 + 6
// What stands between a struck-through value and its new one: two gaps and the arrow; then the chip's padding and
// outline, and the tick it gains once accepted (so a column does not change width when a proposal is taken).
const arrowGap = 6 + 12 + 6
const chipChrome = 12 + 2 + 4 + 12
const sparkle = 4 + 12
const whyButton = 6 + 44
/** A `Fit` column never grows past this for one value: past it the value is cut, and the row's detail shows it whole. */
const fitMost = 480
// The first cell's own space: its gutter (36 px on a desk), the row number and its gap, and the cell's end padding.
const firstChrome = 36 + 28 + 10 + 8
// A header's sort mark and its gap, the header's padding, and a pixel for its rule.
const headerChrome = 16 + 6 + 16 + 2

/**
 * The Status column's width for the rows in view: its widest tag (a kind's label with its icon, or what happened to
 * the row) and, beside a tag, the link to a row it clashes with.
 *
 * @category getters
 */
export const statusFit = (input: {
  readonly views: ReadonlyArray<RowView>
  readonly kinds: HashMap.HashMap<string, ProblemKind>
  readonly words: ReviewWords
}): number => {
  // 12 px medium text in a pill: its padding and icon; "Auto-fixed" and the person's tags carry an icon too.
  const pill: {
    (icon: boolean): (words: string) => number
    (words: string, icon: boolean): number
  } = dual(
    2,
    (words: string, icon: boolean): number =>
      (textWidth(words, { medium: true, mono: false }) * 12) / 13 + 12 + (icon ? 16 : 0)
  )
  const { words } = input
  let widest = textWidth(words.ready, { medium: false, mono: false })
  // A problem's tag: its kind's label with an icon, and beside it the link to a row it clashes with.
  const problemTag = (view: RowView.Needs | RowView.Cannot): number =>
    pill(
      O.match(HashMap.get(input.kinds, view.problem.kind), {
        onNone: () => view.problem.kind,
        onSome: (kind) => kind.label
      }),
      true
    ) + (O.isSome(view.problem.rivals) ? 6 + xsHint(`row ${rowName(view.row)}`) : 0)
  for (const view of input.views)
    widest = Math.max(
      widest,
      RowView.match(view, {
        Needs: problemTag,
        Cannot: problemTag,
        Out: () => pill(words.out, false),
        Stored: () => pill(words.stored, false),
        Ready: (view) =>
          O.match(view.decided, {
            onNone: () => 0,
            onSome: (decided) => pill(decidedWord(words, decided), true)
          })
      })
    )
  return Math.ceil(Math.min(statusMost, widest + cellChrome))
}

/** A hint button's width (`xs`, quiet): its words at 12 px and its padding. */
const xsHint = (words: string): number => (textWidth(words, { medium: false, mono: false }) * 12) / 13 + 16

/** The longest values of a column by characters, to measure only those: 50,000 rows are not drawn on a canvas. */
const longest: {
  (n: number): (values: ReadonlyArray<string>) => ReadonlyArray<string>
  (values: ReadonlyArray<string>, n: number): ReadonlyArray<string>
} = dual(2, (values: ReadonlyArray<string>, n: number): ReadonlyArray<string> => {
  const top: Array<string> = []
  for (const value of values) {
    if (top.length < n) top.push(value)
    else {
      let at = 0
      let shortest = 0
      let index = 0
      for (const kept of top) {
        if (index === 0 || kept.length < shortest) {
          at = index
          shortest = kept.length
        }
        index += 1
      }
      if (value.length > shortest) top[at] = value
    }
  }
  return top
})

/**
 * What each column needs: a `Fit` column as wide as its header and the widest value it shows in any loaded row,
 * a proposed change included ("empty", an arrow and the new value in a chip, and its "Why?"); a `Fill` column its
 * least width. Measured on a canvas (`@/lib/text-width`), never on an element.
 *
 * @category getters
 */
export const measureNeeds = (input: {
  readonly columns: ReadonlyArray<ReviewColumn>
  readonly views: ReadonlyArray<RowView>
  /** Group headings are drawn: a row under one is ticked into it and has no "Why?" of its own. */
  readonly banding: boolean
  /** The rows have an expand button before their number. */
  readonly expandable: boolean
}): ReadonlyArray<number> => {
  const { columns, views } = input
  return A.map(columns, (column, index) => {
    const mono = column.code === true
    const header =
      Math.max(
        textWidth(column.label, { medium: true, mono: false }),
        O.match(column.unit, {
          onNone: () => 0,
          onSome: (unit) => textWidth(unit, { medium: false, mono: false }) * (12 / 13)
        })
      ) +
      headerChrome +
      (index === 0 ? 30 : 0)
    const least = O.match(column.width, {
      onNone: () => (ColumnSize.is.Fill(column.size) ? fillLeast : 0),
      onSome: (width) => width
    })
    if (ColumnSize.is.Fill(column.size)) return least
    let widest = 0
    for (const value of longest(
      A.map(views, (view) =>
        Str.isEmpty(cellText(view.cells, column.id)) && O.isSome(column.byDefault)
          ? `${shownWith(column, column.byDefault.value, view.cells)}, default`
          : shownWith(column, cellText(view.cells, column.id), view.cells)
      ),
      40
    ))
      widest = Math.max(widest, textWidth(value, { mono, medium: false }))
    for (const view of views) {
      const foundMark = O.fromUndefinedOr(view.marks[column.id])
      if (O.isNone(foundMark)) continue
      const mark = foundMark.value
      if (mark.from === mark.to || isOut(view)) continue
      const from = textWidth(spellingOf(shownWith(column, mark.from, view.cells)), { mono, medium: false })
      const guess = isCellMarkProposed(mark) && O.isSome(choicesOf(mark.fix))
      // A mark that draws an icon: a model's sparkle, or the question mark of a suggestion nobody was named for.
      const icon = O.exists(markSourceOf(mark), (by) => !MarkSource.is.Rule(by)) ? sparkle : 0
      const to = shownWith(column, mark.to, view.cells)
      const chip = textWidth(to, { mono, medium: true }) + chipChrome + icon
      const value = guess
        ? from + 6 + icon + textWidth(`${to}?`, { mono, medium: false })
        : isCellMarkProposed(mark) && ReviewText.comparison(mark.from) === mark.to && to.length > longValue
          ? chip
          : from + arrowGap + chip
      // A proposal carries its "Why?" in the cell, except under a group heading, which says why for all its rows.
      // A question's rows (a `low` fix) keep their own "Why?" under its heading, as the row draws them.
      const banded = input.banding && isCellMarkProposed(mark) && O.isSome(mark.fix.group) && !guess && isNeeds(view)
      // A fix in force carries its "Why?" too, with the way to undo it.
      const asks = isCellMarkProposed(mark) ? !banded : O.isSome(appliedFix(mark.how))
      widest = Math.max(widest, value + (asks ? whyButton : 0))
    }
    const cell = index === 0 ? widest + firstChrome + (input.expandable ? expander : 0) : widest + cellChrome
    return Math.ceil(Math.min(fitMost, Math.max(least, header, cell)))
  })
}

/**
 * An `xs` button's width for its words: 12 px text in the medium weight, its padding, and an outline's border.
 *
 * @category getters
 */
export const xsButton: {
  /**
   * Data-last. Measuring labels with the same button padding.
   *
   * **Example** (Measuring labels with the same button padding)
   *
   * ```ts
   * import { xsButton } from "@inventory/review/Grid/GridWidths.rules"
   * import { onTestFinished, vi } from "vitest"
   *
   * vi.stubGlobal("document", { createElement: () => ({ getContext: () => null }) })
   * onTestFinished(() => {
   *   vi.unstubAllGlobals()
   * })
   * xsButton(false)("") // => 16
   * ```
   */
  (outline: boolean): (words: string) => number
  /**
   * Data-first. Accounting for both outline edges.
   *
   * **Example** (Accounting for both outline edges)
   *
   * ```ts
   * import { xsButton } from "@inventory/review/Grid/GridWidths.rules"
   * import { onTestFinished, vi } from "vitest"
   *
   * vi.stubGlobal("document", { createElement: () => ({ getContext: () => null }) })
   * onTestFinished(() => {
   *   vi.unstubAllGlobals()
   * })
   * xsButton("Save", true) - xsButton("Save", false) // => 2
   * ```
   */
  (words: string, outline: boolean): number
} = dual(
  2,
  (words: string, outline: boolean): number =>
    Math.ceil((textWidth(words, { medium: true, mono: false }) * 12) / 13) + 16 + (outline ? 2 : 0)
)

/**
 * The actions column's width for the rows showing: what the widest row's answers take side by side (its own answer,
 * then "Leave out" or "Other answers"), at least 240 px and at most 360. A row whose answers still do not fit cuts
 * its own answer's words with an ellipsis; the button after it never moves under it.
 *
 * @category getters
 */
export const actionsFit = (input: {
  readonly entries: ReadonlyArray<Entry>
  readonly columns: ReadonlyArray<ReviewColumn>
  readonly readOnly: boolean
  readonly rowAction: O.Option<RowActionFor>
}): number => {
  if (input.readOnly) return actionsQuiet
  // A row left out for a kept row offers that row and a new value: two answers, in the least width.
  if (!A.some(input.entries, (entry) => !isEntryRow(entry) || isNeeds(entry.view) || O.isSome(rivalOf(entry.view))))
    return actionsQuiet
  let widest = 0
  for (const entry of input.entries) {
    if (!isEntryRow(entry) || !isNeeds(entry.view)) continue
    const view = entry.view
    const problem = view.problem
    // A column's header words, for a button that asks for its value.
    const label = (subject: string): string =>
      O.match(
        A.findFirst(input.columns, (column) => column.id === subject),
        { onNone: () => subject, onSome: (column) => column.label }
      )
    // A proposal's own buttons, one "Use …" each for its alternatives, or the 128 px the one-press answer takes.
    const proposal = (fix: Fix): number =>
      O.match(choicesOf(fix), {
        onNone: () => 128,
        onSome: (present) =>
          A.reduce(present, 0, (total, choice) => total + xsButton(`Use ${valueText(fix, choice)}`, false))
      })
    const own = RowAnswer.$match(answerOf(problem, view), {
      Pick: () =>
        xsButton(
          O.match(Problem.singleChoice(problem), {
            onNone: () => Problem.pickPrompt(problem),
            onSome: Choice.buttonText
          }),
          true
        ),
      // The row draws a box to type in, but the column keeps the room its proposal would take, as it always has.
      Guess: ({ fix }) => proposal(fix),
      Choose: ({ fix }) => proposal(fix),
      Accept: ({ fix }) => proposal(fix),
      Type: ({ column }) =>
        xsButton(O.match(problem.ask, { onNone: () => askFor(label(column)), onSome: (ask) => ask }), false),
      None: () => 0
    })
    const after = xsButton(
      O.isNone(O.flatMap(input.rowAction, (action) => action(entry.view.row))) ? "Leave out" : "Other answers",
      false
    )
    widest = Math.max(widest, Math.max(own, own === 0 ? 0 : 128) + (own === 0 ? 0 : 4) + after)
  }
  return Math.min(actionsMost, Math.max(actionsLeast, Math.ceil(widest + actionsChrome)))
}
