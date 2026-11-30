/**
 * The import's committed confirm-plan references and expiry fences.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Str from "effect/String"

/** Every accepted reference and fence the import has recorded, even after a take-back or removal. */
export class ConfirmPlanHistory extends S.Opaque<ConfirmPlanHistory, { readonly brand: unique symbol }>()(
  S.Struct({
    accepted: S.String.annotateKey({ description: "Plan ids ever referenced by an accepted confirm" }),
    fenced: S.String.annotateKey({ description: "Plan ids fenced as unused before expiry" })
  }).annotate({ description: "An import's permanent record of accepted and fenced confirm plans" })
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
