/**
 * Progressive field-tier projector and columnar reshaper.
 *
 * **Details**
 *
 * Large MCP tool results (a USPTO `documentBag`-shaped response is the
 * canonical example) blow past client output ceilings when returned in full.
 * This module names three progressive-disclosure field tiers —
 * `minimal`/`balanced`/`complete` — as actual `Schema.Struct` variants,
 * projects a payload down to a tier's field set, strips null-valued fields,
 * and reshapes row-oriented arrays into a columnar envelope to shrink JSON
 * size further. When even the `minimal` tier does not fit a caller's budget,
 * {@link FetchableHandle} names the escape valve: a UUID+TTL handle a caller
 * can fetch instead of receiving the payload inline.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { UnknownValue } from "@beep/schema/Wire"
import * as Utf8 from "@beep/text/Utf8"

import { $I } from "./internal/identity.ts"

const UnknownRecord = S.Record(S.String, S.Unknown)

/**
 * Named progressive-disclosure field tier: minimal, balanced, or complete.
 *
 * **Example** (Read the minimal tier)
 *
 * ```ts
 * import { FieldTierName } from "@beep/mcp-kit/FieldTier"
 *
 * FieldTierName.Enum.minimal // => "minimal"
 * ```
 *
 * @see {@link FieldTierName.Encoded} for the input alternatives including `"minimal"` and `"balanced"`
 * @category models
 */
// literal-case: the tier name travels in a fetchable handle an MCP client reads.
export const FieldTierName = LiteralKit(["minimal", "balanced", "complete"]).pipe(
  $I.annotate("FieldTierName", {
    description: "Named progressive-disclosure field tier: minimal, balanced, or complete."
  })
)

export type FieldTierName = typeof FieldTierName.Type

export declare namespace FieldTierName {
  /**
   * Encoded string literal for {@link FieldTierName}.
   *
   * @see {@link FieldTierName} for the schema that distinguishes the cases including `"minimal"` and `"balanced"`
   * @category models
   */
  export type Encoded = "minimal" | "balanced" | "complete"
}

/**
 * A set of three named `Schema.Struct` field-tier variants over the same
 * conceptual payload: `minimal` (smallest), `balanced`, and `complete`
 * (largest).
 *
 * **Example** (Satisfy a three-tier schema set)
 *
 * ```ts
 * import * as R from "effect/Record"
 * import * as S from "effect/Schema"
 *
 * import type { FieldTierSet } from "@beep/mcp-kit/FieldTier"
 *
 * const tiers = {
 *   minimal: S.Struct({ id: S.String }),
 *   balanced: S.Struct({ id: S.String, title: S.String }),
 *   complete: S.Struct({ id: S.String, title: S.String, body: S.String })
 * } satisfies FieldTierSet<S.Struct.Fields, S.Struct.Fields, S.Struct.Fields>
 * R.keys(tiers.complete.fields) // => ["id", "title", "body"]
 * ```
 *
 * @category models
 */
export interface FieldTierSet<
  Minimal extends S.Struct.Fields,
  Balanced extends S.Struct.Fields,
  Complete extends S.Struct.Fields
> {
  readonly balanced: S.Struct<Balanced>
  readonly complete: S.Struct<Complete>
  readonly minimal: S.Struct<Minimal>
}

/**
 * Names a {@link FieldTierSet}.
 *
 * **Details**
 *
 * This is an identity constructor: it exists to give the three tier schemas
 * a single documented entry point and to anchor the generic constraint that
 * all three tiers describe the same conceptual payload.
 *
 * **Example** (Define named field tiers)
 *
 * ```ts
 * import * as R from "effect/Record"
 * import * as S from "effect/Schema"
 *
 * import { defineFieldTiers } from "@beep/mcp-kit/FieldTier"
 *
 * const tiers = defineFieldTiers({
 *   minimal: S.Struct({ id: S.String, title: S.String }),
 *   balanced: S.Struct({ id: S.String, title: S.String, summary: S.String }),
 *   complete: S.Struct({ id: S.String, title: S.String, summary: S.String, body: S.String })
 * })
 * R.keys(tiers.minimal.fields) // => ["id", "title"]
 * ```
 *
 * @category constructors
 */
export const defineFieldTiers = <
  Minimal extends S.Struct.Fields,
  Balanced extends S.Struct.Fields,
  Complete extends S.Struct.Fields
>(
  tiers: FieldTierSet<Minimal, Balanced, Complete>
): FieldTierSet<Minimal, Balanced, Complete> => tiers

const fieldNamesOf = (struct: S.Struct<S.Struct.Fields>): ReadonlyArray<string> => R.keys(struct.fields)

/**
 * Removes null- and undefined-valued keys from a plain record, shrinking its
 * encoded JSON size.
 *
 * **Example** (Strip nullish record keys)
 *
 * ```ts
 * import { stripNulls } from "@beep/mcp-kit/FieldTier"
 *
 * stripNulls({ a: 1, b: null, c: undefined, d: 0 }) // => { a: 1, d: 0 }
 * ```
 *
 * @category combinators
 */
export const stripNulls = (value: R.ReadonlyRecord<string, unknown>): R.ReadonlyRecord<string, unknown> =>
  R.filter(value, P.isNotNullish)

const pickFields = (pick: {
  readonly value: R.ReadonlyRecord<string, unknown>
  readonly fields: ReadonlyArray<string>
}): R.ReadonlyRecord<string, unknown> => {
  const allow = HashSet.fromIterable(pick.fields)
  return R.filter(pick.value, (_fieldValue, key) => HashSet.has(allow, key))
}

/**
 * Projects a plain payload record down to one named field tier's field set,
 * then strips null-valued fields.
 *
 * @category combinators
 */
export const projectFieldTier: {
  /**
   * Data-last: the tier and the tier set first, giving a projector over a payload.
   *
   * **Example** (Project a payload to the minimal tier in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as S from "effect/Schema"
   *
   * import { defineFieldTiers, projectFieldTier } from "@beep/mcp-kit/FieldTier"
   *
   * const tiers = defineFieldTiers({
   *   minimal: S.Struct({ id: S.String }),
   *   balanced: S.Struct({ id: S.String, summary: S.String }),
   *   complete: S.Struct({ id: S.String, summary: S.String, body: S.String })
   * })
   *
   * pipe({ id: "doc-1", summary: "s", body: "b" }, projectFieldTier("minimal", tiers)) // => { id: "doc-1" }
   * ```
   */
  (
    tier: FieldTierName,
    tiers: FieldTierSet<S.Struct.Fields, S.Struct.Fields, S.Struct.Fields>
  ): (value: R.ReadonlyRecord<string, unknown>) => R.ReadonlyRecord<string, unknown>
  /**
   * Data-first: the payload, the tier and the tier set in one call.
   *
   * **Example** (Project a payload to the minimal tier)
   *
   * ```ts
   * import * as S from "effect/Schema"
   *
   * import { defineFieldTiers, projectFieldTier } from "@beep/mcp-kit/FieldTier"
   *
   * const tiers = defineFieldTiers({
   *   minimal: S.Struct({ id: S.String }),
   *   balanced: S.Struct({ id: S.String, summary: S.String }),
   *   complete: S.Struct({ id: S.String, summary: S.String, body: S.String })
   * })
   *
   * projectFieldTier({ id: "doc-1", summary: "s", body: "b" }, "minimal", tiers) // => { id: "doc-1" }
   * ```
   */
  (
    value: R.ReadonlyRecord<string, unknown>,
    tier: FieldTierName,
    tiers: FieldTierSet<S.Struct.Fields, S.Struct.Fields, S.Struct.Fields>
  ): R.ReadonlyRecord<string, unknown>
} = dual(
  3,
  (
    value: R.ReadonlyRecord<string, unknown>,
    tier: FieldTierName,
    tiers: FieldTierSet<S.Struct.Fields, S.Struct.Fields, S.Struct.Fields>
  ): R.ReadonlyRecord<string, unknown> => stripNulls(pickFields({ value, fields: fieldNamesOf(tiers[tier]) }))
)

const jsonSize = (value: unknown) => Result.map(UnknownValue.FromJson.encodeUnknownResult(value), Utf8.size)

/**
 * Measures the UTF-8 byte length of a value serialized as compact JSON.
 *
 * **Details**
 *
 * Non-ASCII characters consume their encoded byte length rather than their
 * JavaScript string length. A value JSON cannot write measures as
 * `Number.POSITIVE_INFINITY`, so it fits no budget.
 *
 * **Example** (Measure an object's JSON size)
 *
 * ```ts
 * import { estimateJsonSize } from "@beep/mcp-kit/FieldTier"
 *
 * estimateJsonSize({ a: 1 }) // => 7
 * ```
 *
 * @category getters
 */
export const estimateJsonSize = (value: unknown): number =>
  Result.match(jsonSize(value), {
    onFailure: () => Number.POSITIVE_INFINITY,
    onSuccess: ByteSize.toNumberUnsafe
  })

const TIER_ORDER: ReadonlyArray<FieldTierName> = A.reverse(FieldTierName.literals)

/**
 * A minimal-tier projection that still exceeds the caller's size budget.
 *
 * **Details**
 *
 * A payload too large for even the `minimal` tier, handed to the caller's
 * `mintFetchableHandle` callback (see {@link projectWithinBudget}) to become a
 * {@link FetchableHandle}. The kit does not mint handles itself: UUID
 * generation, TTL policy, and out-of-band storage are consumer-owned.
 *
 * **Example** (Make an oversized field projection)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { OversizedFieldProjection } from "@beep/mcp-kit/FieldTier"
 *
 * const oversized = OversizedFieldProjection.make({
 *   value: { id: "doc-1" },
 *   sizeBytes: S.Natural.make(1000)
 * })
 * oversized.sizeBytes // => 1000
 * ```
 *
 * @see {@link OversizedFieldProjection.Encoded} for the `value` and `sizeBytes` fields
 * @category models
 */
export class OversizedFieldProjection extends S.Opaque<OversizedFieldProjection, { readonly brand: unique symbol }>()(
  S.Struct({
    value: UnknownRecord.pipe(
      S.annotateKey({
        description: "The oversized minimal-tier projection."
      })
    ),
    sizeBytes: S.Natural.pipe(
      S.annotateKey({
        description: "Estimated serialized size of `value`, in bytes."
      })
    )
  }).pipe(
    $I.annotate("OversizedFieldProjection", {
      description: "A minimal-tier projection that still exceeds the caller's size budget."
    })
  )
) {}

export declare namespace OversizedFieldProjection {
  /**
   * Encoded representation of {@link OversizedFieldProjection}.
   *
   * @see {@link OversizedFieldProjection} for the schema that checks the `value` and `sizeBytes` fields
   * @category models
   */
  export interface Encoded {
    readonly value: { readonly [key: string]: unknown }
    readonly sizeBytes: number
  }
}

/**
 * UUID+TTL fetchable handle standing in for a payload too large to return inline.
 *
 * **Details**
 *
 * A UUID identifier plus a TTL expiry the caller can use to fetch the full
 * payload out-of-band, instead of receiving it embedded in a tool result.
 *
 * **Example** (Make a fetchable handle)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { FetchableHandle } from "@beep/mcp-kit/FieldTier"
 *
 * const handle = FetchableHandle.make({
 *   handleId: "5b1d6a3e-8f3e-4a1a-9c1e-2e6b7a2f9c10",
 *   expiresAt: "2026-07-01T01:00:00.000Z",
 *   sizeBytes: S.Natural.make(2_000_000),
 *   tier: "complete"
 * })
 * handle.tier // => "complete"
 * ```
 *
 * @see {@link FetchableHandle.Encoded} for fields such as `handleId` and `expiresAt`
 * @see {@link FieldProjectionOutcome} for where a reader receives the handle
 * @see {@link projectWithinBudget} for how the caller supplies a handle
 * @category models
 */
export class FetchableHandle extends S.Opaque<FetchableHandle, { readonly brand: unique symbol }>()(
  S.Struct({
    handleId: S.NonEmptyString.pipe(
      S.annotateKey({
        description: "UUID identifying the out-of-band payload."
      })
    ),
    expiresAt: S.NonEmptyString.pipe(
      S.annotateKey({
        description: "ISO-8601 timestamp after which the handle is no longer fetchable."
      })
    ),
    sizeBytes: S.Natural.pipe(
      S.annotateKey({
        description: "Approximate serialized size of the full payload, in bytes."
      })
    ),
    tier: FieldTierName.pipe(
      S.annotateKey({
        description: "Field tier the full payload was projected at before storage."
      })
    )
  }).pipe(
    $I.annotate("FetchableHandle", {
      description: "UUID+TTL fetchable handle standing in for a payload too large to return inline."
    })
  )
) {
  static readonly is = S.is(FetchableHandle)
}

export declare namespace FetchableHandle {
  /**
   * Encoded representation of {@link FetchableHandle}.
   *
   * @see {@link FetchableHandle} for the schema that checks fields such as `handleId` and `expiresAt`
   * @category models
   */
  export interface Encoded {
    readonly handleId: string
    readonly expiresAt: string
    readonly sizeBytes: number
    readonly tier: FieldTierName.Encoded
  }
}

/**
 * Inline or fetchable outcome of projecting a payload within a caller's size budget.
 *
 * **Details**
 *
 * The result of {@link projectWithinBudget}: `Inline` when some tier fit the
 * budget and its projected value is returned directly; `Fetchable` when even
 * `minimal` did not fit, carrying a {@link FetchableHandle} minted by the
 * caller instead of an oversized inline payload.
 *
 * **Example** (Make an inline projection outcome)
 *
 * ```ts
 * import { FieldProjectionOutcome } from "@beep/mcp-kit/FieldTier"
 *
 * const outcome = FieldProjectionOutcome.cases.Inline.make({ tier: "minimal", value: { id: "doc-1" } })
 * FieldProjectionOutcome.guards.Inline(outcome) // => true
 * ```
 *
 * @see {@link FieldProjectionOutcome.Encoded} for the cases tagged `Inline` and `Fetchable`
 * @category models
 */
export const FieldProjectionOutcome = S.TaggedUnion({
  Inline: {
    tier: FieldTierName,
    value: UnknownRecord
  },
  Fetchable: {
    handle: FetchableHandle
  }
}).pipe(
  $I.annotate("FieldProjectionOutcome", {
    description: "Inline or fetchable outcome of projecting a payload within a caller's size budget."
  })
)

export type FieldProjectionOutcome = typeof FieldProjectionOutcome.Type

export declare namespace FieldProjectionOutcome {
  /**
   * Encoded representation of {@link FieldProjectionOutcome}.
   *
   * @see {@link FieldProjectionOutcome} for the schema that checks the cases tagged `Inline` and `Fetchable`
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "Inline"
        readonly tier: FieldTierName.Encoded
        readonly value: { readonly [key: string]: unknown }
      }
    | {
        readonly _tag: "Fetchable"
        readonly handle: FetchableHandle.Encoded
      }
}

interface ProjectWithinBudgetOptions {
  readonly tiers: FieldTierSet<S.Struct.Fields, S.Struct.Fields, S.Struct.Fields>
  readonly budgetBytes: number
  readonly mintFetchableHandle: (oversized: OversizedFieldProjection) => FetchableHandle
}

const fetchableOutcome = (oversize: {
  readonly value: R.ReadonlyRecord<string, unknown>
  readonly options: ProjectWithinBudgetOptions
}): FieldProjectionOutcome => {
  const { options, value } = oversize
  const minimalProjected = projectFieldTier(value, "minimal", options.tiers)
  const oversized = OversizedFieldProjection.make({
    value: minimalProjected,
    sizeBytes: S.Natural.make(estimateJsonSize(minimalProjected))
  })
  return FieldProjectionOutcome.cases.Fetchable.make({ handle: options.mintFetchableHandle(oversized) })
}

/**
 * Projects a payload to the most complete field tier that fits within
 * `options.budgetBytes`.
 *
 * **Details**
 *
 * When even the `minimal` tier does not fit, the payload is never returned
 * inline: `options.mintFetchableHandle` is called with the oversized
 * `minimal` projection and its size, and the result is returned as the
 * `Fetchable` outcome.
 *
 * **Gotchas**
 *
 * `options.budgetBytes` is checked as a non-negative integer before any tier is
 * projected; a negative or fractional budget throws a `SchemaError`.
 *
 * @category combinators
 */
export const projectWithinBudget: {
  /**
   * Data-first: the payload and the options in one call.
   *
   * **Example** (Project a payload within a byte budget)
   *
   * ```ts
   * import * as S from "effect/Schema"
   * import * as Str from "effect/String"
   *
   * import { defineFieldTiers, FetchableHandle, FieldProjectionOutcome, projectWithinBudget } from "@beep/mcp-kit/FieldTier"
   *
   * const tiers = defineFieldTiers({
   *   minimal: S.Struct({ id: S.String }),
   *   balanced: S.Struct({ id: S.String, summary: S.String }),
   *   complete: S.Struct({ id: S.String, summary: S.String, body: S.String })
   * })
   *
   * const projected = projectWithinBudget(
   *   { id: "doc-1", summary: "s", body: Str.repeat(100)("b") },
   *   {
   *     tiers,
   *     budgetBytes: 40,
   *     mintFetchableHandle: (oversized) =>
   *       FetchableHandle.make({
   *         handleId: "5b1d6a3e-8f3e-4a1a-9c1e-2e6b7a2f9c10",
   *         expiresAt: "2026-07-01T01:00:00.000Z",
   *         sizeBytes: oversized.sizeBytes,
   *         tier: "minimal"
   *       })
   *   }
   * )
   * FieldProjectionOutcome.guards.Inline(projected) // => true
   * ```
   */
  (value: R.ReadonlyRecord<string, unknown>, options: ProjectWithinBudgetOptions): FieldProjectionOutcome
  /**
   * Data-last: the options first, giving a projector over a payload.
   *
   * **Example** (Project a payload within a byte budget in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as S from "effect/Schema"
   *
   * import { defineFieldTiers, FetchableHandle, FieldProjectionOutcome, projectWithinBudget } from "@beep/mcp-kit/FieldTier"
   *
   * const tiers = defineFieldTiers({
   *   minimal: S.Struct({ id: S.String }),
   *   balanced: S.Struct({ id: S.String, summary: S.String }),
   *   complete: S.Struct({ id: S.String, summary: S.String, body: S.String })
   * })
   *
   * const projected = pipe(
   *   { id: "doc-1", summary: "s", body: "b" },
   *   projectWithinBudget({
   *     tiers,
   *     budgetBytes: 1,
   *     mintFetchableHandle: (oversized) =>
   *       FetchableHandle.make({
   *         handleId: "5b1d6a3e-8f3e-4a1a-9c1e-2e6b7a2f9c10",
   *         expiresAt: "2026-07-01T01:00:00.000Z",
   *         sizeBytes: oversized.sizeBytes,
   *         tier: "minimal"
   *       })
   *   })
   * )
   * FieldProjectionOutcome.guards.Fetchable(projected) // => true
   * ```
   */
  (options: ProjectWithinBudgetOptions): (value: R.ReadonlyRecord<string, unknown>) => FieldProjectionOutcome
} = dual(2, (value: R.ReadonlyRecord<string, unknown>, options: ProjectWithinBudgetOptions): FieldProjectionOutcome => {
  const budget = ByteSize.bytes(S.Natural.make(options.budgetBytes))
  const inline = pipe(
    TIER_ORDER,
    A.findFirst((tier) => {
      const projected = projectFieldTier(value, tier, options.tiers)
      const size = jsonSize(projected)
      return Result.isSuccess(size) && ByteSize.isLessThanOrEqualTo(size.success, budget)
        ? O.some(FieldProjectionOutcome.cases.Inline.make({ tier, value: projected }))
        : O.none()
    })
  )
  return inline.pipe(
    Result.fromOption(() => fetchableOutcome({ value, options })),
    Result.merge
  )
})

const cellOf = (cell: { readonly row: R.ReadonlyRecord<string, unknown>; readonly column: string }): unknown =>
  R.has(cell.row, cell.column) ? cell.row[cell.column] : null

/**
 * Columnar reshaping of row-oriented records: one column-name list plus value-only rows.
 *
 * **Details**
 *
 * Instead of repeating every field name once per row, `columns` lists each
 * field name once and `rows` carries only the values, in `columns` order.
 *
 * **Example** (Make a columnar envelope)
 *
 * ```ts
 * import { ColumnarEnvelope } from "@beep/mcp-kit/FieldTier"
 *
 * const envelope = ColumnarEnvelope.make({ columns: ["id", "title"], rows: [["doc-1", "Title"]] })
 * envelope.columns // => ["id", "title"]
 * ```
 *
 * @see {@link ColumnarEnvelope.Encoded} for the `columns` and `rows` fields
 * @category models
 */
export class ColumnarEnvelope extends S.Opaque<ColumnarEnvelope, { readonly brand: unique symbol }>()(
  S.Struct({
    columns: S.Array(S.String).pipe(
      S.annotateKey({
        description: "Field names, in the order each row's values appear."
      })
    ),
    rows: S.Unknown.pipe(
      S.Array,
      S.Array,
      S.annotateKey({
        description: "Row values, one array per row, in `columns` order."
      })
    )
  }).pipe(
    $I.annotate("ColumnarEnvelope", {
      description: "Columnar reshaping of row-oriented records: one column-name list plus value-only rows."
    })
  )
) {
  static readonly fromRows = (rows: ReadonlyArray<R.ReadonlyRecord<string, unknown>>): ColumnarEnvelope => {
    const columns = pipe(rows, A.flatMap(R.keys), A.dedupe)
    return ColumnarEnvelope.make({
      columns,
      rows: pipe(
        rows,
        A.map((row) =>
          pipe(
            columns,
            A.map((column) => cellOf({ row, column }))
          )
        )
      )
    })
  }

  static readonly is = S.is(ColumnarEnvelope)
}

export declare namespace ColumnarEnvelope {
  /**
   * Encoded representation of {@link ColumnarEnvelope}.
   *
   * @see {@link ColumnarEnvelope} for the schema that checks the `columns` and `rows` fields
   * @category models
   */
  export interface Encoded {
    readonly columns: ReadonlyArray<string>
    readonly rows: ReadonlyArray<ReadonlyArray<unknown>>
  }
}

/**
 * Reshapes an array of row-oriented records into a {@link ColumnarEnvelope}.
 *
 * **Details**
 *
 * The column list is the ordered union of every row's keys (first-occurrence
 * order across all rows, not just the first row), so sparse rows — for
 * example after {@link stripNulls} or a narrower field-tier projection — never
 * silently drop fields. Cells missing from a given row are filled with
 * `null`.
 *
 * **Example** (Reshape rows to columns)
 *
 * ```ts
 * import { toColumnarEnvelope } from "@beep/mcp-kit/FieldTier"
 *
 * const envelope = toColumnarEnvelope([{ title: "A" }, { id: "2", title: "B" }])
 * envelope.columns // => ["title", "id"]
 * envelope.rows // => [["A", null], ["B", "2"]]
 * ```
 *
 * @category converting
 */
export const toColumnarEnvelope = ColumnarEnvelope.fromRows
