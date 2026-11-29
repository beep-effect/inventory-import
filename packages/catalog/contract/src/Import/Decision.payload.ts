/**
 * What the person decided for one row of a file, as code holds it and as it is stored and sent (its flags), the
 * id of one item of a file, and the change to the saved decisions a screen sends.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaParser from "effect/SchemaParser"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Tuple from "effect/Tuple"

import { emptyWhenLeftOut, nullAsNone } from "@inventory/kernel/Wire"

import { fields } from "../values/Field.value.ts"
import { RowId, rowIdPattern } from "../values/RowId.id.ts"
import { RowPlace, placeKept, placeLeftOut, placeOpen } from "./values/RowPlace.value.ts"
import { StoredChoice, storedKeep, storedReplace, storedUndecided } from "./values/StoredChoice.value.ts"
import { TakenBackKind } from "./values/TakenBackKind.value.ts"

const bounded = (max: number) => S.String.check(S.isMaxLength(max))

// A field of an item as text: the type a decision has always held, checked against the list of fields (`Field`), so
// a decision can name nothing else. Text, not the literal type, because the screens and the server build decisions
// from columns they hold as text.
const fieldName = S.String.check(S.isPattern(new RegExp(`^(${A.join(fields, "|")})$`)))

// Fields a decision names: each one once.
const fieldList = S.Array(fieldName).check(S.isUnique(), S.isMaxLength(fields.length))

// Values typed by field: at most one a field.
const editsByField = S.Record(fieldName, bounded(32767)).check(S.isMaxProperties(fields.length))

// A flag says something only when true, and a list or a record only when it holds something: the stored form leaves
// the key out otherwise, as it always has, so a draft saved by any build reads, and one saved now looks the same.
const noFlag = { empty: false, isEmpty: (flag: boolean) => !flag }
const noFields = { empty: [], isEmpty: A.isReadonlyArrayEmpty }
const noEdits = { empty: {}, isEmpty: R.isEmptyRecord }

// What the stored `stored` flag can say. Left out, the person has not said (`undecided`).
const StoredFlag = S.Literals(["keep", "replace"])
const isStoredFlag = S.is(StoredFlag)
const StoredFlagRead = S.Literals(["undecided", "keep", "replace"])
type StoredFlagRead = typeof StoredFlagRead.Type
const storedFlag = S.optionalKey(StoredFlag).pipe(
  S.decodeTo(StoredFlagRead, {
    decode: SchemaGetter.withDefault<StoredFlagRead>(Effect.succeed("undecided")),
    encode: SchemaGetter.transformOptional(O.filter(isStoredFlag))
  }),
  S.withConstructorDefault(Effect.succeed<StoredFlagRead>("undecided"))
)

// A row id as text: the key a draft has always held, checked against the row id's form (`RowId`). A key of any other
// form names no row, so a record drops it and a list refuses it.
const rowKey = S.String.check(S.isPattern(rowIdPattern))

/**
 * A row's decision as it is stored and sent, the flags a draft has always held: left out, kept over
 * another row with the same SKU, proposals accepted or undone by field, values typed by field, and, for a row whose
 * SKU is stored with other values, whether the stored item stays or the file's row replaces it.
 */
export class RowDecisionFlags extends S.Opaque<RowDecisionFlags, { readonly brand: unique symbol }>()(
  S.Struct({
    out: emptyWhenLeftOut(S.Boolean, noFlag).annotateKey({
      description: "True: the person left the row out. Leave the key out for a row that stays in",
      examples: [true]
    }),
    kept: emptyWhenLeftOut(S.Boolean, noFlag).annotateKey({
      description:
        "True: the person kept this row over another with the same SKU (rows 4 and 10 both say YDR-8742). Leave it out otherwise",
      examples: [true]
    }),
    accepted: emptyWhenLeftOut(fieldList, noFields).annotateKey({
      description:
        "Fields whose proposal the person accepted: a rule's, or a stored suggestion's. Leave it out when none was accepted",
      examples: [["unitCost"]]
    }),
    reverted: emptyWhenLeftOut(fieldList, noFields).annotateKey({
      description:
        "Fields whose fix or proposal the person undid: the file's value stands. Leave it out when nothing was undone. A field also in `accepted` is read as accepted: it was taken again after it was undone",
      examples: [["uom"]]
    }),
    edits: emptyWhenLeftOut(editsByField, noEdits).annotateKey({
      description:
        "Values the person typed, by field. Leave it out when nothing was typed. A key that is no field is not read",
      examples: [{ name: "Steel Tube 1in" }]
    }),
    stored: storedFlag.annotateKey({
      description:
        "For a row whose SKU is stored with other values: keep the stored item (the row is skipped) or replace it with the file's row. Leave it out while the person has not said"
    })
  }).annotate({
    identifier: "RowDecision",
    description:
      "What the person has decided about one row: left out, kept over another row with the same SKU, proposals accepted or undone by field, values typed by field, and stored item kept or replaced"
  })
) {}
/** A row's flags as they are written and sent: only the flags that say something. */
export declare namespace RowDecisionFlags {
  export interface Encoded {
    readonly out?: boolean
    readonly kept?: boolean
    readonly accepted?: ReadonlyArray<string>
    readonly reverted?: ReadonlyArray<string>
    readonly edits?: { readonly [field: string]: string }
    readonly stored?: "keep" | "replace"
  }
}

/** A decision's parts as its decoded and its encoded side both have them. */
type DecisionShape = {
  readonly place: { readonly kind: "open" | "kept" } | { readonly kind: "leftOut"; readonly wasKept: boolean }
  readonly stored: { readonly kind: "undecided" | "keep" | "replace" }
  readonly accepted: ReadonlyArray<string>
  readonly reverted: ReadonlyArray<string>
  readonly edits: { readonly [field: string]: string }
}

/**
 * The values typed, one pair a field, in the order of the item's fields (`fields`: Name before Unit cost), the order
 * columns have everywhere on screen, whatever order they were typed in (Benjamin, 2026-11-29: "The item's field
 * order"). The one order a decision's typed values are stored, sent and said in.
 *
 * @example editsInFieldOrder({ unitCost: "4.58", name: "Steel Tube" }) // [["name", "Steel Tube"], ["unitCost", "4.58"]]
 */
export const editsInFieldOrder = (edits: {
  readonly [field: string]: string
}): ReadonlyArray<readonly [field: string, value: string]> =>
  A.flatMap(fields, (field) => A.fromOption(O.map(R.get(edits, field), (value) => Tuple.make(field, value))))

/**
 * The flags of a decision; the flags' schema leaves out each one that says nothing when it is stored. It reads the
 * parts' `kind` as the data the encoding turns into flags (either side of the schema), not a decoded value's case: so
 * by its field. The typed values are written in the item's field order, so the same values typed in any order are the
 * same stored text. The two lists stay in the order they were pressed in.
 */
const flagsOf = (parts: DecisionShape): RowDecisionFlags =>
  RowDecisionFlags.make({
    out: parts.place.kind === "leftOut",
    kept: parts.place.kind === "kept" || (parts.place.kind === "leftOut" && parts.place.wasKept),
    accepted: parts.accepted,
    reverted: parts.reverted,
    edits: R.fromEntries(editsInFieldOrder(parts.edits)),
    stored: parts.stored.kind
  })

/**
 * The fields undone that the person did not take again: a field both accepted and undone was accepted after it was
 * undone (the review region takes a field out of `accepted` when it is undone, and leaves an undone proposal in
 * `reverted` when it is taken again, so the last act was the accept), and the review reads it as accepted (`inForce`
 * in the model's review), so a decision holds it once, as accepted.
 *
 * @example undoneOnly(["uom", "name"], ["uom"]) // ["name"]
 */
const undoneOnly: {
  (accepted: ReadonlyArray<string>): (reverted: ReadonlyArray<string>) => ReadonlyArray<string>
  (reverted: ReadonlyArray<string>, accepted: ReadonlyArray<string>): ReadonlyArray<string>
} = dual(2, (reverted: ReadonlyArray<string>, accepted: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.filter(reverted, (field) => !A.contains(accepted, field))
)

const isFieldName = S.is(fieldName)

/**
 * The flags read once. Flags are the wire's form of a decision, and they reach here from three places: the wire and
 * the store (the schema's decode, where a flag left out is read as empty) and the browser's own code, which builds a
 * decision in that form (`decisionFromFlags`, through the flags' `make`, which starts each flag empty). Past this a
 * decision has every part, so the readers never disagree. A value typed under a key that names no field is not read,
 * as the decision's record of edits drops it.
 */
const partsOfFlags = (flags: RowDecisionFlags) => ({
  out: flags.out,
  kept: flags.kept,
  stored: flags.stored,
  accepted: flags.accepted,
  reverted: undoneOnly(flags.reverted, flags.accepted),
  edits: R.filter(flags.edits, (_value, field) => isFieldName(field))
})

// A decision as code holds it. Every part is there, empty when the person said nothing about it, and no field is
// both accepted and undone.
// A decision made in code starts with nothing said: open, the stored item undecided, nothing accepted, undone or typed.
class RowDecisionParts extends S.Opaque<RowDecisionParts, { readonly brand: unique symbol }>()(
  S.Struct({
    place: RowPlace.pipe(S.withConstructorDefault(Effect.succeed(placeOpen))),
    stored: StoredChoice.pipe(S.withConstructorDefault(Effect.succeed(storedUndecided))),
    accepted: fieldList.pipe(S.withConstructorDefault(Effect.succeed([]))),
    reverted: fieldList.pipe(S.withConstructorDefault(Effect.succeed([]))),
    edits: editsByField.pipe(S.withConstructorDefault(Effect.succeed({})))
  }).check(
    S.makeFilter((parts) => A.isReadonlyArrayEmpty(A.intersection(parts.accepted, parts.reverted)), {
      expected: "a decision with no field both accepted and undone"
    })
  )
) {}

// What a generated decision is drawn from: its parts, with no check that a field is not both accepted and undone. The
// fields undone are then the drawn ones not accepted, so every decision generated is one a person can make. Two lists
// of fields drawn on their own often share one, and a save holds up to 50 decisions for each row that waited, so a
// save drawn under the check alone was thrown away often enough to give up.
class DrawnDecision extends S.Opaque<DrawnDecision, { readonly brand: unique symbol }>()(
  S.Struct({ place: RowPlace, stored: StoredChoice, accepted: fieldList, reverted: fieldList, edits: editsByField })
) {}

// A decision's parts, read and checked by the parts' own schema, once: the declaration is there for what it generates.
// It is equal as the parts are, field by field, so `sameDecision` (`Rematch.rules.ts`) is what it was.
const DecisionParts = S.declareConstructor<RowDecisionParts, (typeof RowDecisionParts)["Encoded"]>()(
  [RowDecisionParts],
  ([parts]) =>
    (input, _ast, options) =>
      SchemaParser.decodeUnknownEffect(parts)(input, options),
  {
    identifier: "DecisionParts",
    description: "A decision's parts, no field both accepted and undone",
    toEquivalence: ([parts]) => parts,
    toCodecArbitrary: () =>
      S.link<RowDecisionParts>()(DrawnDecision, {
        decode: SchemaGetter.transform((drawn: DrawnDecision) =>
          RowDecisionParts.make({ ...drawn, reverted: undoneOnly(drawn.reverted, drawn.accepted) }, { disableChecks: true })
        ),
        encode: SchemaGetter.forbiddenEncoding
      })
  }
)

/**
 * What the person has decided about one row: where it stands, what happens to a stored item with its SKU, the
 * proposals accepted or undone by field, and the values typed by field. Stored and sent as the flags a draft has
 * always held (`RowDecisionFlags`), so a decision saved by an older build still reads.
 */
export const RowDecision = RowDecisionFlags.pipe(
  S.decodeTo(
    DecisionParts,
    SchemaTransformation.transform({
      decode: (flags): (typeof RowDecisionParts)["Encoded"] => {
        const parts = partsOfFlags(flags)
        return {
          place: parts.out
            ? { kind: "leftOut", wasKept: parts.kept }
            : parts.kept
              ? { kind: "kept" }
              : { kind: "open" },
          stored: { kind: parts.stored },
          accepted: parts.accepted,
          reverted: parts.reverted,
          edits: parts.edits
        }
      },
      encode: (parts): RowDecisionFlags => flagsOf(parts)
    })
  )
)
/** The decoded value of `RowDecision`: what the person decided about one row. */
export type RowDecision = typeof RowDecision.Type
/** `RowDecision` on the wire. */
export declare namespace RowDecision {
  export type Encoded = RowDecisionFlags.Encoded
}

/**
 * A decision from the parts that say something; the rest start empty.
 *
 * @example decisionOf({ accepted: ["uom"] }).place.kind // "open"
 */
export const decisionOf = (parts: (typeof RowDecisionParts)["~type.make.in"]): RowDecision =>
  RowDecisionParts.make(parts)

/** The decision of a row the person has said nothing about. */
export const nothingDecided: RowDecision = decisionOf({})

/**
 * A row's decision in a draft: a row the draft does not name has decided nothing. Said once here, so every reader of a
 * draft agrees what a missing row means.
 *
 * @example decisionOfRow({}, "row-7").place.kind // "open"
 */
export const decisionOfRow: {
  (rowId: string): (decisions: SavedDecisions) => RowDecision
  (decisions: SavedDecisions, rowId: string): RowDecision
} = dual(2, (decisions: SavedDecisions, rowId: string): RowDecision =>
  O.match(R.get(decisions, rowId), { onNone: () => nothingDecided, onSome: identity })
)

/**
 * A decision as its stored flags: the inverse of `decisionFromFlags`.
 *
 * @example decisionToFlags(decisionOf({ accepted: ["uom"] })).accepted // ["uom"]
 */
export const decisionToFlags = (decision: RowDecision): RowDecisionFlags => flagsOf(decision)

/**
 * The decision the flags say, read as the wire's are (`partsOfFlags`): for the browser's code that builds a decision
 * in the wire's form, and for tests. A flag left out starts empty.
 *
 * @example decisionFromFlags({ out: true, kept: true }).place // { kind: "leftOut", wasKept: true }
 */
export const decisionFromFlags = (flags: (typeof RowDecisionFlags)["~type.make.in"]): RowDecision => {
  const parts = partsOfFlags(RowDecisionFlags.make(flags))
  return RowDecisionParts.make({
    place: parts.out ? placeLeftOut(parts.kept) : parts.kept ? placeKept : placeOpen,
    stored: parts.stored === "keep" ? storedKeep : parts.stored === "replace" ? storedReplace : storedUndecided,
    accepted: parts.accepted,
    reverted: parts.reverted,
    edits: parts.edits
  })
}

/** Every row's decision by row id (`row-56`). This is the draft the server keeps while the person reviews. */
export const SavedDecisions = S.Record(rowKey, RowDecision)
  .check(S.isMaxProperties(50000))
  .annotate({ description: "Every row's decision by row id (`row-56`)" })
/** The decoded value of `SavedDecisions`: every row's decision by row id (`row-56`). */
export type SavedDecisions = typeof SavedDecisions.Type
/** `SavedDecisions` on the wire. */
export declare namespace SavedDecisions {
  export type Encoded = { readonly [rowId: string]: RowDecision.Encoded }
}

/**
 * The id the review screen, the saved decisions and the commit use for one item of the file: its row's number,
 * and its part when the row holds several items. A row that is one item (no part, or part 0) is "row-56", as it
 * always was; the second item of row 8 is "row-8.2", well inside the 40 characters a decision's key may have.
 *
 * @example
 * rowId({ rowNumber: 56, part: O.none() }) // "row-56"
 * rowId({ rowNumber: 8, part: O.some(2) }) // "row-8.2"
 */
export const rowId = (input: { readonly rowNumber: number; readonly part: O.Option<number> }): RowId =>
  RowId.make(
    O.match(
      O.filter(input.part, (part) => part > 0),
      {
        onNone: () => `row-${input.rowNumber}`,
        onSome: (part) => `row-${input.rowNumber}.${part}`
      }
    )
  )

// A row is either decided again or taken back in one change, never both: the screens make a change from one record
// of rows, so a row that is in both names two things at once.
const clearsNoRowItSets = S.makeFilter(
  (delta: { readonly set: SavedDecisions; readonly clear: ReadonlyArray<string> }) =>
    A.every(delta.clear, (row) => !R.has(delta.set, row)),
  { expected: "no row both in `set` and in `clear`" }
)

/**
 * What changed in the draft since the last save: the rows whose decision is new or different, and the rows whose
 * decision was taken back. Only the difference travels, so two screens deciding different rows do not collide.
 */
export class DecisionDelta extends S.Opaque<DecisionDelta, { readonly brand: unique symbol }>()(
  S.Struct({
    set: SavedDecisions.annotate({
      description: "Decisions that are new or different, by row id (`row-7`)",
      examples: [
        {
          "row-55": decisionOf({ accepted: ["unitCost"] }),
          "row-142": decisionOf({ edits: { name: "Steel Tube 1in" } })
        }
      ]
    }).annotateKey({
      description: "The rows decided since the last save, each with its whole decision",
      messageMissingKey: "Send `set`: the decisions that are new, by row id, or {} for none."
    }),
    clear: S.Array(rowKey)
      .check(S.isUnique(), S.isMaxLength(50000))
      .annotate({
        description: "Row ids (`row-7`) whose decision was taken back: they go back to what the file says",
        examples: [["row-18"]]
      })
      .annotateKey({
        description: "The rows whose decision was undone since the last save",
        messageMissingKey: "Send `clear`: the row ids whose decision was taken back, or [] for none."
      })
  })
    .check(clearsNoRowItSets)
    .annotate({
      identifier: "DecisionDelta",
      description:
        "What changed in the draft since the last save: the rows whose decision is new or different, and the rows whose decision was taken back"
    })
) {}
/** `DecisionDelta` on the wire. */
export declare namespace DecisionDelta {
  export interface Encoded {
    readonly set: SavedDecisions.Encoded
    readonly clear: ReadonlyArray<string>
  }
}

/** A draft's revision: 0 for a draft nobody has changed, one more for every change. Never negative. */
const Revision = S.Int.check(S.isGreaterThanOrEqualTo(0))

// As bounded as the rows it speaks of: one key per row of `set` (or cleared row of a save's `over`), each a row id.
const madeOn = S.Record(rowKey, Revision)
  .check(S.isMaxProperties(50000))
  .annotate({
    description:
      "For each row in `set`, and each row in `over`, the draft's revision the screen held when that row was last decided (`ImportView.revision` as it was read then)",
    examples: [{ "row-55": 11, "row-9": 12 }]
  })
  .annotateKey({
    description:
      "The revision each row's decision was made on. A part of it that rests on a column matched again after that revision is not applied, and the answer names it: an accept or an undone fix of that field, a Replace, Keep-stored or keep-one-of-two after the SKU's column, and a Replace or Keep-stored after another field's column when that changed how the row compares with the stored item. A row of `set` left out counts as made on revision 0, and so does a cleared row named in a save's `over`. A revision later than the draft's is refused",
    messageMissingKey:
      "Send `madeOn`: for each row in `set`, the import's revision as the screen held it when that row was decided."
  })

/**
 * A decision the server did not apply because a column it rests on was matched again after it was made (Benjamin,
 * 2026-11-20, group 3: "Server refuses, says so"). An accept or an undone fix rests on its field's column; a Replace,
 * a Keep-stored and a keep-one-of-two rest on the SKU's column, and a Replace or Keep-stored also on another field's
 * column when the re-match changed how the row compares with the stored item. `field` is the field whose column was
 * matched again. Stored answers from before `kind` existed decode as accepts.
 */
export class StaleAccept extends S.Opaque<StaleAccept, { readonly brand: unique symbol }>()(
  S.Struct({
    rowId: S.String.annotateKey({ description: "The row (`row-7`)" }),
    field: S.String.annotateKey({
      description: "The field whose column was matched again (`unitCost`); for an accept, the field accepted"
    }),
    kind: TakenBackKind.pipe(S.withDecodingDefaultKey(Effect.succeed("accept" as const))).annotateKey({
      description: "What was taken back: an accept, a Replace or Keep-stored, a keep-one-of-two, or an undone fix"
    })
  }).annotate({
    identifier: "StaleAccept",
    description: "A decision made before a column it rests on was matched again: not applied"
  })
) {}
/** `StaleAccept` on the wire. */
export declare namespace StaleAccept {
  export interface Encoded {
    readonly rowId: string
    readonly field: string
    readonly kind?: TakenBackKind.Encoded
  }
}

/**
 * For each row of a save that waited (its first save failed, it was kept across a reload, or a closed tab kept it),
 * the decisions this tab knows the server may hold of it: what the server held when the person began deciding the
 * row, and each decision this tab sent whose fate it does not know; null for no decision, the same as a decision that
 * says nothing. Such a row is written only while what is stored is one of them, or one of them with the parts a match
 * took back since removed, so a decision made elsewhere since is never overwritten unasked (Benjamin, 2026-11-20: "Hold
 * it, show both, ask"). A row not named here is a live press: the last one stands. A key naming no row of `set` or
 * `clear` is not read.
 */
const over = S.Record(rowKey, RowDecision.pipe(S.OptionFromNullOr, S.Array, S.check(S.isMaxLength(50))))
  .check(S.isMaxProperties(50000))
  .annotate({
    description:
      "For each row of the save that waited, the decisions the sender knows the server may hold of it (null for none): the row is written only while one of them is stored"
  })

/** A row of a save that was not written: it waited, and what is stored of it is none of the decisions named in `over`. */
export class DecidedSince extends S.Opaque<DecidedSince, { readonly brand: unique symbol }>()(
  S.Struct({
    rowId: S.String.annotateKey({ description: "The row (`row-7`)" }),
    theirs: RowDecision.pipe(nullAsNone({ description: "The decision stored of it now; null for none" }))
  }).annotate({
    identifier: "DecidedSince",
    description: "A row that waited and was decided otherwise since: not written, with what is stored of it"
  })
) {}
/** `DecidedSince` on the wire. */
export declare namespace DecidedSince {
  export interface Encoded {
    readonly rowId: string
    readonly theirs: RowDecision.Encoded | null
  }
}

/**
 * What a save sends: the decisions made since the last save, and the revision of the draft they were made on. The
 * difference only, so two screens deciding different rows do not collide; what they were made on, so a decision made
 * before a column it rests on was matched again is not applied; and for rows that waited, what they may be written over.
 */
export class SaveRequest extends S.Opaque<SaveRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    madeOn,
    over: emptyWhenLeftOut(over, noEdits),
    ...DecisionDelta.fields
  })
    .check(clearsNoRowItSets)
    .annotate({
      identifier: "SaveRequest",
      description:
        "A save of decisions: the revision of the draft they were made on, the rows whose decision is new or different, and the rows whose decision was taken back"
    })
) {}
/** `SaveRequest` on the wire. */
export declare namespace SaveRequest {
  export interface Encoded {
    readonly madeOn: { readonly [rowId: string]: number }
    readonly over?: { readonly [rowId: string]: ReadonlyArray<RowDecision.Encoded | null> }
    readonly set: SavedDecisions.Encoded
    readonly clear: ReadonlyArray<string>
  }
}

/**
 * What a confirm sends: the revision of the draft its screen shows, and the person's own decisions that screen
 * holds and the server has not been sent yet, with the revision those were made on. Never anybody else's decision,
 * and never one the screen did not show.
 */
export class ConfirmRequest extends S.Opaque<ConfirmRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    revision: Revision.annotate({
      description:
        "The draft's revision as the confirming screen last read it: `ImportView.revision`, or the `revision` a save of this screen's answered with, but only when that save answered `changed: true` with exactly one more than the revision the screen held. Otherwise somebody else's decision may be in it, and the screen reads the import again before it confirms",
      examples: [12]
    }).annotateKey({
      description:
        "The revision of the draft the screen shows. The confirm is written only while the stored draft is still at this revision",
      messageMissingKey: "Send `revision`: the import's revision as this screen last read it."
    }),
    madeOn,
    ...DecisionDelta.fields
  })
    .check(clearsNoRowItSets)
    .annotate({
      identifier: "ConfirmRequest",
      description:
        "A confirm: the draft's revision as the screen shows it, and the decisions made on that screen that are not saved yet (new or different in `set`, taken back in `clear`)"
    })
) {}
/** `ConfirmRequest` on the wire. */
export declare namespace ConfirmRequest {
  export interface Encoded {
    readonly revision: number
    readonly madeOn: { readonly [rowId: string]: number }
    readonly set: SavedDecisions.Encoded
    readonly clear: ReadonlyArray<string>
  }
}
