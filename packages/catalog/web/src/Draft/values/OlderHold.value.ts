/**
 * Why a row was held, as an older page of the app kept it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { StoredDecision } from "./StoredDecision.value.ts"

/** Why a row was held, as an older page kept it. */
export const OlderHold = S.Union([
  S.Struct({ kind: S.tag("refused"), reason: S.String }),
  S.Struct({ kind: S.tag("elsewhere"), theirs: StoredDecision }),
  S.Struct({ kind: S.tag("othertab"), thisTab: StoredDecision.pipe(S.OptionFromOptionalKey) })
]).pipe(
  S.annotate({ description: "Why one of the person's rows was held, as an older page kept it" }),
  S.toTaggedUnion("kind")
)
/** The decoded value of `OlderHold`. */
export type OlderHold = typeof OlderHold.Type
export declare namespace OlderHold {
  export type Encoded =
    | { readonly kind: "refused"; readonly reason: string }
    | { readonly kind: "elsewhere"; readonly theirs: StoredDecision.Encoded }
    | { readonly kind: "othertab"; readonly thisTab?: StoredDecision.Encoded }
}
