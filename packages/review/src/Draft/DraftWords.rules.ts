/**
 * The words the review says about a row, a fix and a choice: the reason a row is where it is, the lines of the file
 * of rows left out, what a button says for a value, and the column a pick writes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { CsvRecord } from "@beep/csv/CsvTable"
import * as English from "@beep/locale/English"
import type { WordsShape } from "@beep/locale/Words"
import { withStatics } from "@beep/schema/SchemaUtils"

import { RegionControl, regionControls } from "../Region/RegionControls.catalog.ts"
import { Choice } from "../Region/values/Choice.value.ts"
import { Confidence } from "../Region/values/Confidence.value.ts"
import { FilterId } from "../Region/values/FilterId.value.ts"
import { Fix } from "../Region/values/Fix.value.ts"
import { Problem } from "../Region/values/Problem.value.ts"
import { ProblemAnswer } from "../Region/values/ProblemAnswer.value.ts"
import type { ProblemKind } from "../Region/values/ProblemKind.value.ts"
import type { ReviewColumn } from "../Region/values/ReviewColumn.value.ts"
import { ReviewRow } from "../Region/values/ReviewRow.value.ts"
import type { ReviewWords } from "../Region/values/ReviewWords.value.ts"
import { isSaid } from "../Region/values/SaidText.value.ts"
import { Why } from "../Region/values/Why.value.ts"
import { ReviewText } from "./ReviewText.rules.ts"
import { AppliedHow } from "./values/AppliedHow.value.ts"
import { CellMark } from "./values/CellMark.value.ts"
import { CellText } from "./values/CellText.value.ts"
import { Decided } from "./values/Decided.value.ts"
import type { FixGroup } from "./values/FixGroup.value.ts"
import { GroupHeading } from "./values/GroupHeading.value.ts"
import { RowView } from "./values/RowView.value.ts"
import { TotalCells } from "./values/TotalCells.value.ts"

/**
 * The word the region shows for a filter, from the words it was given.
 *
 * @category formatting
 */
export const filterWord: {
  /**
   * Data-last: choose the state before supplying the screen’s words.
   *
   * **Example** (Reading the default filter label)
   *
   * ```ts
   * import { filterWord } from "@inventory/review/Draft/DraftWords.rules"
   * import { defaultReviewWords } from "@inventory/review/Region/ReviewWords.data"
   *
   * filterWord("Needs")(defaultReviewWords)
   * // => "Needs a decision"
   * ```
   */
  (filter: FilterId): (words: ReviewWords) => string
  /**
   * Data-first: read the state’s label from these screen words.
   *
   * **Example** (Showing the screen’s own filter label)
   *
   * ```ts
   * import { filterWord } from "@inventory/review/Draft/DraftWords.rules"
   * import { defaultReviewWords } from "@inventory/review/Region/ReviewWords.data"
   *
   * const words = { ...defaultReviewWords, needs: "Review next" }
   * filterWord(words, "Needs")
   * // => "Review next"
   * ```
   */
  (words: ReviewWords, filter: FilterId): string
} = dual(2, (words: ReviewWords, filter: FilterId): string =>
  FilterId.match(filter, {
    Needs: () => words.needs,
    Cannot: () => words.cannot,
    Ready: () => words.ready,
    Out: () => words.out,
    Stored: () => words.stored,
    Auto: () => words.auto,
    All: () => words.all
  })
)

/**
 * The word the region shows for how a ready row was decided, from the words it was given.
 *
 * @category formatting
 */
export const decidedWord: {
  /**
   * Data-last: choose the state before supplying the screen’s words.
   *
   * **Example** (Reading the default decided label)
   *
   * ```ts
   * import { decidedWord } from "@inventory/review/Draft/DraftWords.rules"
   * import { defaultReviewWords } from "@inventory/review/Region/ReviewWords.data"
   *
   * decidedWord("Kept")(defaultReviewWords)
   * // => "Kept"
   * ```
   */
  (decided: Decided): (words: ReviewWords) => string
  /**
   * Data-first: read the state’s label from these screen words.
   *
   * **Example** (Showing the screen’s own decided label)
   *
   * ```ts
   * import { decidedWord } from "@inventory/review/Draft/DraftWords.rules"
   * import { defaultReviewWords } from "@inventory/review/Region/ReviewWords.data"
   *
   * const words = { ...defaultReviewWords, kept: "Retained" }
   * decidedWord(words, "Kept")
   * // => "Retained"
   * ```
   */
  (words: ReviewWords, decided: Decided): string
} = dual(2, (words: ReviewWords, decided: Decided): string =>
  Decided.match(decided, {
    Auto: () => words.auto,
    Accepted: () => words.accepted,
    Kept: () => words.kept,
    Edited: () => words.edited
  })
)

/**
 * What the import will carry, by how each row got ready: the lines of the confirm step.
 *
 * @category formatting
 */
export const importSummaryFor =
  (reader: WordsShape) =>
  (views: ReadonlyArray<RowView>): ReadonlyArray<{ readonly label: string; readonly count: number }> => {
    const say = reader.say(regionControls)
    const c = RegionControl.cases
    const tally = A.reduce(views, { Accepted: 0, Kept: 0, Edited: 0, Auto: 0, Plain: 0 }, (counts, view) => {
      if (!RowView.guards.Ready(view)) return counts
      return O.match(view.decided, {
        onNone: () => R.set(counts, "Plain", counts.Plain + 1),
        onSome: (kind) => R.set(counts, kind, counts[kind] + 1)
      })
    })
    return A.filter(
      [
        { label: say(c.AcceptedSummary.make({})), count: tally.Accepted },
        { label: say(c.KeptSummary.make({})), count: tally.Kept },
        { label: say(c.EditedSummary.make({})), count: tally.Edited },
        { label: say(c.AutoSummary.make({})), count: tally.Auto },
        { label: say(c.PlainSummary.make({})), count: tally.Plain }
      ],
      (line) => line.count > 0
    )
  }

/**
 * The import summary when no reader was supplied.
 *
 * @category formatting
 */
export const importSummary = importSummaryFor(English.words)

/**
 * The caller's kinds by id.
 *
 * @category converting
 */
export const kindsOf = (kinds: ReadonlyArray<ProblemKind>): HashMap.HashMap<string, ProblemKind> =>
  HashMap.fromIterable(A.map(kinds, (kind) => [kind.id, kind] as const))

/**
 * Why a row is where it is, in one sentence for the person: the caller's reason for a row with a problem (whatever
 * its kind, with a fix or none), else its fix's evidence, else the kind's `help`, else its label; the status word for
 * a row already there, and for a row left out unless it carries its own non-blank sentence, which is given instead; nothing for a ready row.
 *
 * @category getters
 */
export const reasonOf = (input: {
  readonly view: RowView
  readonly kinds: HashMap.HashMap<string, ProblemKind>
  readonly words: ReviewWords
}): string => {
  const { words } = input
  // Left out because another row was kept: the sentence that names the kept row. Left out by the person: the word.
  const problemReason = (view: { readonly problem: Problem }): string => {
    const { problem } = view
    if (O.isSome(problem.reason) && Str.isNonEmpty(problem.reason.value)) return problem.reason.value
    // A fix carries the evidence for itself: the next best sentence when the caller gave no reason.
    const fix = Problem.fixOf(problem)
    if (O.isSome(fix) && Str.isNonEmpty(fix.value.why.basis)) return fix.value.why.basis
    return input.kinds.pipe(
      HashMap.get(problem.kind),
      O.match({
        onNone: () => problem.kind,
        // A blank help is absent: the kind's label says it instead, so no Reason cell is empty.
        onSome: (kind) =>
          kind.help.pipe(O.filter(isSaid), O.match({ onNone: () => kind.label, onSome: (help) => help }))
      })
    )
  }
  return RowView.match(input.view, {
    // A blank sentence from the caller's rule is absent: the status word says it, so no Reason cell is empty
    //. The row stays left out either way.
    Out: (view) => view.leftOut.pipe(O.filter(isSaid), O.match({ onNone: () => words.out, onSome: (why) => why })),
    Stored: () => words.stored,
    Ready: () => "",
    Needs: problemReason,
    Cannot: problemReason
  })
}

/**
 * The review-region messages used to explain held rows on screen and in CSV.
 *
 * @category constants
 */
export const reviewReasonCatalogs = { regionControls }

/**
 * Word a fresh manual omission or the effect of a keep. Use the caller's reason when one is present.
 *
 * @category formatting
 */
export const readerReasonOf =
  (reader: WordsShape) =>
  (input: Parameters<typeof reasonOf>[0]): string => {
    const { view } = input
    const say = reader.say(regionControls)
    const c = RegionControl.cases
    if (!RowView.guards.Out(view)) return reasonOf(input)
    if (O.isNone(view.leftOut)) return say(c.LeftOutByPerson.make({}))
    return O.match(view.keptBy, {
      onNone: () => reasonOf(input),
      onSome: (name) => say(c.LeftOutForKept.make({ name }))
    })
  }

/**
 * What "Put back" did, read from the row as it stands after the press. A row that a kept rival still leaves out stays
 * out, and the sentence says so with the row's own reason.
 *
 * @category formatting
 */
export const putBackSentence =
  (reader: WordsShape) =>
  (input: Parameters<typeof reasonOf>[0]): string => {
    const say = reader.say(regionControls)
    if (!RowView.guards.Out(input.view)) return say(RegionControl.cases.ActionPutBack.make({}))
    const name = ReviewRow.nameOf(input.view.row)
    const reason = readerReasonOf(reader)(input)
    return say(RegionControl.cases.ActionStaysOut.make({ name, reason }))
  }

/**
 * The lines of the file of rows that will not be imported: a header, then each such row with its reason and the
 * file's values. `heldCsv` writes them out.
 *
 * @category formatting
 */
export function heldLines(input: {
  readonly views: ReadonlyArray<RowView>
  readonly columns: ReadonlyArray<ReviewColumn>
  readonly problemKinds: ReadonlyArray<ProblemKind>
  readonly words: ReviewWords
  readonly headings?: readonly [row: string, reason: string] | undefined
  readonly reader?: WordsShape | undefined
}): ReadonlyArray<CsvRecord> {
  const kinds = kindsOf(input.problemKinds)
  const labels = A.map(input.columns, (column) => column.label)
  const explain = O.match(O.fromUndefinedOr(input.reader), { onNone: () => reasonOf, onSome: readerReasonOf })
  const header: CsvRecord = O.match(O.fromUndefinedOr(input.headings), {
    onNone: () => ["Row", "Reason", ...labels],
    onSome: (headings) => [...headings, ...labels]
  })
  return A.prepend(
    A.flatMap(input.views, (view): ReadonlyArray<CsvRecord> =>
      RowView.guards.Ready(view)
        ? []
        : [
            [
              ReviewRow.nameOf(view.row),
              explain({ view, kinds, words: input.words }),
              ...A.map(input.columns, (column) => TotalCells.textOrEmpty(view.original, column.id))
            ]
          ]
    ),
    header
  )
}

/**
 * A model's guess its guard rated low: never a row's one-press answer (`Fix.weakGuess`). The row asks the person to
 * type the value, and the guess is offered beside the box with its evidence.
 *
 * @category formatting
 */
export const weakGuess = Fix.weakGuess

/**
 * A `low` fix, and one whose source gave no confidence, is a question for the person, not something to accept: asked,
 * never applied in one press or for a group. Its choices
 * are `to` and the alternatives. An alternative longer than a spreadsheet cell holds is never offered: picking it
 * would write a value no decision can hold.
 *
 * @category getters
 */
export const choicesOf = (fix: {
  readonly to: string
  readonly confidence: O.Option<string>
  readonly why: { readonly alternatives: ReadonlyArray<string> }
}): O.Option<A.NonEmptyReadonlyArray<string>> =>
  O.map(
    O.liftPredicate(fix, (fix) => O.match(fix.confidence, { onNone: () => true, onSome: Confidence.is.Low })),
    (fix) => [fix.to, ...A.filter(fix.why.alternatives, CellText.is)] as const
  )

/**
 * What a button that takes `value` says for it: the fix's own words for the value (`why.labels`), else the value.
 *
 * @category formatting
 */
export const valueText: {
  /**
   * Data-last. Using the original spelling for an unlisted choice.
   *
   * **Example** (Using the original spelling for an unlisted choice)
   *
   * ```ts
   * import { valueText } from "@inventory/review/Draft/DraftWords.rules"
   *
   * const fix = { to: "EA", why: { alternatives: ["BOX"], labels: ["Each", "Box of units"] } }
   *
   * valueText("SET")(fix) // => "SET"
   * ```
   */
  (
    value: string
  ): (fix: {
    readonly to: string
    readonly why: { readonly alternatives: ReadonlyArray<string>; readonly labels: ReadonlyArray<string> }
  }) => string
  /**
   * Data-first. Showing the alternative’s label.
   *
   * **Example** (Showing the alternative’s label)
   *
   * ```ts
   * import { valueText } from "@inventory/review/Draft/DraftWords.rules"
   *
   * const fix = { to: "EA", why: { alternatives: ["BOX"], labels: ["Each", "Box of units"] } }
   *
   * valueText(fix, "BOX") // => "Box of units"
   * ```
   */
  (
    fix: {
      readonly to: string
      readonly why: { readonly alternatives: ReadonlyArray<string>; readonly labels: ReadonlyArray<string> }
    },
    value: string
  ): string
} = dual(
  2,
  (
    fix: {
      readonly to: string
      readonly why: { readonly alternatives: ReadonlyArray<string>; readonly labels: ReadonlyArray<string> }
    },
    value: string
  ): string => {
    const at = Why.choicePosition(fix, value)
    return at.pipe(
      O.flatMap((at) => A.get(fix.why.labels, at)),
      O.match({ onNone: () => value, onSome: (label) => label })
    )
  }
)

/**
 * The column a pick of `value` writes: the fix's own column, or the one its `why.targets` names for that value.
 *
 * @category getters
 */
export const columnFor: {
  /**
   * Data-last. Keeping the original column for an unlisted choice.
   *
   * **Example** (Keeping the original column for an unlisted choice)
   *
   * ```ts
   * import { columnFor } from "@inventory/review/Draft/DraftWords.rules"
   *
   * const fix = { column: "isActive", to: "false", why: { alternatives: [""], targets: ["isActive", "discontinuedOn"] } }
   *
   * columnFor("new")(fix) // => "isActive"
   * ```
   */
  (
    value: string
  ): (fix: {
    readonly column: string
    readonly to: string
    readonly why: { readonly alternatives: ReadonlyArray<string>; readonly targets: ReadonlyArray<string> }
  }) => string
  /**
   * Data-first. Choosing the alternative column for a cleared value.
   *
   * **Example** (Choosing the alternative column for a cleared value)
   *
   * ```ts
   * import { columnFor } from "@inventory/review/Draft/DraftWords.rules"
   *
   * const fix = { column: "isActive", to: "false", why: { alternatives: [""], targets: ["isActive", "discontinuedOn"] } }
   *
   * columnFor(fix, "") // => "discontinuedOn"
   * ```
   */
  (
    fix: {
      readonly column: string
      readonly to: string
      readonly why: { readonly alternatives: ReadonlyArray<string>; readonly targets: ReadonlyArray<string> }
    },
    value: string
  ): string
} = dual(
  2,
  (
    fix: {
      readonly column: string
      readonly to: string
      readonly why: { readonly alternatives: ReadonlyArray<string>; readonly targets: ReadonlyArray<string> }
    },
    value: string
  ): string => {
    const at = Why.choicePosition(fix, value)
    return at.pipe(
      O.flatMap((at) => A.get(fix.why.targets, at)),
      O.match({ onNone: () => fix.column, onSome: (column) => column })
    )
  }
)

/** A number as a cell writes it plainly: digits, thousands commas and a decimal part, with a minus before it. */
const PlainNumber = S.String.check(
  S.isPattern(/^-?\d[\d,]*(\.\d+)?$/, { expected: "a plain number, such as 1,200 or -3.5" })
).pipe(
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/**
 * A cell's text as its column draws it: through `display`, then with the row's unit after a plain number when the
 * column takes its unit from another (`unitFrom`). Empty stays empty.
 *
 * @category formatting
 */
export const shownWith: {
  /**
   * Data-last. Leaving an empty quantity empty.
   *
   * **Example** (Leaving an empty quantity empty)
   *
   * ```ts
   * import { shownWith } from "@inventory/review/Draft/DraftWords.rules"
   * import { totalCells } from "@inventory/review/Draft/values/TotalCells.value"
   * import * as O from "effect/Option"
   *
   * const cells = totalCells([], { uom: "EA" })
   * const column = { display: (text: string) => text, unitFrom: O.some("uom") }
   *
   * shownWith("", cells)(column) // => ""
   * ```
   */
  (
    text: string,
    cells: TotalCells
  ): (column: { readonly display: ReviewColumn["display"]; readonly unitFrom: ReviewColumn["unitFrom"] }) => string
  /**
   * Data-first. Displaying stock with the row’s unit.
   *
   * **Example** (Displaying stock with the row’s unit)
   *
   * ```ts
   * import { shownWith } from "@inventory/review/Draft/DraftWords.rules"
   * import { totalCells } from "@inventory/review/Draft/values/TotalCells.value"
   * import * as O from "effect/Option"
   *
   * const cells = totalCells([], { uom: "EA" })
   * const column = { display: (text: string) => text, unitFrom: O.some("uom") }
   *
   * shownWith(column, "120", cells) // => "120 EA"
   * ```
   */
  (
    column: { readonly display: ReviewColumn["display"]; readonly unitFrom: ReviewColumn["unitFrom"] },
    text: string,
    cells: TotalCells
  ): string
} = dual(
  3,
  (
    column: { readonly display: ReviewColumn["display"]; readonly unitFrom: ReviewColumn["unitFrom"] },
    text: string,
    cells: TotalCells
  ): string => {
    if (Str.isEmpty(text)) return text
    const shown = column.display(text)
    return O.match(column.unitFrom, {
      onNone: () => shown,
      onSome: (id) =>
        O.match(TotalCells.text(cells, id), {
          onNone: () => shown,
          onSome: (text) => {
            const unit = ReviewText.comparison(text)
            return Str.isNonEmpty(unit) && PlainNumber.is(ReviewText.comparison(shown)) ? `${shown} ${unit}` : shown
          }
        })
    })
  }
)

/**
 * Words in a "Why?" answer, heading excluded. The region's budget is 25.
 *
 * @category getters
 */
export const whyWordCount = (why: { readonly basis: Why["basis"]; readonly detail: Why["detail"] }): number => {
  const count = (text: string) => A.length(A.filter(Str.split(text, /\s+/), Str.isNonEmpty))
  return count(why.basis) + O.match(why.detail, { onNone: () => 0, onSome: count })
}

/** The most words a "Why?" answer shows, heading excluded. */
const whyWordBudget = 25

const wordsOf = (text: string): ReadonlyArray<string> => A.filter(Str.split(text, /\s+/), Str.isNonEmpty)

/**
 * A "Why?" answer as the screen shows it: whole within 25 words, else cut there with an ellipsis. The cap is for the
 * eye only: a model's longer evidence never holds a row back.
 *
 * **Example** (Showing short evidence without adding detail)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { whyShown } from "@inventory/review/Draft/DraftWords.rules"
 *
 * const shown = whyShown({ basis: "Seven rows use Washer.", detail: O.none() })
 * shown.basis
 * // => "Seven rows use Washer."
 * O.isNone(shown.detail)
 * // => true
 * ```
 *
 * @category formatting
 */
export const whyShown = (why: {
  readonly basis: Why["basis"]
  readonly detail: Why["detail"]
}): { readonly basis: string; readonly detail: O.Option<string> } => {
  const basis = wordsOf(why.basis)
  if (A.length(basis) > whyWordBudget)
    return { basis: `${A.join(A.take(basis, whyWordBudget), " ")}…`, detail: O.none() }
  const left = whyWordBudget - A.length(basis)
  return O.match(why.detail, {
    onNone: () => ({ basis: why.basis, detail: O.none() }),
    onSome: (detail) => {
      const words = wordsOf(detail)
      if (A.length(words) <= left) return { basis: why.basis, detail: O.some(detail) }
      if (left === 0) return { basis: `${why.basis}…`, detail: O.none() }
      return { basis: why.basis, detail: O.some(`${A.join(A.take(words, left), " ")}…`) }
    }
  })
}

/**
 * "1 row", "5 rows".
 *
 * @category formatting
 */
export const rowsWord = (n: number): string => `${n} ${n === 1 ? "row" : "rows"}`

/**
 * A choice's words on its button: the label, its note after a comma, and "(suggested)" when the caller suggests it.
 *
 * @category formatting
 */
export const choiceText = Choice.buttonText

/**
 * The choice the person picked on a row whose `problem.answer` is a `Pick` of choices and whose answer column holds a value the person typed, while the row's value is one of them.
 *
 * @category getters
 */
export const pickedChoice = (view: RowView): O.Option<Choice> =>
  ReviewRow.problemOf(view.row).pipe(
    O.map((problem) => problem.answer),
    O.filter(ProblemAnswer.guards.Pick),
    O.flatMap(({ column, choices }) =>
      O.exists(R.get(view.marks, column), (mark) => CellMark.guards.Applied(mark) && AppliedHow.guards.Typed(mark.how))
        ? O.match(TotalCells.text(view.cells, column), {
            onNone: () => A.findFirst(choices, (choice) => Str.isEmpty(choice.value)),
            onSome: (text) => A.findFirst(choices, (choice) => choice.value === text)
          })
        : O.none()
    )
  )

/**
 * A group heading's button: the change by its `label` (rows that end in different values) or by its value, for the
 * rows ticked under it or, where each row keeps its own answers (`rowAction`) and has no tick, for all of them.
 *
 * @category formatting
 */
export const groupUse = (input: { readonly group: FixGroup; readonly n: number; readonly ticks: boolean }): string => {
  const { group } = input
  const change = GroupHeading.match(group.heading, {
    Value: () => `Use ${valueText(group, group.to)}`,
    Labelled: ({ label }) => `Use ${label}`,
    Mixed: () => "Accept"
  })
  return `${change} ${input.ticks ? `for the ${input.n} ticked` : `for all ${input.n}`}`
}

/**
 * A column's name inside a sentence: lower case, except a name in capitals ("SKU") or one with a capital inside it.
 *
 * @category formatting
 */
export const inSentence = (label: string): string =>
  label === ReviewText.capital(label) || /.[A-Z]/.test(label) ? label : ReviewText.word(label)

/**
 * The button that opens the one field for a value the person types, when the caller gave no `ask`: "Set" and the
 * column's name, so no article has to be guessed ("a item #", "a why" were wrong, and "an SKU" or "a SKU" depends on
 * how it is said). The outcome is named, as every button here names its outcome.
 *
 * **Example** (Turning an item column into an edit prompt)
 *
 * ```ts
 * import { askFor } from "@inventory/review/Draft/DraftWords.rules"
 *
 * askFor("Item #") // => "Set item #"
 * askFor("SKU") // => "Set SKU"
 * ```
 *
 * @category formatting
 */
export const askFor = (label: string): string => `Set ${inSentence(ReviewText.comparison(label))}`

/**
 * How a sentence names a row after "row".
 *
 * @category getters
 */
export const rowName = ReviewRow.nameOf

/** The most of a value a step's label shows, so the label stays within `undoLabelMax` (200) with its words. */
const labelValueMax = 120

/**
 * A value as a step's label names it: whole when short, else its first 119 characters and an ellipsis, so a group
 * choice of a long value never makes a label saved progress cannot keep.
 *
 * **Example** (Keeping a measurement and its unit together)
 *
 * ```ts
 * import { labelValue } from "@inventory/review/Draft/DraftWords.rules"
 *
 * labelValue("40 L") // => "40 L"
 * ```
 *
 * @category formatting
 */
export const labelValue = (value: string): string =>
  Str.length(value) > labelValueMax ? `${Str.takeLeft(value, labelValueMax - 1)}…` : value

/**
 * A count and its noun, one or many: `plural(3, "row", "rows")` is "3 rows".
 *
 * @category formatting
 */
export const plural: {
  /**
   * Data-last: choose both noun forms before counting.
   *
   * **Example** (Counting a single row)
   *
   * ```ts
   * import { plural } from "@inventory/review/Draft/DraftWords.rules"
   *
   * plural("row", "rows")(1)
   * // => "1 row"
   * ```
   */
  (one: string, many: string): (n: number) => string
  /**
   * Data-first: format the supplied count and noun.
   *
   * **Example** (Counting an empty selection)
   *
   * ```ts
   * import { plural } from "@inventory/review/Draft/DraftWords.rules"
   *
   * plural(0, "row", "rows")
   * // => "0 rows"
   * ```
   */
  (n: number, one: string, many: string): string
} = dual(3, (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`)
