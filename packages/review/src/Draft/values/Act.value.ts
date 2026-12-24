/**
 * Records the changes made by one press so the review can undo that press as a single step.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../../internal/identity.ts"
import { ActPart } from "./ActPart.value.ts"
import { Count } from "./Count.value.ts"
import type { ReviewActionNotice } from "./ReviewActionNotice.value.ts"
import { reviewActionNoticeField } from "./ReviewActionNotice.value.ts"
import { ReviewDecision } from "./ReviewDecision.value.ts"
import { RowKey } from "./RowKey.value.ts"
import { Step } from "./Step.value.ts"

/**
 * Whether a press is handed on as one row's decision or as a group's
 *
 * **Details**
 *
 * A press is handed on as one row's decision, or as one act on a group of rows.
 *
 * @see {@link ActType.Encoded} for the input alternatives `"Row"` and `"Group"`
 * @category models
 */
export const ActType = LiteralKit(["Row", "Group"]).pipe(
  $I.annotate("ActType", { description: "Whether a press is handed on as one row's decision or as a group's" })
)

export type ActType = typeof ActType.Type
export declare namespace ActType {
  /**
   * The encoded value of `ActType`, written out.
   *
   * @see {@link ActType} for the schema that distinguishes the cases `"Row"` and `"Group"`
   * @category models
   */
  export type Encoded = "Row" | "Group"
}

const actStep = Step.pipe(S.annotateKey({ description: "The press this act is: one step, made once" }))
const actLabel = S.String.pipe(S.annotateKey({ description: "What the press did, in the words its undo says" }))

const groupActFields = {
  step: actStep,
  parts: S.Array(ActPart)
    .check(S.isMinLength(1))
    .pipe(S.annotateKey({ description: "The rows split by the exact patch each got" })),
  label: actLabel,
  notice: reviewActionNoticeField
}
const groupRowCount = (parts: ReadonlyArray<ActPart>): number =>
  A.reduce(parts, 0, (sum, part) => sum + part.rows.length)

/** No row is named twice across a group act's parts: a press writes one patch per row. */
const eachRowOnce = (parts: ReadonlyArray<ActPart>): boolean => {
  const rows = A.flatMap(parts, (part) => part.rows)
  return HashSet.size(HashSet.fromIterable(rows)) === rows.length
}

/** The parts with each row kept in the first part that names it, and a part left with no row dropped. */
const firstPartEach = (parts: ReadonlyArray<ActPart>): ReadonlyArray<ActPart> => {
  const [, unique] = A.mapAccum(parts, HashSet.empty<RowKey>(), (prior, part) => {
    const [seen, kept] = A.mapAccum(part.rows, prior, (seen, row) => {
      if (HashSet.has(seen, row)) return [seen, O.none<RowKey>()]
      return [HashSet.add(seen, row), O.some(row)]
    })
    const rows = A.getSomes(kept)
    return [seen, A.isReadonlyArrayNonEmpty(rows) ? O.some(ActPart.make({ patch: part.patch, rows })) : O.none()]
  })
  return A.getSomes(unique)
}

const ActShape = ActType.toTaggedUnion("type")({
  Row: {
    step: actStep,
    row: RowKey.pipe(S.annotateKey({ description: "The row decided" })),
    decision: ReviewDecision,
    label: actLabel,
    notice: reviewActionNoticeField
  },
  Group: {
    ...groupActFields,
    count: Count.pipe(S.annotateKey({ description: "How many rows the press wrote" }))
  }
})
const GroupActData = ActShape.cases.Group.check(
  S.makeFilter(({ count, parts }) => count === groupRowCount(parts), {
    title: "Group act row count",
    description: "The count equals the number of rows in the patches"
  }),
  S.makeFilter(({ parts }) => eachRowOnce(parts), {
    title: "Group act rows once",
    description: "No row is named in two parts, or twice in one: a press writes one patch per row"
  })
).pipe(
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
type GroupActData = typeof GroupActData.Type

const GroupAct = GroupActData.pipe(
  S.decodeTo(
    S.declare(GroupActData.is, {
      "~sentinels": [{ key: "type", literal: ActType.Enum.Group }],
      toCodecArbitrary: () =>
        S.link<GroupActData>()(S.Struct({ type: S.tag(ActType.Enum.Group), ...groupActFields }), {
          decode: SchemaGetter.transform((group) => {
            const parts = firstPartEach(group.parts)
            return { ...group, parts, count: groupRowCount(parts) }
          }),
          encode: SchemaGetter.forbiddenEncoding
        })
    })
  )
)

/**
 * One press on the review, as it is handed to the caller
 *
 * **Details**
 *
 * One press as it is handed to the caller, by `type`. `Row`: one row's whole decision after the press (an accept or a
 * leave-out of one row, a keep, a put-back, a typed value, one fix taken out of force).
 * `Group`: one act on several rows, split by the exact patch each row got (a group accepted, set to a value or taken
 * back, and an accept or a leave-out that wrote more than one row). Undo and redo hand on no act. Branch with
 * `Act.match`.
 *
 * @see {@link Act.Encoded} for the input alternatives `Row.Encoded` and `Group.Encoded`
 * @category models
 */
export const Act = S.Union([ActShape.cases.Row, GroupAct]).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("Act", { description: "One press on the review, as it is handed to the caller" }),
  withStatics((schema) => ({
    /** Builds one group act with the count derived from its ordered parts. */
    group: (
      input: Pick<GroupActData, "step" | "label" | "parts"> & { readonly notice?: O.Option<ReviewActionNotice> }
    ): GroupActData =>
      schema.cases.Group.make({
        type: ActType.Enum.Group,
        ...input,
        notice: O.flatten(O.fromUndefinedOr(input.notice)),
        count: groupRowCount(input.parts)
      })
  })),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

export type Act = typeof Act.Type
export declare namespace Act {
  /**
   * One row's whole decision after the press.
   *
   * @category models
   */
  export type Row = Extract<Act, { readonly type: "Row" }>
  /**
   * One act on several rows, split by the exact patch each got.
   *
   * @category models
   */
  export type Group = Extract<Act, { readonly type: "Group" }>
  /**
   * The encoded form accepted by the `Act` schema.
   *
   * @see {@link Act} for the schema that distinguishes the cases `Row.Encoded` and `Group.Encoded`
   * @category models
   */
  export type Encoded = Row.Encoded | Group.Encoded
  /**
   * The serialized Row case of Act, available as `Encoded`.
   *
   * @category models
   */
  export namespace Row {
    /**
     * The `Row` case of `Act` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly type: "Row"
      readonly step: Step.Encoded
      readonly row: RowKey.Encoded
      readonly decision: ReviewDecision.Encoded
      readonly label: string
      readonly notice?: ReviewActionNotice.Encoded
    }
  }
  /**
   * The serialized Group case of Act, available as `Encoded`.
   *
   * @category models
   */
  export namespace Group {
    /**
     * The `Group` case of `Act` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly type: "Group"
      readonly step: Step.Encoded
      readonly parts: ReadonlyArray<ActPart.Encoded>
      readonly count: number
      readonly label: string
      readonly notice?: ReviewActionNotice.Encoded
    }
  }
}
