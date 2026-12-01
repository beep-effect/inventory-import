/**
 * The review's footer: what its one button is, the line beside it, and the import's result once the person confirms.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { ColumnMatch } from "../Region/values/ColumnMatch.value.ts"
import { HeldRow } from "../Region/values/HeldRow.value.ts"
import { ImportChange } from "../Region/values/ImportChange.value.ts"
import { ImportResult } from "../Region/values/ImportResult.value.ts"
import type { ProblemKind } from "../Region/values/ProblemKind.value.ts"
import { ReadyRow } from "../Region/values/ReadyRow.value.ts"
import type { ReviewColumn } from "../Region/values/ReviewColumn.value.ts"
import type { ReviewWords } from "../Region/values/ReviewWords.value.ts"
import { kindsOf, plural, reasonOf } from "./DraftWords.rules.ts"
import { ReviewText } from "./ReviewText.rules.ts"
import type { Counts } from "./values/Counts.value.ts"
import { notImported } from "./values/Counts.value.ts"
import { RowView } from "./values/RowView.value.ts"

// ---------------------------------------------------------------------------------------------------------------
// The footer
// ---------------------------------------------------------------------------------------------------------------

/** What the footer's one button is, by what pressing it would do. */
export type Primary = Data.TaggedEnum<{
  /** Pressing it imports (or, reopened with nothing to add, closes the import). */
  readonly Import: { readonly label: string }
  /** The label names what stands in the way; pressing the button goes there instead of importing. */
  readonly Blocked: { readonly label: string; readonly columnId: string }
  /** Decisions are open and nothing is ready yet: the button says so and cannot be pressed. */
  readonly Idle: { readonly label: string }
  /** Nothing in the file can be imported, and nothing is left to decide: words stand where the button was. */
  readonly Done: { readonly label: string }
}>
export const Primary = Data.taggedEnum<Primary>()

/**
 * The primary button: a verb, the number that will be written, and the noun. A blocker replaces the label. A button
 * that could do nothing is never offered: with decisions open and nothing ready it is idle, and with nothing to
 * import and nothing to decide it gives way to words saying so (`nothingNew` when every row is already there).
 */
export function primary(input: {
  readonly columns: ReadonlyArray<ReviewColumn>
  readonly counts: Counts
  readonly noun: readonly [string, string]
  /** What the button says when nothing is ready and nothing waits for a decision, if that may be confirmed. */
  readonly closing: O.Option<string>
  readonly words: ReviewWords
}): Primary {
  const words = input.words
  return O.match(
    A.findFirst(input.columns, (column) => O.exists(column.match, ColumnMatch.guards.unmatched)),
    {
      onSome: (unmatched) => Primary.Blocked({ label: `Match ${unmatched.label} to import`, columnId: unmatched.id }),
      onNone: () => {
        const { counts } = input
        if (counts.ready === 0) {
          // Reopened to look, with every remaining row left out: there is nothing to add, and the way out is to close.
          if (O.isSome(input.closing) && counts.needs === 0) return Primary.Import({ label: input.closing.value })
          if (counts.needs + counts.blocked > 0) return Primary.Idle({ label: `No ${input.noun[1]} ready yet` })
          return Primary.Done({
            label: counts.total > 0 && counts.stored === counts.total ? words.nothingNew : words.nothingToImport
          })
        }
        return Primary.Import({ label: `Import ${plural(counts.ready, input.noun[0], input.noun[1])}` })
      }
    }
  )
}

/** "Needs you 6, Left out 2": the counts that are not zero, each under the word its tab says. */
const tabTally: {
  (words: ReviewWords): (counts: Counts) => string
  (counts: Counts, words: ReviewWords): string
} = dual(2, (counts: Counts, words: ReviewWords): string =>
  pipe(
    [
      [words.needs, counts.needs],
      [words.cannot, counts.cannot],
      [words.out, counts.out],
      [words.stored, counts.stored]
    ],
    A.filter(([, n]) => n !== 0),
    A.map(([word, n]) => `${word} ${n}`),
    A.join(", ")
  )
)

/** The status line beside the button: what will not be imported, or that everything will. */
export const heldLine = dual<
  (words: ReviewWords) => (counts: Counts) => string,
  (counts: Counts, words: ReviewWords) => string
>(2, (counts, words) => {
  if (counts.total === 0) return ""
  const held = notImported(counts)
  if (held === counts.stored) return counts.stored === 0 ? `All ${counts.total} ${ReviewText.word(words.ready)}` : ""
  // Every row that is not imported is in the number, the ones already there too: it is the download's count.
  return `${held} won't be imported: ${tabTally(counts, words)}`
})

/** The sentence in the confirm step: what will not be written, and why. 25 words at most. */
export function confirmLine(input: {
  readonly counts: Counts
  readonly noun: readonly [string, string]
  readonly words: ReviewWords
}): string {
  const { counts } = input
  const held = notImported(counts)
  return `${plural(held, input.noun[0], input.noun[1])} won't be imported (${tabTally(counts, input.words)}). Your file is not changed.`
}

/** What the caller writes, and what it holds with a reason for each row. */
export function result(input: {
  readonly views: ReadonlyArray<RowView>
  readonly problemKinds: ReadonlyArray<ProblemKind>
  readonly words: ReviewWords
}): ImportResult {
  const kinds = kindsOf(input.problemKinds)
  const ready: Array<ReadyRow> = []
  const held: Array<HeldRow> = []
  for (const view of input.views) {
    if (RowView.guards.ready(view)) {
      const changes = A.getSomes(
        A.map(R.toEntries(view.marks), ([column, mark]) => ImportChange.fromMark(column, mark))
      )
      ready.push(
        ReadyRow.make({
          id: view.row.id,
          line: view.row.line,
          cells: view.written,
          changes,
          kept: O.contains(view.decided, "kept")
        })
      )
    } else {
      const reason = reasonOf({ view, kinds, words: input.words })
      held.push(
        HeldRow.make({
          id: view.row.id,
          line: view.row.line,
          reason,
          decidedBy: RowView.guards.out(view) ? "person" : RowView.guards.stored(view) ? "stored" : "nobody"
        })
      )
    }
  }
  return ImportResult.make({ ready, held })
}
