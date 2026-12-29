/**
 * The person's decisions in words: the lines above the review that ask about a row and what each offers, what a match
 * took back, and the decisions named because they were not part of an import.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { WordsShape } from "@beep/locale/Words"

import { ReviewNotice, reviewNotices } from "@inventory/catalog-contract/Import/ReviewNotice.catalog"
import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
import type { MatchTakeBack } from "@inventory/catalog-contract/Import/values/MatchTakeBack.value"
import { RowDecision, editsInFieldOrder } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowPlace, hasKeep } from "@inventory/catalog-contract/Import/values/RowPlace.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { StoredChoice } from "@inventory/catalog-contract/Import/values/StoredChoice.value"
import type { TakenBackKind } from "@inventory/catalog-contract/Import/values/TakenBackKind.value"
import { Field } from "@inventory/catalog-contract/values/Field.value"

import { ReviewScreen, reviewFieldLabel, reviewScreen } from "../Review/ReviewScreen.catalog.ts"
import { takenPartsSentence } from "../Review/TakeBack.rules.ts"
import { sameDecision } from "./Draft.rules.ts"
import type { LineShown } from "./DraftHolds.rules.ts"
import { linesAtOnce } from "./LeftOver.data.ts"
import { Asked } from "./values/Asked.value.ts"
import { Keep } from "./values/Keep.value.ts"
import { LineAction } from "./values/LineAction.value.ts"
import { LineGroup } from "./values/LineGroup.value.ts"
import { LinePick } from "./values/LinePick.value.ts"
import { LinesAction } from "./values/LinesAction.value.ts"
import type { Named } from "./values/Named.value.ts"
import { Side } from "./values/Side.value.ts"

const c = ReviewScreen.cases

/**
 * One decision as the person made it: "left out", "accepted the proposal for Unit cost", "typed Name: Steel Tube".
 * Several parts are joined in the order the review offers them, and typed values in the order of the item's fields
 * (Name before Unit cost) whether the decision is stored or not sent yet, so a line reads the same before and after
 * it is saved.
 */
const decided: {
  (words: WordsShape): (decision: RowDecision) => string
  (decision: RowDecision, words: WordsShape): string
} = dual(2, (decision: RowDecision, words: WordsShape): string => {
  const say = words.say(reviewScreen)
  const fieldLabel = (field: string) => (Field.is(field) ? reviewFieldLabel(words)(field) : field)
  const parts = [
    ...(RowPlace.guards.LeftOut(decision.place)
      ? [say(c.DecisionLeftOut.make({}))]
      : hasKeep(decision)
        ? [say(c.DecisionKeptTwin.make({}))]
        : []),
    ...StoredChoice.match(decision.stored, {
      Undecided: (): ReadonlyArray<string> => [],
      Keep: () => [say(c.DecisionKeptStored.make({}))],
      Replace: () => [say(c.DecisionReplacedStored.make({}))]
    }),
    ...(A.isReadonlyArrayNonEmpty(decision.accepted)
      ? [say(c.DecisionAccepted.make({ fields: A.join(A.map(decision.accepted, fieldLabel), ", ") }))]
      : []),
    ...(A.isReadonlyArrayNonEmpty(decision.reverted)
      ? [say(c.DecisionUndid.make({ fields: A.join(A.map(decision.reverted, fieldLabel), ", ") }))]
      : []),
    ...A.map(editsInFieldOrder(decision.edits), ([field, value]) =>
      say(c.DecisionTyped.make({ field: fieldLabel(field), value }))
    )
  ]
  return A.isReadonlyArrayNonEmpty(parts) ? A.join(parts, "; ") : say(c.DecisionTakenBack.make({}))
})

/**
 * One row's decision in words, or what an empty one means: "left out", "kept the stored item", "no decision".
 *
 * **Example** (Describing a row left out by its reviewer)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
 * import { decisionSentence } from "@inventory/catalog-web/Draft/LeftOver.rules"
 *
 * decisionSentence(O.some(RowDecision.fromFlags({ out: true })))
 * // => "left out"
 * ```
 */
const decisionSentenceFor =
  (words: WordsShape) =>
  (change: O.Option<RowDecision>): string =>
    change.pipe(
      O.filter((decision) => !Eq.equals(decision, RowDecision.fromFlags({}))),
      O.match({ onNone: () => words.say(c.NoDecision.make({}), reviewScreen), onSome: decided(words) })
    )

/**
 * Explain a row’s decision in English.
 *
 * @category formatting
 */
export const decisionSentence = decisionSentenceFor(englishWords)

/**
 * The person's own decision of a row in words, where an empty one is a decision taken back: "left out", "took your
 * decision back". For a line that begins "you" or "yours".
 *
 * **Details**
 *
 * An absent decision means the person took their decision back.
 */
const mineSentence: {
  (words: WordsShape): (change: O.Option<RowDecision>) => string
  (change: O.Option<RowDecision>, words: WordsShape): string
} = dual(2, (change: O.Option<RowDecision>, words: WordsShape): string =>
  O.match(change, {
    onNone: () => words.say(c.DecisionTakenBack.make({}), reviewScreen),
    onSome: decided(words)
  })
)

/**
 * The file place carried by the row identifier, ready to put into a reader’s message.
 *
 * @category converting
 */
export const rowPlaceOf = Str.replace(/^row-/, "")

/** A decision in words, with the server's sentence in brackets where it refused it. */
const sideSentence: {
  (words: WordsShape): (side: Side) => string
  (side: Side, words: WordsShape): string
} = dual(2, (side: Side, words: WordsShape): string => {
  const decision = mineSentence(side.decision, words)
  return O.match(side.refused, {
    onNone: () => decision,
    onSome: (reason) =>
      words.say(
        c.DecisionNotSaved.make({
          decision,
          reason: Str.replace(/\.$/, "")(reason)
        }),
        reviewScreen
      )
  })
})

type RefusedSide = Side & { readonly refused: O.Some<string> }
const isRefused = (side: Side): side is RefusedSide => O.isSome(side.refused)

/** The words of a line with nothing but refused decisions: there is nothing to pick between. */
const refusedSentence: {
  (words: WordsShape): (sides: ReadonlyArray<RefusedSide>) => string
  (sides: ReadonlyArray<RefusedSide>, words: WordsShape): string
} = dual(2, (sides: ReadonlyArray<RefusedSide>, words: WordsShape): string => {
  const say = words.say(reviewScreen)
  return A.match(sides, {
    onEmpty: () => "",
    onNonEmpty: ([one, ...others]) =>
      A.isReadonlyArrayNonEmpty(others)
        ? A.join(
            A.map(
              sides,
              (side) =>
                ` ${say(
                  (side.here ? c.DecisionThisTab : c.DecisionClosedTab).make({
                    decision: sideSentence(side, words)
                  })
                )}`
            ),
            ""
          )
        : ` ${say(
            (one.here ? c.DecisionOneRefusedHere : c.DecisionOneRefusedClosed).make({
              decision: mineSentence(one.decision, words)
            })
          )} ${say(c.DecisionNotSavedNote.make({ reason: one.refused.value }))}`
  })
})

/**
 * The presses a row's line offers: none while this tab's decision of the row is on its way, else its picks, else one
 * press that keeps what the server holds, under the `fallback` label.
 */
const offeredActions = ({
  going,
  picks,
  fallback
}: {
  readonly going: O.Option<unknown>
  readonly picks: ReadonlyArray<LineAction>
  readonly fallback: string
}): ReadonlyArray<LineAction> =>
  O.isSome(going)
    ? []
    : A.isReadonlyArrayNonEmpty(picks)
      ? picks
      : [LineAction.make({ keep: Keep.cases.Theirs.make({}), label: fallback })]

/**
 * One row's line above the review as it is said, with the presses it offers: every answer of the row that is alive, and
 * what the server holds where that is none of them: said as decided since by someone else or another tab only where
 * this tab cannot take it for an earlier decision of the person's (`LineShown.since`), and otherwise as what is saved
 * now. A pick that sends nothing is offered to anyone (a member made view-only too); one that sends the person's
 * decision needs an editor, and a decision the server refused is never offered to be sent. While this tab's decision of
 * the row is on its way, nothing is offered: its answer may change what the server holds, and the line says so.
 *
 * **Details**
 *
 * When the person cannot decide, a disputed row offers no closed tab's answer, and this tab's only where it is not a good one to send. What the server holds is still offered: as theirs to keep where it was decided since, and otherwise as what is saved.
 *
 * @category formatting
 */
export const lineSentence = (input: {
  readonly rowId: string
  readonly line: LineShown
  readonly canDecide: boolean
  readonly words: WordsShape
}): { readonly text: string; readonly actions: ReadonlyArray<LineAction> } => {
  const { canDecide, line, rowId, words } = input
  const say = words.say(reviewScreen)
  const row = say(c.Row.make({ place: rowPlaceOf(rowId) }))
  const { going, moved, since, sides, theirs } = line
  const waits = O.isSome(going) ? ` ${say(c.WaitForDecision.make({}))}` : ""
  const refused = A.filter(sides, isRefused)
  if (refused.length === sides.length) {
    return {
      text: `${row}:${refusedSentence(refused, words)}${waits}`,
      actions: offeredActions({ going, picks: [], fallback: say(c.Dismiss.make({})) })
    }
  }
  const here = A.findFirst(sides, (side) => side.here)
  // A closed tab's decision that is this tab's too (on the line, or on its way) is read once, as this tab's.
  const mine = here.pipe(
    O.filter((own) => Side.isGood(own)),
    O.map((own) => own.decision),
    O.orElse(() => going)
  )
  const closed = A.filter(
    sides,
    (side) => !side.here && !O.exists(mine, (decision) => sameDecision(decision, side.decision))
  )
  const several = closed.length > 1
  const own = O.match(here, {
    onSome: (side) =>
      ` ${say(
        (A.isReadonlyArrayNonEmpty(closed) ? c.DecisionThisTab : c.DecisionYours).make({
          decision: sideSentence(side, words)
        })
      )}`,
    onNone: () =>
      O.match(going, {
        onNone: () => "",
        onSome: (decision) => ` ${say(c.DecisionWaiting.make({ decision: mineSentence(decision, words) }))}`
      })
  })
  const others = A.map(closed, (side, at) => {
    const decision = sideSentence(side, words)
    return ` ${say(several ? c.DecisionClosedTabNumber.make({ number: at + 1, decision }) : c.DecisionClosedTab.make({ decision }))}`
  })
  const saved = O.match(theirs, {
    onNone: () => "",
    onSome: (decision) =>
      ` ${say((since ? c.DecisionSince : c.DecisionSaved).make({ decision: decisionSentenceFor(words)(decision) }))}`
  })
  const rematched = O.match(moved, { onNone: () => "", onSome: (sentence) => ` ${sentence}` })
  const pick: {
    (label: string): (side: Side) => LineAction
    (side: Side, label: string): LineAction
  } = dual(2, (side: Side, label: string): LineAction =>
    LineAction.make({
      keep: Keep.cases.Side.make({ decision: side.decision }),
      label
    })
  )
  const picks: ReadonlyArray<LineAction> = [
    ...A.flatMap(A.fromOption(here), (side) =>
      Side.isGood(side) && !canDecide
        ? []
        : [pick(side, say((Side.isGood(side) && O.isSome(theirs) ? c.UseMine : c.KeepThisTab).make({})))]
    ),
    ...A.flatMap(closed, (side, at) =>
      Side.isGood(side) && canDecide
        ? [pick(side, say(several ? c.UseClosedTabNumber.make({ number: at + 1 }) : c.UseClosedTab.make({})))]
        : []
    ),
    ...(O.isSome(theirs)
      ? [
          LineAction.make({
            keep: Keep.cases.Theirs.make({}),
            label: say((since ? c.KeepTheirs : c.KeepSaved).make({}))
          })
        ]
      : [])
  ]
  return {
    text: `${row}:${saved}${own}${A.join(others, "")}${rematched}${waits}`,
    // What is saved stays: a view-only member, who can send nothing, is never left without a way on.
    actions: offeredActions({ going, picks, fallback: say(c.KeepSaved.make({})) })
  }
}

const askedBy = (line: LineShown): Asked =>
  !A.some(line.sides, Side.isGood)
    ? Asked.Enum.Refused
    : O.isSome(line.theirs)
      ? line.since
        ? Asked.Enum.Since
        : Asked.Enum.Saved
      : Asked.Enum.Tabs

/** A press on every line that offers it, where more than one does. */
const onAll: {
  (action: string, words: WordsShape): (picks: ReadonlyArray<LinePick>) => ReadonlyArray<LinesAction>
  (picks: ReadonlyArray<LinePick>, action: string, words: WordsShape): ReadonlyArray<LinesAction>
} = dual(3, (picks: ReadonlyArray<LinePick>, action: string, words: WordsShape): ReadonlyArray<LinesAction> =>
  picks.length > 1
    ? [
        LinesAction.make({
          label: words.say(c.ActionAll.make({ action, count: picks.length }), reviewScreen),
          picks
        })
      ]
    : []
)

/**
 * The lines above the review by what they ask, each group in the file's order (row 9 before row 10). One press settles
 * many: theirs, or this tab's, for every line of the group that offers it (a refused decision is never sent by one, nor
 * a line settled whose row this tab is still saving, and the button says how many it covers); refused ones are
 * dismissed together.
 *
 * **Details**
 *
 * For a group of 400 disputed rows, a reviewer with permission can apply “Use mine” to all 400 in one action.
 *
 * @category getters
 */
export const lineGroups = (input: {
  readonly lines: R.ReadonlyRecord<string, LineShown>
  readonly canDecide: boolean
  readonly words: WordsShape
}): ReadonlyArray<LineGroup> => {
  const { canDecide, words } = input
  const say = words.say(reviewScreen)
  const ordered = inFileOrder(input.lines)
  return A.flatMap(Asked.literals, (asked): ReadonlyArray<LineGroup> => {
    const of = A.filter(ordered, ([, line]) => askedBy(line) === asked)
    if (!A.isReadonlyArrayNonEmpty(of)) return []
    // A line whose row this tab is still saving offers nothing yet, alone or in one press for many.
    const ready = A.filter(of, ([, line]) => O.isNone(line.going))
    const theirs = A.map(ready, ([rowId]): LinePick => LinePick.make({ rowId, keep: Keep.cases.Theirs.make({}) }))
    const own = A.flatMap(ready, ([rowId, line]) =>
      A.map(
        A.filter(line.sides, (side) => canDecide && side.here && Side.isGood(side)),
        (side): LinePick => LinePick.make({ rowId, keep: Keep.cases.Side.make({ decision: side.decision }) })
      )
    )
    const alls: Record<Asked, ReadonlyArray<LinesAction>> = {
      Since: [...onAll(own, say(c.UseMine.make({})), words), ...onAll(theirs, say(c.KeepTheirs.make({})), words)],
      Saved: [...onAll(own, say(c.UseMine.make({})), words), ...onAll(theirs, say(c.KeepSaved.make({})), words)],
      Tabs: canDecide
        ? onAll(own, say(c.KeepThisTab.make({})), words)
        : onAll(theirs, say(c.KeepSaved.make({})), words),
      Refused: onAll(theirs, say(c.Dismiss.make({})), words)
    }
    const lines = A.map(of, ([rowId, line]) => ({ rowId, ...lineSentence({ rowId, line, canDecide, words }) }))
    return [LineGroup.make({ asked, lines, all: alls[asked] })]
  })
}

/**
 * The lines of one kind as they are drawn: the first `drawn` of them, and the press that draws more, with its words,
 * while some are left (none once all are drawn).
 *
 * **Example** (Showing ten disputed rows at a time)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
 * import { linesDrawn } from "@inventory/catalog-web/Draft/LeftOver.rules"
 *
 * const lines = Array.from({ length: 400 }, (_, i) => i + 1)
 * const page = linesDrawn({ lines, drawn: 10, words: englishWords })
 * page.shown.length
 * // => 10
 * O.getOrThrow(page.more).drawn
 * // => 20
 * ```
 *
 * @category getters
 */
export const linesDrawn = <Line>({
  drawn,
  lines,
  words
}: {
  readonly lines: ReadonlyArray<Line>
  readonly drawn: number
  readonly words: WordsShape
}): {
  readonly shown: ReadonlyArray<Line>
  readonly more: O.Option<{ readonly label: string; readonly drawn: number }>
} => {
  const rest = lines.length - drawn
  return {
    shown: A.take(lines, drawn),
    more:
      rest <= 0
        ? O.none()
        : O.some({
            label: words.say(c.MoreLines.make({ count: rest }), reviewScreen),
            drawn: drawn + linesAtOnce
          })
  }
}

/**
 * What the lines above the review ask, in a sentence, by the kinds there are.
 *
 * **Details**
 *
 * For a single row changed by another person or tab, the prompt asks whose decision should stand.
 *
 * @category formatting
 */
export const linesAskFor =
  (words: WordsShape) =>
  (groups: ReadonlyArray<LineGroup>): string =>
    A.join(
      A.map(groups, ({ asked, lines }) => {
        const cases = {
          Since: c.LinesSince,
          Saved: c.LinesSaved,
          Tabs: c.LinesTabs,
          Refused: c.LinesRefused
        }
        return words.say(cases[asked].make({ count: lines.length }), reviewScreen)
      }),
      " "
    )

/**
 * Explain the decisions waiting above the Review step in English.
 *
 * @category formatting
 */
export const linesAsk = linesAskFor(englishWords)

/**
 * How many rows wait for the person, as the lines' title says it.
 *
 * **Details**
 *
 * The title counts rows across all groups, so three waiting rows produce one total of three.
 *
 * @category formatting
 */
export const linesTitleFor =
  (words: WordsShape) =>
  (groups: ReadonlyArray<LineGroup>): string => {
    const count = A.reduce(groups, 0, (all, group) => all + group.lines.length)
    return words.say(c.LinesTitle.make({ count }), reviewScreen)
  }

/**
 * Count the decisions waiting above Review in English.
 *
 * @category formatting
 */
export const linesTitle = linesTitleFor(englishWords)

/**
 * What a match did to the field whose decisions it took back: matched again, cleared, or moved off its column, led by
 * whoever matched. A match whose event has no recorded name says the same words without it.
 *
 * **Example** (Describing a cleared SKU match without an actor name)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
 * import { matchSentence } from "@inventory/catalog-web/Draft/LeftOver.rules"
 *
 * matchSentence({ by: O.none(), field: "sku", matched: O.none(), reads: O.some(false), words: englishWords })
 * // => "The column of SKU was cleared"
 * ```
 *
 * @category formatting
 */
export const matchSentence = ({
  by,
  field,
  matched,
  reads,
  words
}: Pick<MatchTakeBack, "field" | "matched" | "reads"> & {
  readonly by: O.Option<string>
  readonly words: WordsShape
}): string => {
  // An entry stored before either was kept says the field was matched again.
  const say = words.say(reviewScreen)
  const fieldName = reviewFieldLabel(words)
  const name = fieldName(field)
  const lost = O.exists(reads, (readsOne) => !readsOne)
  const moved = O.filter(matched, (other) => other !== field)
  return O.match(by, {
    onNone: () =>
      O.match(moved, {
        onNone: () => say((lost ? c.MatchCleared : c.MatchAgain).make({ field: name })),
        onSome: (other) =>
          say((lost ? c.MatchGiven : c.MatchGivenAndRead).make({ field: name, other: fieldName(other) }))
      }),
    onSome: (by) =>
      O.match(moved, {
        onNone: () => say((lost ? c.MatchActorCleared : c.MatchActorAgain).make({ by, field: name })),
        onSome: (other) =>
          say((lost ? c.MatchActorGave : c.MatchActorGaveAndRead).make({ by, field: name, other: fieldName(other) }))
      })
  })
}

/**
 * What one match took back, in a sentence: who did what to which field's column, how many decisions of which kind, and
 * on which rows (the first ten by number, the rest counted).
 *
 * **Details**
 *
 * When a new SKU match invalidates two keep-or-replace answers, the sentence names both affected rows.
 */
const takeBackSentenceFor =
  (words: WordsShape) =>
  (taken: MatchTakeBack): string =>
    takenPartsSentence(
      Struct.assign(taken, { lead: matchSentence(Struct.assign(taken, { by: O.some(taken.by), words })), words })
    )

/**
 * Explain what a column match took back in English.
 *
 * @category formatting
 */
export const takeBackSentence = takeBackSentenceFor(englishWords)

/**
 * True when a row's stored decision has that part again: it was decided again since the match took it back.
 *
 * @category predicates
 */
export const decidedAgain: {
  /**
   * Data-last. Distinguishing acceptance from undo.
   *
   * **Example** (Distinguishing acceptance from undo)
   *
   * ```ts
   * import { decidedAgain } from "@inventory/catalog-web/Draft/LeftOver.rules"
   * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   *
   * const decision = RowDecision.fromParts({ accepted: ["uom"] })
   *
   * decidedAgain({ field: "uom", kind: "Undo" })(decision) // => false
   * ```
   */
  (taken: Pick<MatchTakeBack, "field" | "kind">): (decision: RowDecision) => boolean
  /**
   * Data-first. Recognizing a fresh acceptance for the same field.
   *
   * **Example** (Recognizing a fresh acceptance for the same field)
   *
   * ```ts
   * import { decidedAgain } from "@inventory/catalog-web/Draft/LeftOver.rules"
   * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   *
   * const decision = RowDecision.fromParts({ accepted: ["uom"] })
   *
   * decidedAgain(decision, { field: "uom", kind: "Accept" }) // => true
   * ```
   */
  (decision: RowDecision, taken: Pick<MatchTakeBack, "field" | "kind">): boolean
} = dual(2, (decision: RowDecision, taken: Pick<MatchTakeBack, "field" | "kind">): boolean => {
  const again: Record<TakenBackKind, boolean> = {
    Accept: A.contains(decision.accepted, taken.field),
    Undo: A.contains(decision.reverted, taken.field),
    Stored: !StoredChoice.guards.Undecided(decision.stored),
    Twin: hasKeep(decision)
  }
  return again[taken.kind]
})

/**
 * One match's take-back as the line above the review says it, for the rows not decided again since: none once there is
 * no such row left. Only somebody who can decide is told to.
 *
 * **Details**
 *
 * If every affected row has already been decided again, the take-back has no line to show.
 *
 * @category formatting
 */
export const takeBackLine = (input: {
  readonly taken: MatchTakeBack
  readonly decisions: SavedDecisions
  readonly canDecide: boolean
  readonly words: WordsShape
}): O.Option<string> => {
  const { canDecide, decisions, taken, words } = input
  const rows = A.filter(
    taken.rows,
    (rowId) => !O.exists(R.get(decisions, rowId), (decision) => decidedAgain(decision, taken))
  )
  // Rows past the first ones are only counted: whether they were decided again is not known here.
  const count = taken.count - (taken.rows.length - rows.length)
  if (count <= 0) return O.none()
  const after = words.say((canDecide ? c.MatchReadAgain : c.MatchReadNow).make({}), reviewScreen)
  return O.some(`${takeBackSentenceFor(words)(Struct.assign(taken, { rows, count }))} ${after}`)
}

/** A row's number in the file: 12 of "row-12". */
const rowNumber = (id: string): number => Number(Str.replace(/^row-(\d+).*$/, "$1")(id))

/**
 * What is kept by row, in the file's own order: row 9 before row 10.
 *
 * **Example** (What is kept by row, in the file's own order: row 9 before row 10)
 *
 * ```ts
 * import { inFileOrder } from "@inventory/catalog-web/Draft/LeftOver.rules"
 *
 * inFileOrder({ "row-10": "b", "row-9": "a" }) // => [["row-9", "a"], ["row-10", "b"]]
 * ```
 *
 * @category converting
 */
export const inFileOrder = <Kept>(byRow: R.ReadonlyRecord<string, Kept>): ReadonlyArray<readonly [string, Kept]> =>
  A.sort(
    R.toEntries(byRow),
    Order.mapInput(Order.Number, ([id]: readonly [string, Kept]) => rowNumber(id))
  )

/**
 * One decision named: the row as the person knows it, and what they had decided.
 *
 * @category models
 */
export interface NamedLine {
  readonly id: string
  readonly row: string
  readonly decided: string
}

/**
 * The decisions named, one line each, in the file's order: the row as the person knows it, and what they had decided.
 * Whatever else of the same row was alive (a closed tab's decision beside this tab's) is a line of its own after it. A
 * row decided since by someone else or another tab says what is saved instead.
 *
 * **Example** (Preserving the file row number with the decision)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
 * import { Named } from "@inventory/catalog-web/Draft/values/Named.value"
 * import { leftOverLines } from "@inventory/catalog-web/Draft/LeftOver.rules"
 *
 * const named = Named.make({ rows: { "row-12": O.some(RowDecision.fromFlags({ out: true })) }, beside: {}, theirs: {} })
 * A.map(leftOverLines(named), ({ row, decided }) => [row, decided])
 * // => [["Row 12", "left out"]]
 * ```
 */
const leftOverLinesFor =
  (words: WordsShape) =>
  (named: Named): ReadonlyArray<NamedLine> => {
    const say = words.say(reviewScreen)
    return A.flatMap(inFileOrder(named.rows), ([id, change]) => {
      const row = say(c.Row.make({ place: rowPlaceOf(id) }))
      const instead = O.match(R.get(named.theirs, id), {
        onNone: () => "",
        onSome: (theirs) => ` ${say(c.DecisionSavedInstead.make({ decision: decisionSentenceFor(words)(theirs) }))}`
      })
      const beside = O.getOrElse(R.get(named.beside, id), A.empty)
      return [
        { id, row, decided: `${mineSentence(change, words)}${instead}` },
        ...A.map(beside, (other, at) => ({
          id: `${id}:${at}`,
          row,
          decided: say(c.DecisionAnotherTab.make({ decision: mineSentence(other, words) }))
        }))
      ]
    })
  }

/**
 * Describe the remaining decisions in English, one line per saved or pending answer.
 *
 * @category formatting
 */
export const leftOverLines = leftOverLinesFor(englishWords)

/**
 * The decisions named, as one sentence's list: "Row 12: you left out; Row 31: you took your decision back".
 *
 * **Example** (Naming the decision left behind by a confirm)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
 * import { Named } from "@inventory/catalog-web/Draft/values/Named.value"
 * import { namedSentence } from "@inventory/catalog-web/Draft/LeftOver.rules"
 *
 * const named = Named.make({ rows: { "row-12": O.some(RowDecision.fromFlags({ out: true })) }, beside: {}, theirs: {} })
 * namedSentence(named)
 * // => "Row 12: you left out"
 * ```
 *
 * @category formatting
 */
export const namedSentenceFor =
  (words: WordsShape) =>
  (named: Named): string =>
    A.join(
      A.map(leftOverLinesFor(words)(named), (line) =>
        words.say(
          c.NamedDecision.make({
            row: line.row,
            decision: line.decided
          }),
          reviewScreen
        )
      ),
      "; "
    )

/**
 * Describe the named decisions in English.
 *
 * @category formatting
 */
export const namedSentence = namedSentenceFor(englishWords)

/**
 * The rows named, by number alone, in the file's order: "Row 12, row 31".
 *
 * **Example** (The rows named, by number alone, in the file's order: "Row 12, row 31")
 *
 * ```ts
 * import { rowsSentence } from "@inventory/catalog-web/Draft/LeftOver.rules"
 *
 * rowsSentence(["row-31", "row-12"]) // => "Row 12, row 31"
 * ```
 *
 * @category formatting
 */
export const rowsSentenceFor =
  (words: WordsShape) =>
  (rows: ReadonlyArray<string>): string =>
    A.join(
      A.map(A.sort(rows, Order.mapInput(Order.Number, rowNumber)), (id, at) =>
        words.say(
          (at === 0 ? ReviewNotice.cases.Row : ReviewNotice.cases.FollowingRow).make({
            place: Str.replace(/^row-/, "")(id)
          }),
          reviewNotices
        )
      ),
      ", "
    )

/**
 * Summarize remaining rows in English.
 *
 * @category formatting
 */
export const rowsSentence = rowsSentenceFor(englishWords)
