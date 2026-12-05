/**
 * Why a row was held, as an older page of the app kept it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { tagOrLegacy } from "@beep/schema/Wire"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { StoredDecision } from "./StoredDecision.value.ts"

/**
 * Why one of the person's rows was held, as an older page kept it
 *
 * **Details**
 *
 * Why a row was held, including the vocabulary the older page wrote.
 *
 * @category models
 */
export const OlderHold = S.Union([
  S.Struct({ kind: tagOrLegacy({ current: "Refused", legacy: "refused" }), reason: S.String }),
  S.Struct({ kind: tagOrLegacy({ current: "Elsewhere", legacy: "elsewhere" }), theirs: StoredDecision }),
  S.Struct({
    kind: tagOrLegacy({ current: "OtherTab", legacy: "othertab" }),
    thisTab: StoredDecision.pipe(S.OptionFromOptionalKey)
  })
]).pipe(
  $I.annotate("OlderHold", { description: "Why one of the person's rows was held, as an older page kept it" }),
  S.toTaggedUnion("kind"),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)
export type OlderHold = typeof OlderHold.Type
export declare namespace OlderHold {
  /**
   * The encoded form accepted by the `OlderHold` schema.
   *
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Refused" | "refused"; readonly reason: string }
    | { readonly kind: "Elsewhere" | "elsewhere"; readonly theirs: StoredDecision.Encoded }
    | { readonly kind: "OtherTab" | "othertab"; readonly thisTab?: StoredDecision.Encoded }
}
