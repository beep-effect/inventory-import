/**
 * The import's committed confirm-plan references and expiry fences.
 *
 * @packageDocumentation
 */

import { pipe } from "effect/Function"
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

/** Frame an escaped plan id so looking it up never matches a prefix or a neighbouring id. */
export const planToken = (plan: string): string =>
  `|plan:${pipe(plan, Str.replaceAll("%", "%25"), Str.replaceAll("|", "%7C"))}|`
