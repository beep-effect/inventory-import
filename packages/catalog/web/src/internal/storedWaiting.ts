/**
 * One import's waiting rows as this browser keeps them: the stored form of the draft's `Waiting`. The one thing not to
 * break: what a reload reads back is what the draft kept, every side of every line and what each may be written over
 * included; and what an older page of the app kept still reads, so nothing it kept is lost.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { emptyWhenLeftOut } from "@inventory/kernel/Wire"

import { Line, Named, Side, Waiting } from "../Draft.state.ts"

const StoredDecision = S.OptionFromNullOr(RowDecision)
type StoredDecisionEncoded = RowDecision.Encoded | null

/** Several decisions of a row, as this browser keeps them. */
const StoredSeveral = StoredDecision.pipe(S.Array)
type StoredSeveralEncoded = ReadonlyArray<StoredDecisionEncoded>

/** One decision of one row, as this browser keeps it. */
export class StoredSide extends S.Opaque<StoredSide, { readonly brand: unique symbol }>()(
  S.Struct({
    decision: StoredDecision,
    madeOn: S.Int,
    dates: emptyWhenLeftOut(S.Record(S.String, S.Int), { empty: {}, isEmpty: R.isEmptyReadonlyRecord }),
    seen: StoredSeveral,
    here: S.Boolean,
    overtaken: S.Boolean,
    refused: S.OptionFromNullOr(S.String)
  }).annotate({
    description: "One decision of a row of the person's the server has not taken, as this browser keeps it"
  })
) {}
export declare namespace StoredSide {
  export interface Encoded {
    readonly decision: StoredDecisionEncoded
    readonly madeOn: number
    readonly dates?: Readonly<Record<string, number>>
    readonly seen: StoredSeveralEncoded
    readonly here: boolean
    readonly overtaken: boolean
    readonly refused: string | null
  }
}

/** One row's line as this browser keeps it: `theirs` left out where nobody decided the row since. */
export class StoredLine extends S.Opaque<StoredLine, { readonly brand: unique symbol }>()(
  S.Struct({
    sides: S.Array(StoredSide),
    theirs: StoredDecision.pipe(S.OptionFromOptionalKey)
  }).annotate({
    description: "One row's line above the review, as this browser keeps it"
  })
) {}
export declare namespace StoredLine {
  export interface Encoded {
    readonly sides: ReadonlyArray<StoredSide.Encoded>
    readonly theirs?: StoredDecisionEncoded
  }
}

/** A closed tab's decision on a row's line, as an older page kept it. */
export class OlderClosed extends S.Opaque<OlderClosed, { readonly brand: unique symbol }>()(
  S.Struct({
    decision: StoredDecision,
    madeOn: S.Int,
    seen: S.OptionFromNullOr(StoredSeveral),
    refused: S.OptionFromNullOr(S.String)
  }).annotate({ description: "A closed tab's decision on a row's line, as an older page kept it" })
) {}
export declare namespace OlderClosed {
  export interface Encoded {
    readonly decision: StoredDecisionEncoded
    readonly madeOn: number
    readonly seen: StoredSeveralEncoded | null
    readonly refused: string | null
  }
}

/** Why a row was held, as an older page kept it. */
const OlderHold = S.Union([
  S.Struct({ kind: S.tag("refused"), reason: S.String }),
  S.Struct({ kind: S.tag("elsewhere"), theirs: StoredDecision }),
  S.Struct({ kind: S.tag("othertab"), thisTab: StoredDecision.pipe(S.OptionFromOptionalKey) })
]).pipe(
  S.annotate({ description: "Why one of the person's rows was held, as an older page kept it" }),
  S.toTaggedUnion("kind")
)
type OlderHoldEncoded =
  | { readonly kind: "refused"; readonly reason: string }
  | { readonly kind: "elsewhere"; readonly theirs: StoredDecisionEncoded }
  | { readonly kind: "othertab"; readonly thisTab?: StoredDecisionEncoded }

/** One row on hold, as an older page kept it. */
export class OlderHeld extends S.Opaque<OlderHeld, { readonly brand: unique symbol }>()(
  S.Struct({
    mine: StoredDecision,
    madeOn: S.Int,
    why: OlderHold,
    closed: OlderClosed.pipe(S.Array, S.OptionFromOptionalKey)
  }).annotate({ description: "One of the person's rows on hold, as an older page kept it" })
) {}
export declare namespace OlderHeld {
  export interface Encoded {
    readonly mine: StoredDecisionEncoded
    readonly madeOn: number
    readonly why: OlderHoldEncoded
    readonly closed?: ReadonlyArray<OlderClosed.Encoded>
  }
}

/**
 * One import's waiting rows as this browser keeps them: what waits (`waits`), the lines, and what was left over
 * (`rows`, `beside`, `theirs`). Read too as an older page of the app kept them: what waited in `rows`, with one revision
 * for all of them or one each (`madeOn`), the values seen apart, and the rows on hold (`held`).
 */
export class WaitingEntry extends S.Opaque<WaitingEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    waits: S.Record(S.String, StoredSide).pipe(S.OptionFromOptionalKey),
    lines: S.Record(S.String, StoredLine).pipe(S.OptionFromOptionalKey),
    confirms: S.Int.pipe(S.OptionFromNullOr, S.OptionFromOptionalKey),
    leftOver: S.Boolean,
    rows: S.Record(S.String, StoredDecision),
    beside: S.Record(S.String, StoredSeveral).pipe(S.OptionFromOptionalKey),
    theirs: S.Record(S.String, StoredDecision).pipe(S.OptionFromOptionalKey),
    madeOn: S.Union([S.Int, S.Record(S.String, S.Int)]),
    seen: S.Record(S.String, StoredSeveral).pipe(S.OptionFromOptionalKey),
    held: S.Record(S.String, OlderHeld).pipe(S.OptionFromOptionalKey),
    fileName: S.OptionFromOptionalKey(S.String)
  }).annotate({ description: "One import's waiting rows as this browser keeps them, current and older forms" })
) {}
export declare namespace WaitingEntry {
  export interface Encoded {
    readonly waits?: Readonly<Record<string, StoredSide.Encoded>>
    readonly lines?: Readonly<Record<string, StoredLine.Encoded>>
    readonly confirms?: number | null
    readonly leftOver: boolean
    readonly rows: Readonly<Record<string, StoredDecisionEncoded>>
    readonly beside?: Readonly<Record<string, StoredSeveralEncoded>>
    readonly theirs?: Readonly<Record<string, StoredDecisionEncoded>>
    readonly madeOn: number | Readonly<Record<string, number>>
    readonly seen?: Readonly<Record<string, StoredSeveralEncoded>>
    readonly held?: Readonly<Record<string, OlderHeld.Encoded>>
    readonly fileName?: string
  }
}

export const StoredWaiting = WaitingEntry.pipe(S.OptionFromNullOr).annotate({
  description: "One import's waiting rows as this browser keeps them; none is no entry"
})
/** The decoded value of `StoredWaiting`. */
export type StoredWaiting = typeof StoredWaiting.Type
export declare namespace StoredWaiting {
  export type Encoded = WaitingEntry.Encoded | null
}

const sideFrom = (stored: StoredSide): Side =>
  Side.make({
    ...stored,
    // Kept between visits, it waited.
    live: false
  })

const sideTo = ({ dates, decision, here, madeOn, overtaken, refused, seen }: Side): StoredSide =>
  StoredSide.make(
    {
      decision,
      madeOn,
      dates,
      seen,
      here,
      overtaken,
      refused
    },
    { disableChecks: true }
  )

/** A side kept before every row carried a revision: the unchanged legacy revision zero lives here. */
class LegacySide extends S.Opaque<LegacySide, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Side.fields,
    madeOn: Side.fields.madeOn.pipe(S.withConstructorDefault(Effect.succeed(0)))
  }).annotate({ description: "A legacy side, whose missing row revision was read as zero" })
) {}

/** A decision an older page kept, with its legacy starting values owned by the side's fields. */
const olderSide = (parts: {
  readonly decision: Side["decision"]
  readonly madeOn: O.Option<number>
  readonly seen: O.Option<Side["seen"]>
  readonly here: boolean
  readonly overtaken: boolean
  readonly refused: O.Option<string>
}): Side => {
  const { madeOn, seen, ...rest } = parts
  const initial = O.match(madeOn, {
    onNone: () => Side.make(LegacySide.make(rest)),
    onSome: (madeOn) => Side.make({ ...rest, madeOn })
  })
  return O.match(seen, { onNone: () => initial, onSome: (seen) => Side.make({ ...initial, seen }) })
}

/**
 * One row on hold as an older page kept it, as its line. A gone tab's decision held beside this tab's own is told by
 * what is not there: kept as the row's own, with this tab's in `thisTab` or (older still) only among the rows that
 * waited, it has no closed tabs' decisions beside it.
 */
const olderLine = (input: {
  readonly held: OlderHeld
  readonly seen: O.Option<Side["seen"]>
  /** This tab's own decision of the row waited beside it. */
  readonly waits: boolean
}): Line => {
  const { held, seen, waits } = input
  const closed = A.map(O.match(held.closed, { onNone: A.empty, onSome: identity }), (one) =>
    olderSide({ ...one, madeOn: O.some(one.madeOn), here: false, overtaken: false })
  )
  const own = (parts: { readonly overtaken: boolean; readonly refused: O.Option<string> }): ReadonlyArray<Side> => [
    olderSide({ decision: held.mine, madeOn: O.some(held.madeOn), seen, here: true, ...parts }),
    ...closed
  ]
  const gone = (refused: O.Option<string>): ReadonlyArray<Side> => [
    olderSide({
      decision: held.mine,
      madeOn: O.some(held.madeOn),
      seen: O.none(),
      here: false,
      overtaken: false,
      refused
    }),
    ...closed
  ]
  return OlderHold.match(held.why, {
    refused: ({ reason }): Line =>
      Line.make({
        sides: waits ? gone(O.some(reason)) : own({ overtaken: false, refused: O.some(reason) }),
        theirs: O.none()
      }),
    elsewhere: ({ theirs }) =>
      Line.make({ sides: own({ overtaken: true, refused: O.none() }), theirs: O.some(theirs) }),
    // This tab's own waits beside the line, or is saved: what is asked about is the others'.
    othertab: ({ thisTab }) =>
      Line.make({
        sides: O.isNone(thisTab) && A.isReadonlyArrayNonEmpty(closed) ? closed : gone(O.none()),
        theirs: O.none()
      })
  })
}

/** The draft's waiting rows from what this browser kept. */
export const toWaiting = (stored: StoredWaiting): O.Option<Waiting> =>
  O.map(stored, (entry): Waiting => {
    const confirms = O.flatten(entry.confirms)
    if (entry.leftOver) {
      const named = O.match(entry.beside, {
        onNone: () => Named.make({ rows: entry.rows }),
        onSome: (beside) => Named.make({ rows: entry.rows, beside })
      })
      const all = O.match(entry.theirs, { onNone: () => named, onSome: (theirs) => Named.make({ ...named, theirs }) })
      return Waiting.make({ rows: {}, lines: {}, confirms, leftOver: O.some(all) })
    }
    const made = entry.madeOn
    const seenOf = (rowId: string): O.Option<Side["seen"]> => O.flatMap(entry.seen, (seen) => R.get(seen, rowId))
    const older = R.map(entry.rows, (decision, rowId) =>
      olderSide({
        decision,
        madeOn: P.isNumber(made) ? O.some(made) : R.get(made, rowId),
        seen: seenOf(rowId),
        here: true,
        overtaken: false,
        refused: O.none()
      })
    )
    const initial = Waiting.make({ rows: older, lines: {}, confirms, leftOver: O.none() })
    const withHeld = O.match(entry.held, {
      onNone: () => initial,
      onSome: (held) => ({
        ...initial,
        lines: R.map(held, (held, rowId) => olderLine({ held, seen: seenOf(rowId), waits: R.has(older, rowId) }))
      })
    })
    const withLines = O.match(entry.lines, {
      onNone: () => withHeld,
      onSome: (lines) => ({
        ...withHeld,
        lines: {
          ...withHeld.lines,
          ...R.map(lines, (line) => Line.make({ sides: A.map(line.sides, sideFrom), theirs: line.theirs }))
        }
      })
    })
    return O.match(entry.waits, {
      onNone: () => withLines,
      onSome: (waits) => ({ ...withLines, rows: { ...withLines.rows, ...R.map(waits, sideFrom) } })
    })
  })

/** The name of the import's file, as it was kept with the rows: none where an older page kept them. */
export const fileNameOf = (stored: StoredWaiting): O.Option<string> => O.flatMap(stored, (entry) => entry.fileName)

/** The draft's waiting rows as this browser keeps them, with the name of the import's file. */
export const toStored: {
  (fileName: O.Option<string>): (waits: O.Option<Waiting>) => StoredWaiting
  (waits: O.Option<Waiting>, fileName: O.Option<string>): StoredWaiting
} = dual(2, (waits: O.Option<Waiting>, fileName: O.Option<string>): StoredWaiting =>
  O.map(waits, (entry) =>
    WaitingEntry.make(
      {
        fileName,
        confirms: O.some(entry.confirms),
        seen: O.none(),
        held: O.none(),
        madeOn: {},
        ...O.match(entry.leftOver, {
          onSome: (named) => ({
            leftOver: true,
            rows: named.rows,
            beside: O.some(named.beside),
            theirs: O.some(named.theirs),
            waits: O.none(),
            lines: O.none()
          }),
          onNone: () => ({
            leftOver: false,
            rows: {},
            beside: O.none(),
            theirs: O.none(),
            waits: O.some(R.map(entry.rows, sideTo)),
            lines: O.some(
              R.map(entry.lines, (line) =>
                StoredLine.make(
                  {
                    sides: A.map(line.sides, sideTo),
                    theirs: line.theirs
                  },
                  { disableChecks: true }
                )
              )
            )
          })
        })
      },
      { disableChecks: true }
    )
  )
)

const asText = S.fromJsonString(StoredWaiting)
const decodeText = S.decodeUnknownOption(asText)
const encodeText = S.encodeOption(asText)

/**
 * Waiting rows read from the text this browser keeps under their key: none where there is none or it cannot be read.
 * For a read that must see the browser's storage as it is now (another tab may have changed it since this page read).
 */
export const waitingFromText = (text: O.Option<string>): O.Option<Waiting> => text.pipe(storedFromText, toWaiting)

/** The entry itself read from that text, with the name of the import's file: none where it cannot be read. */
export const storedFromText = (text: O.Option<string>): StoredWaiting =>
  O.flatMap(text, (text) => O.flatten(decodeText(text)))

/**
 * The waiting rows as they come back after a reload: written as this browser keeps them, and read again.
 *
 * @example keptForm(waiting(draft)) // what `Opened` finds after the page is loaded again
 */
export const keptForm = (waits: O.Option<Waiting>): O.Option<Waiting> =>
  waits.pipe(
    toStored(O.none()),
    encodeText,
    O.flatMap((text) => waitingFromText(O.some(text)))
  )
