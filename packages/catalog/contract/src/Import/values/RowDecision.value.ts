/**
 * What the person decided for one row of a file, as code holds it and as it is stored and sent (its flags). The one
 * thing not to break: a decision saved by an older build still reads, and one saved now looks the same.
 *
 * **Details**
 *
 * decision: 2026-11-29-store-edits-in-item-field-order
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaParser from "effect/SchemaParser"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Struct from "effect/Struct"
import * as Tuple from "effect/Tuple"

import { emptyWhenLeftOut } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"
import { fields } from "../../values/Field.value.ts"
import { RowPlace, RowPlaceKind, hasKeep } from "./RowPlace.value.ts"
import { StoredChoice, StoredChoiceKind } from "./StoredChoice.value.ts"

const bounded = (max: number) => S.String.check(S.isMaxLength(max))

// A field of an item as text: the type a decision has always held, checked against the list of fields (`Field`), so
// a decision can name nothing else. Text, not the literal type, because the screens and the server build decisions
// from columns they hold as text.
const fieldName = S.String.check(S.isPattern(new RegExp(`^(${A.join(fields, "|")})$`)))

// Fields a decision names: each one once.
const fieldList = S.Array(fieldName).check(S.isUnique(), S.isMaxLength(fields.length))

// Values typed by field: at most one a field.
const editsByField = S.Record(fieldName, bounded(32767)).check(S.isMaxProperties(fields.length))

// Each key's description sits on the schema of what is stored, before the key is made optional, so the published
// document, which shows the stored form, keeps it.
// A flag says something only when true, and a list or a record only when it holds something: the stored form leaves
// the key out otherwise, as it always has, so a draft saved by any build reads, and one saved now looks the same.
const noFlag = { empty: false, isEmpty: (flag: boolean) => !flag }
const noFields = { empty: [], isEmpty: A.isReadonlyArrayEmpty }
/**
 * A record says something only when it holds something: its stored form leaves the key out otherwise.
 *
 * @category constants
 */
export const noEdits = { empty: {}, isEmpty: R.isEmptyRecord }

// What the stored `stored` flag can say. Left out, the person has not said (`undecided`).
const StoredFlag = StoredChoiceKind.pick(["Keep", "Replace"])
const isStoredFlag = S.is(StoredFlag)
const storedFlag = S.optionalKey(
  StoredFlag.annotateKey({
    description:
      "For a row whose SKU is stored with other values: keep the stored item (the row is skipped) or replace it with the file's row. Leave it out while the person has not said"
  })
).pipe(
  S.decodeTo(StoredChoiceKind.pick(StoredChoiceKind.literals), {
    decode: SchemaGetter.withDefault<StoredChoiceKind>(Effect.succeed("Undecided")),
    encode: SchemaGetter.transformOptional(O.filter(isStoredFlag))
  }),
  S.withConstructorDefault(Effect.succeed<StoredChoiceKind>("Undecided"))
)

/**
 * What the person has decided about one row: left out, kept over another row with the same SKU, proposals accepted or undone by field, values typed by field, and stored item kept or replaced
 *
 * **Details**
 *
 * A row's decision as it is stored and sent, the flags a draft has always held: left out, kept over
 * another row with the same SKU, proposals accepted or undone by field, values typed by field, and, for a row whose
 * SKU is stored with other values, whether the stored item stays or the file's row replaces it.
 *
 * @category models
 */
export class RowDecisionFlags extends S.Opaque<RowDecisionFlags, { readonly brand: unique symbol }>()(
  S.Struct({
    out: emptyWhenLeftOut(
      S.Boolean.annotateKey({
        description: "True: the person left the row out. Leave the key out for a row that stays in",
        examples: [true]
      }),
      noFlag
    ),
    kept: emptyWhenLeftOut(
      S.Boolean.annotateKey({
        description:
          "True: the person kept this row over another with the same SKU (rows 4 and 10 both say YDR-8742). Leave it out otherwise",
        examples: [true]
      }),
      noFlag
    ),
    accepted: emptyWhenLeftOut(
      fieldList.annotateKey({
        description:
          "Fields whose proposal the person accepted: a rule's, or a stored suggestion's. Leave it out when none was accepted",
        examples: [["unitCost"]]
      }),
      noFields
    ),
    reverted: emptyWhenLeftOut(
      fieldList.annotateKey({
        description:
          "Fields whose fix or proposal the person undid: the file's value stands. Leave it out when nothing was undone. A field also in `accepted` is read as accepted: it was taken again after it was undone",
        examples: [["uom"]]
      }),
      noFields
    ),
    edits: emptyWhenLeftOut(
      editsByField.annotateKey({
        description:
          "Values the person typed, by field. Leave it out when nothing was typed. A key that is no field is not read",
        examples: [{ name: "Steel Tube 1in" }]
      }),
      noEdits
    ),
    stored: storedFlag
  }).pipe(
    $I.annotate("RowDecisionFlags", {
      description:
        "What the person has decided about one row: left out, kept over another row with the same SKU, proposals accepted or undone by field, values typed by field, and stored item kept or replaced"
    })
  )
) {}
export declare namespace RowDecisionFlags {
  /**
   * A row's flags as they are written and sent: only the flags that say something.
   *
   * @category models
   */
  export interface Encoded {
    readonly out?: boolean
    readonly kept?: boolean
    readonly accepted?: ReadonlyArray<string>
    readonly reverted?: ReadonlyArray<string>
    readonly edits?: { readonly [field: string]: string }
    readonly stored?: "Keep" | "Replace"
  }
}

/**
 * The values typed, one pair a field, in the order of the item's fields (`fields`: Name before Unit cost), the order
 * columns have everywhere on screen, whatever order they were typed in. The one order a decision's typed values are stored, sent and said in.
 *
 * **Example** (Showing item edits in field order)
 *
 * ```ts
 * import { editsInFieldOrder } from "@inventory/catalog-contract/Import/values/RowDecision.value"
 *
 * editsInFieldOrder({ unitCost: "4.58", name: "Steel Tube" }) // => [["name", "Steel Tube"], ["unitCost", "4.58"]]
 * ```
 *
 * @category getters
 */
export const editsInFieldOrder = (edits: {
  readonly [field: string]: string
}): ReadonlyArray<readonly [field: string, value: string]> =>
  A.filterMap(
    fields,
    Filter.fromPredicateOption((field) => O.map(R.get(edits, field), (value) => Tuple.make(field, value)))
  )

/**
 * The flags of a decision; the flags' schema leaves out each one that says nothing when it is stored. It reads the
 * parts' `kind` as the data the encoding turns into flags (either side of the schema), not a decoded value's case: so
 * by its field. The typed values are written in the item's field order, so the same values typed in any order are the
 * same stored text. The two lists stay in the order they were pressed in.
 */
const flagsOf = (parts: S.Struct.Encoded<typeof RowDecisionParts.fields>): RowDecisionFlags =>
  RowDecisionFlags.make({
    out: RowPlaceKind.is.LeftOut(parts.place.kind),
    kept: hasKeep(parts),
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
 * For example, when unit and name were undone and unit was accepted again, only name stays undone.
 */
const undoneOnly: {
  (accepted: ReadonlyArray<string>): (reverted: ReadonlyArray<string>) => ReadonlyArray<string>
  (reverted: ReadonlyArray<string>, accepted: ReadonlyArray<string>): ReadonlyArray<string>
} = dual(2, (reverted: ReadonlyArray<string>, accepted: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.filter(reverted, (field) => !A.contains(accepted, field))
)

/**
 * Read the wire's flags, which already dropped unknown edit keys, into the parts used by both constructors.
 */
const partsOfFlags = (flags: RowDecisionFlags) => ({
  place: flags.out
    ? RowPlace.cases.LeftOut.make({ wasKept: flags.kept })
    : flags.kept
      ? RowPlace.cases.Kept.make({})
      : RowPlace.cases.Open.make({}),
  stored: StoredChoiceKind.match(flags.stored, {
    Undecided: (): StoredChoice => StoredChoice.cases.Undecided.make({}),
    Keep: (): StoredChoice => StoredChoice.cases.Keep.make({}),
    Replace: (): StoredChoice => StoredChoice.cases.Replace.make({})
  }),
  accepted: flags.accepted,
  reverted: undoneOnly(flags.reverted, flags.accepted),
  edits: flags.edits
})

// A decision as code holds it. Every part is there, empty when the person said nothing about it, and no field is
// both accepted and undone.
// A decision made in code starts with nothing said: open, the stored item undecided, nothing accepted, undone or typed.
class RowDecisionParts extends S.Opaque<RowDecisionParts, { readonly brand: unique symbol }>()(
  S.Struct({
    place: RowPlace.pipe(S.withConstructorDefault(Effect.succeed(RowPlace.cases.Open.make({})))),
    stored: StoredChoice.pipe(S.withConstructorDefault(Effect.succeed(StoredChoice.cases.Undecided.make({})))),
    accepted: fieldList.pipe(S.withConstructorDefault(Effect.succeed([]))),
    reverted: fieldList.pipe(S.withConstructorDefault(Effect.succeed([]))),
    edits: editsByField.pipe(S.withConstructorDefault(Effect.succeed({})))
  })
    .check(
      S.makeFilter((parts) => A.isReadonlyArrayEmpty(A.intersection(parts.accepted, parts.reverted)), {
        expected: "a decision with no field both accepted and undone"
      })
    )
    .pipe(
      $I.annotate("RowDecisionParts", {
        description: "The parts of a row decision, with no field both accepted and undone."
      })
    )
) {}

// What a generated decision is drawn from: its parts, with no check that a field is not both accepted and undone. The
// fields undone are then the drawn ones not accepted, so every decision generated is one a person can make. Two lists
// of fields drawn on their own often share one, and a save holds up to 50 decisions for each row that waited, so a
// save drawn under the check alone was thrown away often enough to give up.
class DrawnDecision extends S.Opaque<DrawnDecision, { readonly brand: unique symbol }>()(
  S.Struct({
    place: RowPlace,
    stored: StoredChoice,
    accepted: fieldList,
    reverted: fieldList,
    edits: editsByField
  }).pipe($I.annotate("DrawnDecision", { description: "The inputs used to generate the parts of a row decision." }))
) {}

// A decision's parts, read and checked by the parts' own schema, once: the declaration is there for what it generates.
// It is equal as the parts are, field by field, so two decisions compare as they did.
const DecisionParts = S.declareConstructor<RowDecisionParts, (typeof RowDecisionParts)["Encoded"]>()(
  [RowDecisionParts],
  ([parts]) => {
    const decodeParts = SchemaParser.decodeUnknownEffect(parts)
    return (input, _ast, options) => decodeParts(input, options)
  }
).pipe(
  $I.annotate("DecisionParts", {
    description: "A decision's parts, no field both accepted and undone",
    toEquivalence: ([parts]) => parts,
    toCodecArbitrary: () =>
      S.link<RowDecisionParts>()(DrawnDecision, {
        decode: SchemaGetter.transform((drawn: DrawnDecision) =>
          // Checked: no field is both accepted and undone once the undone are only the drawn ones not accepted.
          RowDecisionParts.make(Struct.assign(drawn, { reverted: undoneOnly(drawn.reverted, drawn.accepted) }))
        ),
        encode: SchemaGetter.forbiddenEncoding
      })
  })
)

/**
 * What the person has decided about one row: where it stands, what happens to a stored item with its SKU, the
 * proposals accepted or undone by field, and the values typed by field.
 *
 * **Details**
 *
 * The codec reads and writes the flags a draft has always held (`RowDecisionFlags`), so an older saved decision still reads.
 *
 * What the person decided about one row.
 *
 * @category models
 */
export const RowDecision = RowDecisionFlags.pipe(
  S.decodeTo(
    DecisionParts,
    SchemaTransformation.transform({
      decode: (flags): S.Struct.Encoded<typeof RowDecisionParts.fields> => partsOfFlags(flags),
      encode: flagsOf
    })
  ),
  $I.annotate("RowDecision", {
    description:
      "What the person has decided about one row: where it stands, what happens to a stored item with its SKU, the proposals accepted or undone by field, and the values typed by field."
  })
)
export type RowDecision = typeof RowDecision.Type
export declare namespace RowDecision {
  /**
   * `RowDecision` on the wire.
   *
   * @category models
   */
  export type Encoded = RowDecisionFlags.Encoded
}

/**
 * A decision from the parts that say something; the rest start empty.
 *
 * **Example** (A decision from the parts that say something; the rest start empty)
 *
 * ```ts
 * import { decisionOf } from "@inventory/catalog-contract/Import/values/RowDecision.value"
 *
 * decisionOf({ accepted: ["uom"] }).place.kind // => "Open"
 * ```
 *
 * @category constructors
 */
export const decisionOf = (parts: (typeof RowDecisionParts)["~type.make.in"]): RowDecision =>
  RowDecisionParts.make(parts)

/**
 * The decision of a row the person has said nothing about.
 *
 * @category constants
 */
export const nothingDecided: RowDecision = decisionOf({})

/**
 * A decision as its stored flags: the inverse of `decisionFromFlags`.
 *
 * **Example** (A decision as its stored flags: the inverse of decisionFromFlags)
 *
 * ```ts
 * import { decisionOf } from "@inventory/catalog-contract/Import/values/RowDecision.value"
 * import { decisionToFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
 *
 * decisionToFlags(decisionOf({ accepted: ["uom"] })).accepted // => ["uom"]
 * ```
 *
 * @category converting
 */
export const decisionToFlags = (decision: RowDecision): RowDecisionFlags => flagsOf(decision)

/**
 * The decision the flags say, read as the wire's are (`partsOfFlags`): for the browser's code that builds a decision
 * in the wire's form, and for tests. A flag left out starts empty.
 *
 * **Example** (Remembering that a row was kept before it was left out)
 *
 * ```ts
 * import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
 *
 * const place = decisionFromFlags({ out: true, kept: true }).place
 * place.kind === "LeftOut" && place.wasKept // => true
 * ```
 *
 * @category converting
 */
export const decisionFromFlags = (flags: (typeof RowDecisionFlags)["~type.make.in"]): RowDecision =>
  RowDecisionParts.make(partsOfFlags(RowDecisionFlags.make(flags)))
