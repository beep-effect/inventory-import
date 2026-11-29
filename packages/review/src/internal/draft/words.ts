/**
 * The words the review says about a row, a fix and a choice: the reason a row is where it is, the rows left out as
 * CSV, what a button says for a value, and the column a pick writes.
 * The review package's own: `ReviewDraft.rules.ts` hands these on under its own path.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type {
  Choice,
  FixGroup,
  ProblemKind,
  ReviewColumn,
  ReviewWords,
  RowView,
  Why
} from "../../ReviewRegion.schema.ts"
import { ReviewText } from "../ReviewText.rules.ts"
import { TotalCells } from "../schema/totalCells.ts"
import { rowName } from "./standing.ts"

/** What the import will carry, by how each row got ready: the lines of the confirm step. */
export function importSummary(
  views: ReadonlyArray<RowView>
): ReadonlyArray<{ readonly label: string; readonly count: number }> {
  const tally = { accepted: 0, kept: 0, edited: 0, auto: 0, plain: 0 }
  for (const view of views)
    if (view.status === "ready")
      O.match(view.decided, {
        onNone: () => {
          tally.plain += 1
        },
        onSome: (decided) => {
          tally[decided] += 1
        }
      })
  return A.filter(
    [
      { label: "With a fix you accepted", count: tally.accepted },
      { label: "Kept over a row with the same key", count: tally.kept },
      { label: "With a value you typed or chose", count: tally.edited },
      { label: "Fixed by a rule", count: tally.auto },
      { label: "Unchanged from the file", count: tally.plain }
    ],
    (line) => line.count > 0
  )
}

/** The caller's kinds by id. */
export const kindsOf = (kinds: ReadonlyArray<ProblemKind>): HashMap.HashMap<string, ProblemKind> =>
  HashMap.fromIterable(A.map(kinds, (kind) => [kind.id, kind] as const))

/**
 * Why a row is where it is, in one sentence for the person: the caller's reason for a row with a problem (whatever
 * its kind, with a fix or none), else its fix's evidence, else the kind's `help`, else its label; the status word for
 * a row left out or already there; nothing for a ready row.
 */
export const reasonOf = (input: {
  readonly view: RowView
  readonly kinds: HashMap.HashMap<string, ProblemKind>
  readonly words: ReviewWords
}): string => {
  const { view } = input
  const words = input.words
  // Left out because another row was kept: the sentence that names the kept row. Left out by the person: the word.
  if (view.status === "out") return O.match(view.leftOut, { onNone: () => words.out, onSome: (why) => why })
  if (view.status === "stored") return words.stored
  return O.match(view.problem, {
    onNone: () => "",
    onSome: (problem) => {
      if (O.isSome(problem.reason) && Str.isNonEmpty(problem.reason.value)) return problem.reason.value
      // A fix carries the evidence for itself: the next best sentence when the caller gave no reason.
      if (O.isSome(problem.fix) && Str.isNonEmpty(problem.fix.value.why.basis)) return problem.fix.value.why.basis
      return O.match(HashMap.get(input.kinds, problem.kind), {
        onNone: () => problem.kind,
        onSome: (kind) => O.match(kind.help, { onNone: () => kind.label, onSome: (help) => help })
      })
    }
  })
}

const csvField = (text: string): string => (/[",\n]/.test(text) ? `"${Str.replace(/"/g, '""')(text)}"` : text)

/** The rows that will not be imported, as CSV with the reason for each, for the person to fix elsewhere. */
export function heldCsv(input: {
  readonly views: ReadonlyArray<RowView>
  readonly columns: ReadonlyArray<ReviewColumn>
  readonly problemKinds: ReadonlyArray<ProblemKind>
  readonly words: ReviewWords
}): string {
  const kinds = kindsOf(input.problemKinds)
  const lines = [["Row", "Reason", ...A.map(input.columns, (column) => column.label)]]
  for (const view of input.views) {
    if (view.status === "ready") continue
    const reason = reasonOf({ view, kinds, words: input.words })
    lines.push([
      rowName(view.row),
      reason,
      ...A.map(input.columns, (column) =>
        O.match(TotalCells.text(view.original, column.id), { onNone: () => "", onSome: identity })
      )
    ])
  }
  return A.join(
    A.map(lines, (line) => A.join(A.map(line, csvField), ",")),
    "\n"
  )
}

/**
 * A model's guess its guard rated low: a value the file does not hold, on evidence that does not back it (a name
 * with words its description lacks). It is never a row's one-press answer: the row asks the person to type the
 * value, and the guess is offered beside the box with its evidence.
 */
export const weakGuess = (fix: { readonly by: O.Option<string>; readonly confidence: O.Option<string> }): boolean =>
  O.contains(fix.by, "model") && O.contains(fix.confidence, "low")

/**
 * A `low` fix, and one whose source gave no confidence, is a question for the person, not something to accept: asked,
 * never applied in one press or for a group (Benjamin, 2026-11-26, as for a stored proposal with none). Its choices
 * are `to` and the alternatives.
 */
export const choicesOf = (fix: {
  readonly to: string
  readonly confidence: O.Option<string>
  readonly why: { readonly alternatives: ReadonlyArray<string> }
}): O.Option<ReadonlyArray<string>> =>
  O.map(
    O.liftPredicate(fix, (fix) => !O.exists(fix.confidence, (confidence) => confidence !== "low")),
    (fix) => [fix.to, ...fix.why.alternatives]
  )

/** What a button that takes `value` says for it: the fix's own words for the value (`why.labels`), else the value. */
export const valueWords = dual<
  (
    value: string
  ) => (fix: {
    readonly to: string
    readonly why: { readonly alternatives: ReadonlyArray<string>; readonly labels: ReadonlyArray<string> }
  }) => string,
  (
    fix: {
      readonly to: string
      readonly why: { readonly alternatives: ReadonlyArray<string>; readonly labels: ReadonlyArray<string> }
    },
    value: string
  ) => string
>(2, (fix, value) => {
  const at = A.findFirstIndex([fix.to, ...fix.why.alternatives], (candidate) => candidate === value)
  return O.match(
    O.flatMap(at, (at) => A.get(fix.why.labels, at)),
    { onNone: () => value, onSome: (label) => label }
  )
})

/**
 * The column a pick of `value` writes: the fix's own column, or the one its `why.targets` names for that value.
 *
 * @example columnFor({ column: "isActive", to: "false", why: { alternatives: [""], targets: ["isActive", "discontinuedOn"] } }, "") // "discontinuedOn"
 */
export const columnFor = dual<
  (
    value: string
  ) => (fix: {
    readonly column: string
    readonly to: string
    readonly why: { readonly alternatives: ReadonlyArray<string>; readonly targets: ReadonlyArray<string> }
  }) => string,
  (
    fix: {
      readonly column: string
      readonly to: string
      readonly why: { readonly alternatives: ReadonlyArray<string>; readonly targets: ReadonlyArray<string> }
    },
    value: string
  ) => string
>(2, (fix, value) => {
  const at = A.findFirstIndex([fix.to, ...fix.why.alternatives], (candidate) => candidate === value)
  return O.match(
    O.flatMap(at, (at) => A.get(fix.why.targets, at)),
    { onNone: () => fix.column, onSome: (column) => column }
  )
})

/**
 * A cell's text as its column draws it: through `display`, then with the row's unit after a plain number when the
 * column takes its unit from another (`unitFrom`). Empty stays empty.
 *
 * @example shownWith({ id: "quantityOnHand", label: "On hand", unitFrom: "uom" }, "120", { uom: "EA" }) // "120 EA"
 */
export const shownWith = dual<
  (
    text: string,
    cells: TotalCells
  ) => (column: { readonly display: ReviewColumn["display"]; readonly unitFrom: ReviewColumn["unitFrom"] }) => string,
  (
    column: { readonly display: ReviewColumn["display"]; readonly unitFrom: ReviewColumn["unitFrom"] },
    text: string,
    cells: TotalCells
  ) => string
>(3, (column, text, cells) => {
  if (Str.isEmpty(text)) return text
  const shown = column.display(text)
  return O.match(column.unitFrom, {
    onNone: () => shown,
    onSome: (id) =>
      O.match(TotalCells.text(cells, id), {
        onNone: () => shown,
        onSome: (text) => {
          const unit = ReviewText.comparison(text)
          return Str.isNonEmpty(unit) && /^-?\d[\d,]*(\.\d+)?$/.test(ReviewText.comparison(shown))
            ? `${shown} ${unit}`
            : shown
        }
      })
  })
})

/** Words in a "Why?" answer, heading excluded. The region's budget is 25. */
export const whyWords = (why: { readonly basis: Why["basis"]; readonly detail: Why["detail"] }): number => {
  const count = (text: string) => A.length(A.filter(Str.split(text, /\s+/), Str.isNonEmpty))
  return count(why.basis) + O.match(why.detail, { onNone: () => 0, onSome: count })
}

/** "1 row", "5 rows". */
export const rowsWord = (n: number): string => `${n} ${n === 1 ? "row" : "rows"}`

/** A choice's words on its button: the label, its note after a comma, and "(suggested)" when the caller suggests it. */
export const choiceText = (choice: Choice): string =>
  O.match(choice.note, {
    onNone: () => `${choice.label}${choice.suggested ? " (suggested)" : ""}`,
    onSome: (note) => `${choice.label}, ${note}${choice.suggested ? " (suggested)" : ""}`
  })

/** The choice the person picked on a row with `problem.choices`, while the row's value is one of them. */
export const pickedChoice = (view: RowView): O.Option<Choice> => {
  const column = O.flatMap(view.row.problem, (problem) => problem.column)
  const choices = O.flatMap(view.row.problem, (problem) => problem.choices)
  if (O.isNone(column) || O.isNone(choices) || !O.exists(R.get(view.marks, column.value), (mark) => mark.by === "you"))
    return O.none()
  return O.match(TotalCells.text(view.cells, column.value), {
    onNone: () => A.findFirst(choices.value, (choice) => Str.isEmpty(choice.value)),
    onSome: (text) => A.findFirst(choices.value, (choice) => choice.value === text)
  })
}

/**
 * A group heading's button: the change by its `label` (rows that end in different values) or by its value, for the
 * rows ticked under it or, where each row keeps its own answers (`rowAction`) and has no tick, for all of them.
 */
export const groupUse = (input: { readonly group: FixGroup; readonly n: number; readonly ticks: boolean }): string =>
  `${input.group.mixed === true ? "Accept" : `Use ${O.match(input.group.label, { onNone: () => valueWords(input.group, input.group.to), onSome: (label) => label })}`} ${input.ticks ? `for the ${input.n} ticked` : `for all ${input.n}`}`

/** A column's name inside a sentence: lower case, except a name in capitals ("SKU") or one with a capital inside it. */
export const inSentence = (label: string): string =>
  label === ReviewText.capital(label) || /.[A-Z]/.test(label) ? label : ReviewText.word(label)

/**
 * The button that opens the one field for a value the person types, when the caller gave no `ask`: "Set" and the
 * column's name, so no article has to be guessed ("a item #", "a why" were wrong, and "an SKU" or "a SKU" depends on
 * how it is said). The outcome is named, as every button here names its outcome.
 *
 * @example askFor("Item #") // "Set item #"
 * @example askFor("SKU") // "Set SKU"
 */
export const askFor = (label: string): string => `Set ${inSentence(ReviewText.comparison(label))}`
