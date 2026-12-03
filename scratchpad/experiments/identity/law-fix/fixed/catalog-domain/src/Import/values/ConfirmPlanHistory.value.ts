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

import { $I } from "../../internal/identity.ts"

/** Every accepted reference and fence the import has recorded, even after a take-back or removal. */
export class ConfirmPlanHistory extends S.Opaque<ConfirmPlanHistory, { readonly brand: unique symbol }>()(
  S.Struct({
    accepted: S.String.annotateKey({ description: "Plan ids ever referenced by an accepted confirm" }),
    fenced: S.String.annotateKey({ description: "Plan ids fenced as unused before expiry" })
  }).pipe($I.annotate("ConfirmPlanHistory", { description: "An import's permanent record of accepted and fenced confirm plans" }))
) {}

/** The history on the wire. */
export declare namespace ConfirmPlanHistory {
  export interface Encoded {
    readonly accepted: string
    readonly fenced: string
  }
}

/** A snapshot made before plan history was recorded cannot authorize deletion. */
export const unrecordedPlanHistory = "unrecorded"

/** Staged plan ids are UUIDs and cannot contain the boundary used by the history. */
export const containsPlanBoundary = Str.includes("|")

/** Frame a staged plan id so it cannot match a prefix or cross between ids. */
export const planToken = (plan: string): string => `|plan:${plan}|`

/** A staged confirm plan's id as the history holds it: never empty, and never the boundary `|`. */
export const PlanId = S.String.check(
  S.isMinLength(1),
  S.isPattern(/^[^|]+$/, { expected: "a plan id with no |" })
).pipe($I.annotate("PlanId", { description: "A staged confirm plan's id: never empty, with no |" }))
/** The decoded value of `PlanId`. */
export type PlanId = typeof PlanId.Type
/** `PlanId` on the wire. */
export declare namespace PlanId {
  export type Encoded = string
}

/**
 * A history's text read as its plan ids, in the order they were recorded, and written back as the same text: each id
 * framed `|plan:<id>|` (`planToken`), one after the other; `""` is none.
 */
export const PlanIdsFromText = S.String.check(
  S.isPattern(/^(?:\|plan:[^|]+\|)*$/, { expected: "plan ids, each written |plan:<id>|" })
)
  .pipe(
    S.decodeTo(S.Array(PlanId), {
      decode: SchemaGetter.transform((text: string) =>
        A.map(A.filter(Str.split(text, "|"), Str.isNonEmpty), Str.slice("plan:".length))
      ),
      encode: SchemaGetter.transform((plans: ReadonlyArray<string>) => A.join(A.map(plans, planToken), ""))
    }), $I.annotate("PlanIdsFromText", { description: "A history's text read as its plan ids, in order" })
  )
/** The decoded value of `PlanIdsFromText`. */
export type PlanIdsFromText = typeof PlanIdsFromText.Type
/** `PlanIdsFromText` on the wire: the history's text. */
export declare namespace PlanIdsFromText {
  export type Encoded = string
}

/** Whether the import's accepted plans were recorded: a snapshot made before they were cannot authorize deletion. */
export const PlanHistoryKind = LiteralKit(["recorded", "unrecorded"]).pipe($I.annotate("PlanHistoryKind", {
  description: "Whether an import's accepted confirm plans were recorded"
}))
/** The decoded value of `PlanHistoryKind`. */
export type PlanHistoryKind = typeof PlanHistoryKind.Type
/** `PlanHistoryKind` on the wire. */
export declare namespace PlanHistoryKind {
  export type Encoded = "recorded" | "unrecorded"
}

/** A history whose accepted plans were recorded: every plan an accepted confirm referenced, and every one fenced. */
export class RecordedPlans extends S.Opaque<RecordedPlans, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("recorded"),
    accepted: S.Array(PlanId).pipe(S.annotateKey({ description: "Plan ids an accepted confirm referenced, in order" })),
    fenced: S.Array(PlanId).pipe(S.annotateKey({ description: "Plan ids fenced as unused before expiry, in order" }))
  }).pipe($I.annotate("RecordedPlans", { description: "An import's recorded accepted and fenced confirm plans" }))
) {}
/** `RecordedPlans` in memory. */
export declare namespace RecordedPlans {
  export interface Encoded {
    readonly kind: "recorded"
    readonly accepted: ReadonlyArray<string>
    readonly fenced: ReadonlyArray<string>
  }
}

/** A history made before accepted plans were recorded: it cannot authorize deletion, and still fences plans. */
export class UnrecordedPlans extends S.Opaque<UnrecordedPlans, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("unrecorded"),
    fenced: S.Array(PlanId).pipe(S.annotateKey({ description: "Plan ids fenced as unused before expiry, in order" }))
  }).pipe($I.annotate("UnrecordedPlans", { description: "An import's plan history from before it was recorded" }))
) {}
/** `UnrecordedPlans` in memory. */
export declare namespace UnrecordedPlans {
  export interface Encoded {
    readonly kind: "unrecorded"
    readonly fenced: ReadonlyArray<string>
  }
}

/** An import's confirm-plan history, recorded or not, read with the union's own `match` and `guards`. */
export const PlanHistory = PlanHistoryKind.mapMembers(() => Tuple.make(RecordedPlans, UnrecordedPlans)).pipe(
  S.toTaggedUnion("kind")
)
/** The decoded value of `PlanHistory`. */
export type PlanHistory = typeof PlanHistory.Type
/** `PlanHistory` in memory. */
export declare namespace PlanHistory {
  export type Encoded = RecordedPlans.Encoded | UnrecordedPlans.Encoded
}

/** The history's two texts, each read as plan ids: `accepted` may instead be `unrecordedPlanHistory`. */
export class StoredPlanTexts extends S.Opaque<StoredPlanTexts, { readonly brand: unique symbol }>()(
  S.Struct({
    accepted: S.Union([S.Literal(unrecordedPlanHistory), PlanIdsFromText]).pipe(
      S.annotateKey({ description: "The accepted plans' tokens, or unrecorded for a history made before them" })
    ),
    fenced: PlanIdsFromText.pipe(S.annotateKey({ description: "The fenced plans' tokens" }))
  }).pipe($I.annotate("StoredPlanTexts", { description: "An import's two plan-history texts, read as plan ids" }))
) {}
/** `StoredPlanTexts` stored: `ConfirmPlanHistory`'s two texts. */
export declare namespace StoredPlanTexts {
  export interface Encoded {
    readonly accepted: string
    readonly fenced: string
  }
}

/**
 * The history as the import's state and row hold it (`ConfirmPlanHistory`'s two texts) read as a `PlanHistory`, and
 * written back as the same two texts: `accepted` is `unrecordedPlanHistory` for a history made before it was
 * recorded, or the accepted plans' tokens.
 *
 * **Details**
 *
 * The state and the host's import row keep the two texts; they read this codec in lane j of schema-and-unions.
 */
export const PlanHistoryFromStored = StoredPlanTexts.pipe(
  S.decodeTo(PlanHistory, {
    decode: SchemaGetter.transform(({ accepted, fenced }: StoredPlanTexts): PlanHistory.Encoded =>
      P.isString(accepted) ? { kind: "unrecorded", fenced } : { kind: "recorded", accepted, fenced }
    ),
    encode: SchemaGetter.transform(
      Match.type<PlanHistory.Encoded>().pipe(
        Match.discriminatorsExhaustive("kind")({
          recorded: ({ accepted, fenced }) => StoredPlanTexts.make({ accepted, fenced }),
          unrecorded: ({ fenced }) => StoredPlanTexts.make({ accepted: unrecordedPlanHistory, fenced })
        })
      )
    )
  }),
  $I.annotate("PlanHistoryFromStored", {
    description: "An import's two history texts read as a recorded or unrecorded plan history"
  })
)
/** The decoded value of `PlanHistoryFromStored`. */
export type PlanHistoryFromStored = typeof PlanHistoryFromStored.Type
/** `PlanHistoryFromStored` stored: `ConfirmPlanHistory`'s two texts. */
export declare namespace PlanHistoryFromStored {
  export interface Encoded {
    readonly accepted: string
    readonly fenced: string
  }
}
