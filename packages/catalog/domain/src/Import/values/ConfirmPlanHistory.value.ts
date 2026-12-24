/**
 * The import's committed confirm-plan references and expiry fences.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Match from "effect/Match"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * An import's permanent record of accepted and fenced confirm plans
 *
 * **Details**
 *
 * Every accepted reference and fence the import has recorded, even after a take-back or removal.
 *
 * @see {@link ConfirmPlanHistory.Encoded} for the `accepted` and `fenced` fields
 * @see {@link PlanIdsFromText} for the decoder for the stored lists of plan ids
 * @category models
 */
export class ConfirmPlanHistory extends S.Opaque<ConfirmPlanHistory, { readonly brand: unique symbol }>()(
  S.Struct({
    accepted: S.String.annotateKey({ description: "Plan ids ever referenced by an accepted confirm" }),
    fenced: S.String.annotateKey({ description: "Plan ids fenced as unused before expiry" })
  }).pipe(
    $I.annotate("ConfirmPlanHistory", {
      description: "An import's permanent record of accepted and fenced confirm plans"
    })
  )
) {}

export declare namespace ConfirmPlanHistory {
  /**
   * The `ConfirmPlanHistory` shape as it is encoded.
   *
   * @see {@link ConfirmPlanHistory} for the schema that checks the `accepted` and `fenced` fields
   * @category models
   */
  export interface Encoded {
    readonly accepted: string
    readonly fenced: string
  }
}

/**
 * A snapshot made before plan history was recorded cannot authorize deletion.
 *
 * @category constants
 */
export const unrecordedPlanHistory = "Unrecorded"

const unrecordedSpellings = Tuple.make(unrecordedPlanHistory, "unrecorded")

/**
 * Text marking an import's accepted plan history as unknown
 *
 * @see {@link UnrecordedPlanText.Encoded} for the input alternatives `"Unrecorded"` and `"unrecorded"`
 * @category models
 */
// literal-case: Earlier import snapshots use the lowercase sentinel when accepted plans were unrecorded.
export const UnrecordedPlanText = S.Literals(unrecordedSpellings).pipe(
  $I.annotate("UnrecordedPlanText", { description: "Text marking an import's accepted plan history as unknown" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type UnrecordedPlanText = typeof UnrecordedPlanText.Type
export declare namespace UnrecordedPlanText {
  /**
   * Both stored spellings of an unknown plan history.
   *
   * @see {@link UnrecordedPlanText} for the schema that distinguishes the cases `"Unrecorded"` and `"unrecorded"`
   * @category models
   */
  export type Encoded = "Unrecorded" | "unrecorded"
}

/**
 * Whether an import's accepted plan history is unknown, expressed in the form the prover can read.
 *
 * @category predicates
 */
export const isUnrecordedPlanHistory = (value: unknown): value is UnrecordedPlanText =>
  P.isString(value) && A.contains(unrecordedSpellings, value)

/**
 * Staged plan ids are UUIDs and cannot contain the boundary used by the history.
 *
 * @category predicates
 */
export const containsPlanBoundary = Str.includes("|")

/**
 * Frame a staged plan id so it cannot match a prefix or cross between ids.
 *
 * @category converting
 */
export const planToken = (plan: string): string => `|plan:${plan}|`

/**
 * A staged confirm plan's id: never empty, with no |
 *
 * **Details**
 *
 * A staged confirm plan's id as the history holds it: never empty, and never the boundary `|`.
 *
 * @see {@link PlanId.Encoded} for the plan id supplied as a string
 * @category models
 */
export const PlanId = S.String.check(
  S.isMinLength(1),
  S.isPattern(/^[^|]+$/, { expected: "a plan id with no |" })
).pipe($I.annotate("PlanId", { description: "A staged confirm plan's id: never empty, with no |" }))
export type PlanId = typeof PlanId.Type
export declare namespace PlanId {
  /**
   * The `PlanId` shape as it is encoded.
   *
   * @see {@link PlanId} for the schema that checks the plan id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A history's text read as its plan ids, in order
 *
 * **Details**
 *
 * A history's text read as its plan ids, in the order they were recorded, and written back as the same text: each id
 * framed `|plan:<id>|` (`planToken`), one after the other; `""` is none.
 *
 * @see {@link PlanIdsFromText.Encoded} for the plan ids from text supplied as a string
 * @see {@link PlanId} for the format of each decoded identifier
 * @category models
 */
export const PlanIdsFromText = S.String.check(
  S.isPattern(/^(?:\|plan:[^|]+\|)*$/, { expected: "plan ids, each written |plan:<id>|" })
).pipe(
  S.decodeTo(S.Array(PlanId), {
    decode: SchemaGetter.transform((text: string) =>
      A.map(A.filter(Str.split(text, "|"), Str.isNonEmpty), Str.slice("plan:".length))
    ),
    encode: SchemaGetter.transform((plans: ReadonlyArray<string>) => A.join(A.map(plans, planToken), ""))
  }),
  $I.annotate("PlanIdsFromText", { description: "A history's text read as its plan ids, in order" })
)
export type PlanIdsFromText = typeof PlanIdsFromText.Type
export declare namespace PlanIdsFromText {
  /**
   * The `PlanIdsFromText` shape as it is encoded.
   *
   * @see {@link PlanIdsFromText} for the schema that checks the plan ids from text supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Whether an import's accepted confirm plans were recorded
 *
 * **Details**
 *
 * Whether the import's accepted plans were recorded: a snapshot made before they were cannot authorize deletion.
 *
 * @see {@link PlanHistoryKind.Encoded} for the input alternatives `"Recorded"` and `"Unrecorded"`
 * @category models
 */
export const PlanHistoryKind = LiteralKit(["Recorded", "Unrecorded"]).pipe(
  $I.annotate("PlanHistoryKind", {
    description: "Whether an import's accepted confirm plans were recorded"
  })
)
export type PlanHistoryKind = typeof PlanHistoryKind.Type
export declare namespace PlanHistoryKind {
  /**
   * The `PlanHistoryKind` shape as it is encoded.
   *
   * @see {@link PlanHistoryKind} for the schema that distinguishes the cases `"Recorded"` and `"Unrecorded"`
   * @category models
   */
  export type Encoded = "Recorded" | "Unrecorded"
}

/**
 * An import's recorded accepted and fenced confirm plans
 *
 * **Details**
 *
 * A history whose accepted plans were recorded: every plan an accepted confirm referenced, and every one fenced.
 *
 * @see {@link RecordedPlans.Encoded} for fields such as `kind` and `accepted`
 * @category models
 */
export class RecordedPlans extends S.Opaque<RecordedPlans, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Recorded"),
    accepted: S.Array(PlanId).pipe(S.annotateKey({ description: "Plan ids an accepted confirm referenced, in order" })),
    fenced: S.Array(PlanId).pipe(S.annotateKey({ description: "Plan ids fenced as unused before expiry, in order" }))
  }).pipe($I.annotate("RecordedPlans", { description: "An import's recorded accepted and fenced confirm plans" }))
) {}
export declare namespace RecordedPlans {
  /**
   * The `RecordedPlans` shape as it is encoded.
   *
   * @see {@link RecordedPlans} for the schema that checks fields such as `kind` and `accepted`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Recorded"
    readonly accepted: ReadonlyArray<string>
    readonly fenced: ReadonlyArray<string>
  }
}

/**
 * An import's plan history from before it was recorded
 *
 * **Details**
 *
 * A history made before accepted plans were recorded: it cannot authorize deletion, and still fences plans.
 *
 * @see {@link UnrecordedPlans.Encoded} for the `kind` and `fenced` fields
 * @category models
 */
export class UnrecordedPlans extends S.Opaque<UnrecordedPlans, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Unrecorded"),
    fenced: S.Array(PlanId).pipe(S.annotateKey({ description: "Plan ids fenced as unused before expiry, in order" }))
  }).pipe($I.annotate("UnrecordedPlans", { description: "An import's plan history from before it was recorded" }))
) {}
export declare namespace UnrecordedPlans {
  /**
   * The `UnrecordedPlans` shape as it is encoded.
   *
   * @see {@link UnrecordedPlans} for the schema that checks the `kind` and `fenced` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Unrecorded"
    readonly fenced: ReadonlyArray<string>
  }
}

/**
 * An import's confirm-plan history, recorded or not, read with the union's own `match` and `guards`.
 *
 * @see {@link PlanHistory.Encoded} for the input alternatives `RecordedPlans.Encoded` and `UnrecordedPlans.Encoded`
 * @category models
 */
export const PlanHistory = PlanHistoryKind.mapMembers(() => Tuple.make(RecordedPlans, UnrecordedPlans)).pipe(
  $I.annotate("PlanHistory", {
    description: "An import's confirm-plan history, recorded or not, read with the union's own `match` and `guards`."
  }),
  S.toTaggedUnion("kind")
)
export type PlanHistory = typeof PlanHistory.Type
export declare namespace PlanHistory {
  /**
   * The `PlanHistory` shape as it is encoded.
   *
   * @see {@link PlanHistory} for the schema that distinguishes the cases `RecordedPlans.Encoded` and `UnrecordedPlans.Encoded`
   * @category models
   */
  export type Encoded = RecordedPlans.Encoded | UnrecordedPlans.Encoded
}

/**
 * An import's two plan-history texts, read as plan ids
 *
 * **Details**
 *
 * The history's two texts, each read as plan ids: `accepted` may instead be `unrecordedPlanHistory`.
 *
 * @see {@link StoredPlanTexts.Encoded} for the `accepted` and `fenced` fields
 * @category models
 */
export class StoredPlanTexts extends S.Opaque<StoredPlanTexts, { readonly brand: unique symbol }>()(
  S.Struct({
    accepted: S.Union([UnrecordedPlanText, PlanIdsFromText]).pipe(
      S.annotateKey({ description: "The accepted plans' tokens, or the sentinel for unknown history" })
    ),
    fenced: PlanIdsFromText.pipe(S.annotateKey({ description: "The fenced plans' tokens" }))
  }).pipe($I.annotate("StoredPlanTexts", { description: "An import's two plan-history texts, read as plan ids" }))
) {}
export declare namespace StoredPlanTexts {
  /**
   * The `StoredPlanTexts` shape as it is encoded.
   *
   * @see {@link StoredPlanTexts} for the schema that checks the `accepted` and `fenced` fields
   * @category models
   */
  export interface Encoded {
    readonly accepted: string
    readonly fenced: string
  }
}

/**
 * An import's two history texts read as a recorded or unrecorded plan history
 *
 * **Details**
 *
 * The history as the import's state and row hold it (`ConfirmPlanHistory`'s two texts) read as a {@link PlanHistory}, and
 * written back with the accepted plans' tokens or `unrecordedPlanHistory` for unknown history. Earlier snapshots
 * may contain a lowercase sentinel, which also decodes as unknown history.
 *
 * @see {@link PlanHistoryFromStored.Encoded} for the `accepted` and `fenced` fields
 * @category models
 */
export const PlanHistoryFromStored = StoredPlanTexts.pipe(
  S.decodeTo(PlanHistory, {
    decode: SchemaGetter.transform(({ accepted, fenced }: StoredPlanTexts): PlanHistory.Encoded =>
      P.isString(accepted) ? { kind: "Unrecorded", fenced } : { kind: "Recorded", accepted, fenced }
    ),
    encode: SchemaGetter.transform(
      Match.type<PlanHistory.Encoded>().pipe(
        Match.discriminatorsExhaustive("kind")({
          Recorded: ({ accepted, fenced }) => StoredPlanTexts.make({ accepted, fenced }),
          Unrecorded: ({ fenced }) => StoredPlanTexts.make({ accepted: unrecordedPlanHistory, fenced })
        })
      )
    )
  }),
  $I.annotate("PlanHistoryFromStored", {
    description: "An import's two history texts read as a recorded or unrecorded plan history"
  }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)
export type PlanHistoryFromStored = typeof PlanHistoryFromStored.Type
export declare namespace PlanHistoryFromStored {
  /**
   * The `PlanHistoryFromStored` shape as it is encoded.
   *
   * @see {@link PlanHistoryFromStored} for the schema that checks the `accepted` and `fenced` fields
   * @category models
   */
  export interface Encoded {
    readonly accepted: string
    readonly fenced: string
  }
}
