/**
 * What the person decided for one row of a file, as code holds it and as it is stored and sent (its flags). The one
 * thing not to break: a decision saved by an older build still reads, and one saved now looks the same.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaParser from "effect/SchemaParser"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Tuple from "effect/Tuple"

import { emptyWhenLeftOut } from "@inventory/kernel/Wire"

import { fields } from "../../values/Field.value.ts"
import { RowPlace, placeKept, placeLeftOut, placeOpen } from "./RowPlace.value.ts"
import { StoredChoice, storedKeep, storedReplace, storedUndecided } from "./StoredChoice.value.ts"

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
/** A record says something only when it holds something: its stored form leaves the key out otherwise. */
export const noEdits = { empty: {}, isEmpty: R.isEmptyRecord }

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
// It is equal as the parts are, field by field, so two decisions compare as they did.
const DecisionParts = S.declareConstructor<RowDecisionParts, (typeof RowDecisionParts)["Encoded"]>()(
  [RowDecisionParts],
  ([parts]) => {
    const decodeParts = SchemaParser.decodeUnknownEffect(parts)
    return (input, _ast, options) => decodeParts(input, options)
  },
  {
    identifier: "DecisionParts",
    description: "A decision's parts, no field both accepted and undone",
    toEquivalence: ([parts]) => parts,
    toCodecArbitrary: () =>
      S.link<RowDecisionParts>()(DrawnDecision, {
        decode: SchemaGetter.transform((drawn: DrawnDecision) =>
          RowDecisionParts.make(
            { ...drawn, reverted: undoneOnly(drawn.reverted, drawn.accepted) },
            { disableChecks: true }
          )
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
