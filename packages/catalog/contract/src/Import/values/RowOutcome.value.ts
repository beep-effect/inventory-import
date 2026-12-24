/**
 * What the confirms did with one row of the file: the five outcomes by `outcome`, the most a reason may have, and
 * the readers of a stored outcome row.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import type { WordsShape } from "@beep/locale/Words"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { absentAsNone, codecStatics } from "@beep/schema/Wire"

import { maxPart } from "../../Staging/Staged.read.ts"
import { $I } from "../../internal/identity.ts"
import { RowNumber } from "../../values/RowNumber.value.ts"
import { reviewFailures } from "../ReviewFailure.catalog.ts"
import { englishWords, fitReasonText, maxReason, rowReasons } from "../RowReason.catalog.ts"
import { DecidedBy } from "./DecidedBy.value.ts"
import { OutcomeKind } from "./OutcomeKind.value.ts"
import { ReviewFailure } from "./ReviewFailure.value.ts"
import { RowReason } from "./RowReason.value.ts"
import { UnsettledOutcome } from "./UnsettledOutcome.value.ts"

// What every outcome says of its row: where it is in the file and what it is called.
const outcomeRow = {
  rowNumber: RowNumber.pipe(S.annotateKey({ description: "The row as Excel numbers it", examples: [7] })),
  part: S.Int.check(S.isBetween({ minimum: 1, maximum: maxPart })).pipe(
    absentAsNone({
      description:
        "Which of its row's items this is (1, 2, ...), when the row holds several; left out for a row that is one item"
    })
  ),
  sku: S.String.pipe(S.annotateKey({ description: "The item's SKU as the row gives it", examples: ["RJS-3545"] })),
  name: S.String.pipe(
    S.annotateKey({ description: "The row's name, as the result lists it", examples: ["Nylon Coil"] })
  )
}
/**
 * The most characters a reason may have, counted in UTF-16 units as a store and Excel count them: what a confirm
 * plans, what the outcome rows store and what the result reads. One number for all three, so a reason written today
 * always reads back as written, and only one a past version wrote, quoting whole cells, is ever read shortened.
 *
 * @category constants
 */
export { maxReason } from "../RowReason.catalog.ts"

// Text as stored: a reason written before a rule on its form existed must still read, so only its length is held.
/**
 * The original wording or recorded reasons for a confirmed row outcome.
 *
 * @see {@link OutcomeReason.Encoded} for the cases tagged `AsWritten` and `RowReasons`
 * @category models
 */
export const OutcomeReason = S.Union([
  S.Struct({ ...ReviewFailure.cases.AsWritten.fields, text: S.String.check(S.isMaxLength(maxReason)) }),
  ReviewFailure.cases.AlreadyStoredAtWrite,
  ReviewFailure.cases.ChangedAfterConfirm,
  ReviewFailure.cases.KeptChangedSince,
  S.TaggedStruct("RowReasons", {
    reasons: S.Array(RowReason).annotateKey({ description: "The ordered reasons from the confirmed review" }),
    // Earlier confirms stored no outcome: their reasons decode with none, and their rows cannot be split.
    unsettled: UnsettledOutcome.pipe(
      S.annotateKey({
        description:
          "What the review said of a row nobody settled: Needs a decision or Cannot import. Left out for a row a " +
          "person left out, one already there, and every row an import confirmed before the outcome was kept"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  })
]).pipe(
  $I.annotate("OutcomeReason", {
    description: "The original wording or recorded reasons for a confirmed row outcome."
  }),
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({
    /** The reason as the outcome rows store it: its JSON text. */
    FromJson: S.fromJsonString(schema).pipe(withStatics(codecStatics))
  }))
)
export type OutcomeReason = typeof OutcomeReason.Type
export declare namespace OutcomeReason {
  /**
   * The encoded form accepted by the `OutcomeReason` schema.
   *
   * @see {@link OutcomeReason} for the schema that checks the cases tagged `AsWritten` and `RowReasons`
   * @category models
   */
  export type Encoded =
    | Extract<
        ReviewFailure.Encoded,
        { readonly _tag: "AsWritten" | "AlreadyStoredAtWrite" | "ChangedAfterConfirm" | "KeptChangedSince" }
      >
    | {
        readonly _tag: "RowReasons"
        readonly reasons: ReadonlyArray<RowReason.Encoded>
        readonly unsettled?: UnsettledOutcome.Encoded
      }
}

/**
 * A row can carry old literal words, a write outcome, or the ordered reasons found in review.
 *
 * @category formatting
 */
export const sayOutcomeReason =
  (words: WordsShape) =>
  (reason: OutcomeReason): string => {
    if (OutcomeReason.guards.AsWritten(reason)) return reason.text
    return OutcomeReason.guards.RowReasons(reason)
      ? fitReasonText(words)(A.map(reason.reasons, words.say(rowReasons)))
      : words.say(reason, reviewFailures)
  }

/**
 * Render a row outcome reason for a reader using the English catalog.
 *
 * @category formatting
 */
export const englishOutcomeReason = (reason: OutcomeReason | string): string =>
  typeof reason === "string" ? reason : sayOutcomeReason(englishWords)(reason)

class RowCreated extends S.Opaque<RowCreated, { readonly brand: unique symbol }>()(
  S.Struct({ outcome: S.tag("Created"), ...outcomeRow }).pipe(
    $I.annotate("RowCreated", {
      description: "The row created an item, which the organization still has"
    })
  )
) {}

class RowUpdated extends S.Opaque<RowUpdated, { readonly brand: unique symbol }>()(
  S.Struct({ outcome: S.tag("Updated"), ...outcomeRow }).pipe(
    $I.annotate("RowUpdated", {
      description: "The row replaced a stored item with the same SKU, as the person chose"
    })
  )
) {}

class RowAlready extends S.Opaque<RowAlready, { readonly brand: unique symbol }>()(
  S.Struct({ outcome: S.tag("Already"), ...outcomeRow, reason: OutcomeReason }).pipe(
    $I.annotate("RowAlready", {
      description: "The row's SKU was already there: nothing was written for it"
    })
  )
) {}

class RowNotImported extends S.Opaque<RowNotImported, { readonly brand: unique symbol }>()(
  S.Struct({ outcome: S.tag("NotImported"), ...outcomeRow, reason: OutcomeReason, decidedBy: DecidedBy }).pipe(
    $I.annotate("RowNotImported", {
      description: "The row was not imported: a person left it out, or nobody had settled it"
    })
  )
) {}

class RowTakenBack extends S.Opaque<RowTakenBack, { readonly brand: unique symbol }>()(
  S.Struct({ outcome: S.tag("TakenBack"), ...outcomeRow }).pipe(
    $I.annotate("RowTakenBack", {
      description:
        "A take-back removed the item the row created, or put back as it was the stored item the row replaced"
    })
  )
) {}

/**
 * What the confirms did with one row of the file
 *
 * **Details**
 *
 * What the confirms did with one row of the file, by `outcome`. Only a row that was already there or not imported
 * has a reason, and only one that was not imported says who decided. Branch with `RowOutcome.match`.
 *
 *
 *
 * @see {@link RowOutcome.Encoded} for the input alternatives including `Created.Encoded` and `Updated.Encoded`
 * @category models
 */
export const RowOutcome = OutcomeKind.mapMembers(() =>
  Tuple.make(RowCreated, RowUpdated, RowAlready, RowNotImported, RowTakenBack)
).pipe(
  $I.annotate("RowOutcome", { description: "What the confirms did with one row of the file" }),
  S.toTaggedUnion("outcome"),
  withStatics((Cases) => {
    type Cases = typeof Cases.Type
    return {
      Collection: Cases.pipe(
        S.Array,
        withStatics(() => ({
          /** Count the rows with each of the five outcomes. */
          countOutcomes: (values: ReadonlyArray<Cases>) => ({
            created: A.countBy(values, Cases.isAnyOf(["Created"])),
            updated: A.countBy(values, Cases.isAnyOf(["Updated"])),
            already: A.countBy(values, Cases.isAnyOf(["Already"])),
            notImported: A.countBy(values, Cases.isAnyOf(["NotImported"])),
            takenBack: A.countBy(values, Cases.isAnyOf(["TakenBack"]))
          })
        }))
      ),
      outcomeReasonOf: (row: Cases): O.Option<string> =>
        Cases.guards.Already(row) || Cases.guards.NotImported(row) ? O.some(englishOutcomeReason(row.reason)) : O.none()
    }
  })
)
export type RowOutcome = typeof RowOutcome.Type
export declare namespace RowOutcome {
  /**
   * `RowOutcome` on the wire.
   *
   * @see {@link RowOutcome} for the schema that distinguishes the cases including `Created.Encoded` and `Updated.Encoded`
   * @category models
   */
  export type Encoded = Created.Encoded | Updated.Encoded | Already.Encoded | NotImported.Encoded | TakenBack.Encoded
  /**
   * What every outcome says of its row.
   *
   * @category models
   */
  export interface Row {
    readonly rowNumber: number
    readonly part?: number
    readonly sku: string
    readonly name: string
  }
  /**
   * An imported row that created an item. See `Encoded` for the serialized fields.
   *
   * @category models
   */
  export namespace Created {
    /**
     * The `Created` case of `RowOutcome` in its serialized form, with `outcome`.
     *
     * @category models
     */
    export interface Encoded extends Row {
      readonly outcome: "Created"
    }
  }
  /**
   * An imported row that changed a stored item. See `Encoded` for the serialized fields.
   *
   * @category models
   */
  export namespace Updated {
    /**
     * The `Updated` case of `RowOutcome` in its serialized form, with `outcome`.
     *
     * @category models
     */
    export interface Encoded extends Row {
      readonly outcome: "Updated"
    }
  }
  /**
   * A row that already matched, together with its reason. See `Encoded` for the serialized fields.
   *
   * @category models
   */
  export namespace Already {
    /**
     * The `Already` case of `RowOutcome` in its serialized form, with `outcome`, `reason`.
     *
     * @category models
     */
    export interface Encoded extends Row {
      readonly outcome: "Already"
      readonly reason: OutcomeReason.Encoded
    }
  }
  /**
   * A skipped row with the reason and who made the decision. See `Encoded` for the serialized fields.
   *
   * @category models
   */
  export namespace NotImported {
    /**
     * The `NotImported` case of `RowOutcome` in its serialized form, with `outcome`, `reason`, `decidedBy`.
     *
     * @category models
     */
    export interface Encoded extends Row {
      readonly outcome: "NotImported"
      readonly reason: OutcomeReason.Encoded
      readonly decidedBy: DecidedBy.Encoded
    }
  }
  /**
   * A row whose import was reversed. See `Encoded` for the serialized fields.
   *
   * @category models
   */
  export namespace TakenBack {
    /**
     * The `TakenBack` case of `RowOutcome` in its serialized form, with `outcome`.
     *
     * @category models
     */
    export interface Encoded extends Row {
      readonly outcome: "TakenBack"
    }
  }
}

/**
 * The row's reason, for the two outcomes that have one.
 *
 * @category getters
 */
export const outcomeReasonOf = RowOutcome.outcomeReasonOf

/**
 * The outcome a stored row says, from the columns `importOutcome` keeps: every outcome has every column there, so
 * the reason and who decided are read only for the outcomes that have them.
 *
 * @category converting
 */
export const outcomeOf = (stored: {
  readonly rowNumber: number
  readonly part: O.Option<number>
  readonly sku: string
  readonly name: string
  readonly outcome: OutcomeKind
  readonly reason: string | OutcomeReason
  readonly decidedBy: DecidedBy
}): RowOutcome => {
  const reason =
    typeof stored.reason === "string" ? OutcomeReason.cases.AsWritten.make({ text: stored.reason }) : stored.reason
  const row = { rowNumber: stored.rowNumber, part: stored.part, sku: stored.sku, name: stored.name }
  return OutcomeKind.match(stored.outcome, {
    Created: (): RowOutcome => RowCreated.make(row),
    Updated: (): RowOutcome => RowUpdated.make(row),
    TakenBack: (): RowOutcome => RowTakenBack.make(row),
    Already: (): RowOutcome => RowAlready.make({ ...row, reason }),
    NotImported: (): RowOutcome =>
      RowNotImported.make({
        ...row,
        reason,
        decidedBy: stored.decidedBy
      })
  })
}
