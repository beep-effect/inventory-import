/**
 * What a draft holds and knows of the server: the rows out and landed, each row's sides, the book they change in, and
 * what the screen shows of them. Its package's own: every transition of the draft reads
 * and changes a draft through it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Combiner from "effect/Combiner"
import * as Filter from "effect/Filter"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"

import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"

import {
  flying,
  hasDecision,
  heldAt,
  heldDecisions,
  landedRows,
  over,
  sameDecision,
  isSettled as settled
} from "./Draft.rules.ts"
import { partsOf, withParts } from "./DraftParts.rules.ts"
import { Line } from "./values/Line.value.ts"
import type { Sides } from "./values/Side.value.ts"
import { Side } from "./values/Side.value.ts"
import type { RowChanges, RowDecision } from "./values/State.value.ts"
import { State } from "./values/State.value.ts"

/**
 * The person's decisions, without when and over what they were made.
 *
 * @category getters
 */
export const changesOf = (sides: Sides): RowChanges => R.map(sides, (side) => side.decision)

/**
 * What the server is known to hold of one row.
 *
 * @category getters
 */
export const knownOf: {
  /**
   * Data-first. Reading an acknowledged take-back.
   *
   * **Example** (Reading an acknowledged take-back)
   *
   * ```ts
   * import { knownOf } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import * as O from "effect/Option"
   *
   * const draft = State.make({ landed: O.some({ rows: { sku: O.none() }, at: 9, said: { sku: 7 } }) })
   *
   * O.isNone(knownOf(draft, "sku")) // => true
   * ```
   */
  (draft: State, rowId: string): O.Option<RowDecision>
  /**
   * Data-last. Looking up a row before the server reports it.
   *
   * **Example** (Looking up a row before the server reports it)
   *
   * ```ts
   * import { knownOf } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import * as O from "effect/Option"
   *
   * const draft = State.make({ landed: O.some({ rows: { sku: O.none() }, at: 9, said: { sku: 7 } }) })
   *
   * O.isNone(knownOf("price")(draft)) // => true
   * ```
   */
  (rowId: string): (draft: State) => O.Option<RowDecision>
} = dual(2, (draft: State, rowId: string): O.Option<RowDecision> =>
  O.match(R.get(landedRows(draft), rowId), {
    onNone: () => R.get(heldDecisions(draft), rowId),
    onSome: identity
  })
)

/**
 * The revision what is known of a row was said at: by an answer since the picture held, or by that picture.
 *
 * @category getters
 */
export const rowSaidAt: {
  /**
   * Data-first. Reading the revision attached to the row.
   *
   * **Example** (Reading the revision attached to the row)
   *
   * ```ts
   * import { rowSaidAt } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import * as O from "effect/Option"
   *
   * const draft = State.make({ landed: O.some({ rows: { sku: O.none() }, at: 9, said: { sku: 7 } }) })
   *
   * rowSaidAt(draft, "sku") // => 7
   * ```
   */
  (draft: State, rowId: string): number
  /**
   * Data-last. Falling back to the held revision for an unmentioned row.
   *
   * **Example** (Falling back to the held revision for an unmentioned row)
   *
   * ```ts
   * import { rowSaidAt } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import * as O from "effect/Option"
   *
   * const draft = State.make({ landed: O.some({ rows: { sku: O.none() }, at: 9, said: { sku: 7 } }) })
   *
   * rowSaidAt("price")(draft) // => 0
   * ```
   */
  (rowId: string): (draft: State) => number
} = dual(2, (draft: State, rowId: string): number =>
  O.match(draft.landed, {
    onNone: () => heldAt(draft),
    onSome: (landed) =>
      R.has(landed.rows, rowId)
        ? O.match(R.get(landed.said, rowId), { onNone: () => landed.at, onSome: identity })
        : heldAt(draft)
  })
)

/**
 * True when what is known of a row is no older than the picture the decision was made on.
 *
 * @category predicates
 */
export const knows: {
  /**
   * Data-first. Recognizing a decision made on the current revision.
   *
   * **Example** (Recognizing a decision made on the current revision)
   *
   * ```ts
   * import { knows } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   *
   * knows(State.make({}), "sku", side) // => true
   * ```
   */
  (draft: State, rowId: string, side: Side): boolean
  /**
   * Data-last. Waiting for a decision made on a later revision.
   *
   * **Example** (Waiting for a decision made on a later revision)
   *
   * ```ts
   * import { knows } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   *
   * const changed = Side.make({ ...side, madeOn: 2 })
   * knows("sku", changed)(State.make({})) // => false
   * ```
   */
  (rowId: string, side: Side): (draft: State) => boolean
} = dual(3, (draft: State, rowId: string, side: Side): boolean => side.madeOn <= rowSaidAt(draft, rowId))

/** True when a match took parts of a decision back, and this is what it left of it. */
const leftByMatch: {
  (after: O.Option<RowDecision>): (before: O.Option<RowDecision>) => boolean
  (before: O.Option<RowDecision>, after: O.Option<RowDecision>): boolean
} = dual(2, (before: O.Option<RowDecision>, after: O.Option<RowDecision>): boolean => {
  const left = partsOf(after)
  return sameDecision(
    withParts(before, (part) => A.contains(left, part)),
    after
  )
})

/**
 * True when what the server holds of a row is, as far as this tab can tell, what this decision stands over: one of the
 * decisions the server may hold of it from this tab, or what a match has left of one: a match that took it back from
 * what was stored, or any match the import had, whose parts the server did not apply when an earlier decision reached
 * it (a save whose answer was lost). The screen knows neither which field a match was of nor on which revision each
 * earlier decision was made, so it takes any part gone where a match was as gone by it; the server, which knows, has
 * the last word when the row is sent. Values do not say who wrote them: a colleague's equal decision reads the same.
 *
 * @category predicates
 */
export const ownEarlier: {
  /**
   * Data-first: the tab's draft, the row, this tab's side of it and the decision the server may hold.
   *
   * **Example** (Recognizing a previously seen empty row)
   *
   * ```ts
   * import { ownEarlier } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   *
   * ownEarlier(State.make({}), "sku", side, O.none()) // => true
   * ```
   */
  (draft: State, rowId: string, side: Side, theirs: O.Option<RowDecision>): boolean
  /**
   * Data-last: the row, the side and the server's decision first, for a pipe over the draft.
   *
   * **Example** (Rejecting an unseen decision before any match)
   *
   * ```ts
   * import { ownEarlier } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   *
   * const changed = Side.make({ ...side, seen: [] })
   * ownEarlier("sku", changed, O.none())(State.make({})) // => false
   * ```
   */
  (rowId: string, side: Side, theirs: O.Option<RowDecision>): (draft: State) => boolean
} = dual(
  4,
  (draft: State, rowId: string, side: Side, theirs: O.Option<RowDecision>): boolean =>
    hasDecision(side.seen, theirs) ||
    ((A.some(draft.takenBack, (taken) => taken.revision > side.madeOn && A.contains(taken.rows, rowId)) ||
      A.some(draft.matches, (match) => match > 0)) &&
      A.some(side.seen, (before) => leftByMatch(before, theirs)))
)

/**
 * True when what the server holds of a row is what this decision stands over, so nobody decided the row since: one of
 * the decisions the server may hold of it, or what a match since has left of one. The server has the last word when the
 * row is sent; this is what the screen says before that.
 *
 * @category predicates
 */
export const standsOver: {
  /**
   * Data-last: the row, the side and the server's decision first, for a pipe over the draft.
   *
   * **Example** (Ignoring a decision another edit has overtaken)
   *
   * ```ts
   * import { standsOver } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   *
   * const changed = Side.make({ ...side, overtaken: true })
   * standsOver("sku", changed, O.none())(State.make({})) // => false
   * ```
   */
  (rowId: string, side: Side, theirs: O.Option<RowDecision>): (draft: State) => boolean
  /**
   * Data-first: the tab's draft, the row, this tab's side of it and the decision the server may hold.
   *
   * **Example** (Keeping a local decision above its predecessor)
   *
   * ```ts
   * import { standsOver } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   *
   * standsOver(State.make({}), "sku", side, O.none()) // => true
   * ```
   */
  (draft: State, rowId: string, side: Side, theirs: O.Option<RowDecision>): boolean
} = dual(
  4,
  (draft: State, rowId: string, side: Side, theirs: O.Option<RowDecision>): boolean =>
    !side.overtaken && ownEarlier(draft, rowId, side, theirs)
)

/**
 * True when the server holds this decision, for certain: no other decision of the row was sent whose fate is not known
 * (such a one may have been written since the picture that says so).
 *
 * @category predicates
 */
export const isHeld: {
  /**
   * Data-first. Recognizing an acknowledged empty decision.
   *
   * **Example** (Recognizing an acknowledged empty decision)
   *
   * ```ts
   * import { isHeld } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   *
   * isHeld(State.make({}), "sku", side) // => true
   * ```
   */
  (draft: State, rowId: string, side: Side): boolean
  /**
   * Data-last. Leaving a newer take-back unconfirmed.
   *
   * **Example** (Leaving a newer take-back unconfirmed)
   *
   * ```ts
   * import { isHeld } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   *
   * const changed = Side.make({ ...side, madeOn: 2 })
   * isHeld("sku", changed)(State.make({})) // => false
   * ```
   */
  (rowId: string, side: Side): (draft: State) => boolean
} = dual(
  3,
  (draft: State, rowId: string, side: Side): boolean =>
    knows(draft, rowId, side) &&
    sameDecision(side.decision, knownOf(draft, rowId)) &&
    A.every(A.drop(side.seen, 1), (one) => sameDecision(one, side.decision))
)

/**
 * The decisions that wait and the lines, changed row by row: copied once, however many rows change.
 *
 * @category models
 */
export interface Book {
  readonly unsent: Record<string, Side>
  readonly lines: Record<string, Line>
  readonly sentBefore: Record<string, ReadonlyArray<O.Option<RowDecision>>>
}

/**
 * Edit a copy of the draft’s pending changes and row history, preserving the original draft.
 *
 * @category combinators
 */
export const editing: {
  /**
   * Data-first. Adding a pending row to the edited draft.
   *
   * **Example** (Adding a pending row to the edited draft)
   *
   * ```ts
   * import { editing } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   * const draft = State.make({})
   *
   * const next = editing(draft, (book) => { book.unsent.sku = side })
   * next.unsent.sku?.here // => true
   * ```
   */
  (draft: State, edit: (book: Book) => void): State
  /**
   * Data-last. Keeping the original draft intact.
   *
   * **Example** (Keeping the original draft intact)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import { editing } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   * const draft = State.make({})
   *
   * editing((book) => { book.unsent.sku = side })(draft)
   * R.keys(draft.unsent) // => []
   * ```
   */
  (edit: (book: Book) => void): (draft: State) => State
} = dual(2, (draft: State, edit: (book: Book) => void): State => {
  const book: Book = { unsent: { ...draft.unsent }, lines: { ...draft.lines }, sentBefore: { ...draft.sentBefore } }
  edit(book)
  return State.make(Struct.assign(draft, book))
})

/**
 * The sides of a row's line: none where it has no line.
 *
 * @category getters
 */
export const sidesOf: {
  /**
   * Data-first. Reading a pending side from its row.
   *
   * **Example** (Reading a pending side from its row)
   *
   * ```ts
   * import { sidesOf } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { Line } from "@inventory/catalog-web/Draft/values/Line.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   * const line = Line.make({ sides: [side], theirs: O.none() })
   *
   * sidesOf({ lines: { sku: line } }, "sku").length // => 1
   * ```
   */
  (book: Pick<State, "lines">, rowId: string): ReadonlyArray<Side>
  /**
   * Data-last. Reading another row without a line.
   *
   * **Example** (Reading another row without a line)
   *
   * ```ts
   * import { sidesOf } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { Line } from "@inventory/catalog-web/Draft/values/Line.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   * const line = Line.make({ sides: [side], theirs: O.none() })
   *
   * sidesOf("price")({ lines: { sku: line } }) // => []
   * ```
   */
  (rowId: string): (book: Pick<State, "lines">) => ReadonlyArray<Side>
} = dual(2, (book: Pick<State, "lines">, rowId: string): ReadonlyArray<Side> =>
  O.match(R.get(book.lines, rowId), { onNone: () => [], onSome: (line) => line.sides })
)

/**
 * A row's decision among those that wait: none where it has none any more.
 *
 * @category combinators
 */
export const putUnsent: {
  /**
   * Data-first. Queueing a local change.
   *
   * **Example** (Queueing a local change)
   *
   * ```ts
   * import { putUnsent, type Book } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   * const book: Book = { unsent: {}, lines: {}, sentBefore: {} }
   *
   * putUnsent(book, "sku", O.some(side))
   * book.unsent.sku?.here // => true
   * ```
   */
  (book: Book, rowId: string, side: O.Option<Side>): void
  /**
   * Data-last. Removing a pending change.
   *
   * **Example** (Removing a pending change)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import { putUnsent, type Book } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   * const book: Book = { unsent: {}, lines: {}, sentBefore: {} }
   *
   * book.unsent.sku = side
   * putUnsent("sku", O.none())(book)
   * R.keys(book.unsent) // => []
   * ```
   */
  (rowId: string, side: O.Option<Side>): (book: Book) => void
} = dual(3, (book: Book, rowId: string, side: O.Option<Side>): void => {
  if (O.isSome(side)) book.unsent[rowId] = side.value
  else delete book.unsent[rowId]
})

/**
 * A row's sides on its line: no line where there are none.
 *
 * @category combinators
 */
export const putLine: {
  /**
   * Data-first. Starting a row history with its first side.
   *
   * **Example** (Starting a row history with its first side)
   *
   * ```ts
   * import { putLine, type Book } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   * const book: Book = { unsent: {}, lines: {}, sentBefore: {} }
   *
   * putLine(book, "sku", [side])
   * book.lines.sku?.sides.length // => 1
   * ```
   */
  (book: Book, rowId: string, sides: ReadonlyArray<Side>): void
  /**
   * Data-last. Dropping a history after its last side is removed.
   *
   * **Example** (Dropping a history after its last side is removed)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import { putLine, type Book } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   * const book: Book = { unsent: {}, lines: {}, sentBefore: {} }
   *
   * putLine(book, "sku", [side])
   * putLine("sku", [])(book)
   * R.keys(book.lines) // => []
   * ```
   */
  (rowId: string, sides: ReadonlyArray<Side>): (book: Book) => void
} = dual(3, (book: Book, rowId: string, sides: ReadonlyArray<Side>): void => {
  if (A.isReadonlyArrayNonEmpty(sides)) {
    book.lines[rowId] = Line.make({ sides, theirs: O.flatMap(R.get(book.lines, rowId), (line) => line.theirs) })
  } else delete book.lines[rowId]
})

/**
 * This tab's own side of a line that can be sent.
 *
 * @category predicates
 */
export const ownSide = (side: Side): boolean => side.here && Side.isGood(side)

/**
 * The person's decision of a row that came after the one that is out: waiting behind it, or on the row's line. None
 * where the one that is out is the latest.
 *
 * @category getters
 */
export const latest: {
  /**
   * Data-first. Preferring an unsent change to its earlier history.
   *
   * **Example** (Preferring an unsent change to its earlier history)
   *
   * ```ts
   * import { latest } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { Line } from "@inventory/catalog-web/Draft/values/Line.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   * const line = Line.make({ sides: [side], theirs: O.none() })
   *
   * const newer = Side.make({ ...side, madeOn: 4 })
   * O.map(latest({ lines: { sku: line }, unsent: { sku: newer } }, "sku"), (s) => s.madeOn) // => O.some(4)
   * ```
   */
  (book: Pick<State, "unsent" | "lines">, rowId: string): O.Option<Side>
  /**
   * Data-last. Recovering the local change from its row history.
   *
   * **Example** (Recovering the local change from its row history)
   *
   * ```ts
   * import { latest } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { Line } from "@inventory/catalog-web/Draft/values/Line.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   * const line = Line.make({ sides: [side], theirs: O.none() })
   *
   * O.map(latest("sku")({ lines: { sku: line }, unsent: {} }), (s) => s.madeOn) // => O.some(0)
   * ```
   */
  (rowId: string): (book: Pick<State, "unsent" | "lines">) => O.Option<Side>
} = dual(2, (book: Pick<State, "unsent" | "lines">, rowId: string): O.Option<Side> =>
  O.orElse(R.get(book.unsent, rowId), () => A.findFirst(sidesOf(book, rowId), ownSide))
)

/**
 * The decision that came after the one that is out, changed where it is: gone where `change` says none.
 *
 * @category combinators
 */
export const changeLatest: {
  /**
   * Data-first. Marking the newest change overtaken.
   *
   * **Example** (Marking the newest change overtaken)
   *
   * ```ts
   * import { changeLatest, type Book } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   * const book: Book = { unsent: {}, lines: {}, sentBefore: {} }
   * book.unsent.sku = side
   *
   * changeLatest(book, "sku", (s) => O.some(Side.make({ ...s, overtaken: true })))
   * book.unsent.sku?.overtaken // => true
   * ```
   */
  (book: Book, rowId: string, change: (side: Side) => O.Option<Side>): void
  /**
   * Data-last. Discarding a pending change.
   *
   * **Example** (Discarding a pending change)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import { changeLatest, type Book } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   * const book: Book = { unsent: {}, lines: {}, sentBefore: {} }
   * book.unsent.sku = side
   *
   * changeLatest("sku", () => O.none())(book)
   * R.keys(book.unsent) // => []
   * ```
   */
  (rowId: string, change: (side: Side) => O.Option<Side>): (book: Book) => void
} = dual(3, (book: Book, rowId: string, change: (side: Side) => O.Option<Side>): void =>
  O.match(R.get(book.unsent, rowId), {
    onSome: (side) => putUnsent(book, rowId, change(side)),
    onNone: () =>
      putLine(
        book,
        rowId,
        A.filterMap(
          sidesOf(book, rowId),
          Filter.fromPredicateOption((side) => (ownSide(side) ? change(side) : O.some(side)))
        )
      )
  })
)

/**
 * This tab's own side of a line, where it stands over what the server holds: the screen shows it.
 *
 * @category getters
 */
export const shownSide: {
  /**
   * Data-first. Showing a local change over an empty server row.
   *
   * **Example** (Showing a local change over an empty server row)
   *
   * ```ts
   * import { shownSide } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Line } from "@inventory/catalog-web/Draft/values/Line.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   * const line = Line.make({ sides: [side], theirs: O.none() })
   *
   * O.isSome(shownSide(State.make({ lines: { sku: line } }), "sku")) // => true
   * ```
   */
  (draft: State, rowId: string): O.Option<Side>
  /**
   * Data-last. Leaving an unrelated row without a displayed change.
   *
   * **Example** (Leaving an unrelated row without a displayed change)
   *
   * ```ts
   * import { shownSide } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Line } from "@inventory/catalog-web/Draft/values/Line.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const side = Side.make({ decision: O.none(), madeOn: 0, here: true, overtaken: false, refused: O.none() })
   * const line = Line.make({ sides: [side], theirs: O.none() })
   *
   * O.isNone(shownSide("price")(State.make({ lines: { sku: line } }))) // => true
   * ```
   */
  (rowId: string): (draft: State) => O.Option<Side>
} = dual(2, (draft: State, rowId: string): O.Option<Side> =>
  A.findFirst(sidesOf(draft, rowId), (side) => ownSide(side) && standsOver(draft, rowId, side, knownOf(draft, rowId)))
)

/**
 * Settled, and with no line: nothing of the person's is in this draft but what the server has.
 *
 * @category predicates
 */
export const holdsNothing = (draft: State): boolean => settled(draft) && R.isEmptyReadonlyRecord(draft.lines)

/**
 * None of the rows that wait is live any more: somebody saved since they were pressed, or it is not known.
 *
 * @category combinators
 */
export const noneLive = (draft: State): State =>
  Struct.assign(draft, {
    unsent: R.map(draft.unsent, (side) => Side.make(Struct.assign(side, { live: false })))
  })

/**
 * A newer picture came: none of the rows that wait or are on their way is live any more. A decision she makes over one
 * on its way rests on it, and her screen showed her own decision there, never what the picture holds: whoever saved
 * that, a colleague's decision that reads as hers or what a match left of hers, the screen cannot tell. It goes over
 * what it was pressed on, and the server, which knows who decided and saved the row, judges it.
 *
 * @category combinators
 */
export const noneLiveSince = (draft: State): State =>
  Struct.assign(noneLive(draft), {
    flight: O.map(draft.flight, (flight) =>
      Struct.assign(flight, {
        rows: R.map(flight.rows, (side) => Side.make(Struct.assign(side, { live: false })))
      })
    )
  })

/**
 * She decided these rows again: a stray's answer owes nothing of them any more, whatever became of that decision.
 *
 * @category combinators
 */
export const decidedAgain: {
  /**
   * Data-first. Clearing a newly decided row from the outstanding reply.
   *
   * **Example** (Clearing a newly decided row from the outstanding reply)
   *
   * ```ts
   * import { decidedAgain } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Stray } from "@inventory/catalog-web/Draft/values/Stray.value"
   *
   * const draft = State.make({ strays: { save: Stray.make({ rows: {}, owed: ["sku", "price"] }) } })
   *
   * decidedAgain(draft, ["sku"]).strays.save?.owed // => ["price"]
   * ```
   */
  (draft: State, rows: ReadonlyArray<string>): State
  /**
   * Data-last. Keeping rows outside the new decision.
   *
   * **Example** (Keeping rows outside the new decision)
   *
   * ```ts
   * import { decidedAgain } from "@inventory/catalog-web/Draft/DraftHolds.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Stray } from "@inventory/catalog-web/Draft/values/Stray.value"
   *
   * const draft = State.make({ strays: { save: Stray.make({ rows: {}, owed: ["sku", "price"] }) } })
   *
   * decidedAgain(["stock"])(draft).strays.save?.owed // => ["sku", "price"]
   * ```
   */
  (rows: ReadonlyArray<string>): (draft: State) => State
} = dual(2, (draft: State, rows: ReadonlyArray<string>): State =>
  R.isEmptyReadonlyRecord(draft.strays)
    ? draft
    : Struct.assign(draft, {
        strays: R.map(draft.strays, (stray) =>
          Struct.assign(stray, {
            owed: A.filter(stray.owed, (rowId) => !A.contains(rows, rowId))
          })
        )
      })
)

// -- What the screen shows -------------------------------------------------------------------------------------------

const latestChanges = R.makeReducerUnion<string, RowChanges[string]>(Combiner.last())

/**
 * The person's changes that are not in a picture the screen has read yet, the latest over the earliest.
 *
 * @category getters
 */
export const mine = (draft: State): RowChanges =>
  latestChanges.combineAll([
    landedRows(draft),
    changesOf(flying(draft)),
    changesOf(draft.unsent),
    R.filterMap(draft.lines, (_line, rowId) =>
      O.match(shownSide(draft, rowId), {
        onNone: () => Result.failVoid,
        onSome: (side) => Result.succeed(side.decision)
      })
    )
  ])

/**
 * What the screen shows: the server's decisions as held, with the person's own changes over them.
 *
 * @category getters
 */
export const shown = (draft: State): SavedDecisions => over(heldDecisions(draft), mine(draft))

/**
 * A line as the screen draws it, with this tab's decision of the row that is on its way (`going`: the line's picks wait
 * for its answer, which may change what the server holds), and whether what the server holds is somebody else's or
 * another tab's (`since`). It is not where this tab's own decision of the row stands over it: the server holds, as far
 * as this tab can tell, an earlier decision of the person's or what a match left of one, and could not tell it from
 * somebody else's. The line then says what is saved, and not who saved it. `moved` is the sentence that a column was
 * matched again under a decision shown without the parts made for it.
 *
 * @category models
 */
export interface LineShown extends Pick<Line, "sides" | "theirs"> {
  readonly going: O.Option<O.Option<RowDecision>>
  readonly since: boolean
  readonly moved: O.Option<string>
}

/**
 * The lines above the review, as the screen draws them.
 *
 * @category getters
 */
export const linesShown = (draft: State): R.ReadonlyRecord<string, LineShown> =>
  R.map(draft.lines, (line, rowId) =>
    Struct.assign(line, {
      going: O.map(R.get(flying(draft), rowId), (side) => side.decision),
      moved: O.none(),
      // Said as somebody else's or another tab's only against a decision of this tab's that does not stand over it, over
      // a picture that says what the matches took back: with none, this tab may have written it itself, and the line
      // says what is saved. An answer newer than the picture held says what is stored, not what a match in between took
      // back of hers: until a picture of that revision is read, the line says what is saved too.
      since: O.exists(line.theirs, (theirs) => {
        const own = A.filter(line.sides, (side) => side.here && Side.isGood(side))
        return (
          O.isSome(draft.held) &&
          rowSaidAt(draft, rowId) <= heldAt(draft) &&
          A.isReadonlyArrayNonEmpty(own) &&
          !A.some(own, (side) =>
            ownEarlier(
              draft,
              rowId,
              Side.make(
                Struct.assign(side, {
                  seen: [...side.seen, ...O.getOrElse(R.get(draft.sentBefore, rowId), A.empty)]
                })
              ),
              theirs
            )
          )
        )
      })
    })
  )
