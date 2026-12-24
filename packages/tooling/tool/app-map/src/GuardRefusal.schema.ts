/**
 * One request the mapping guard refused, as a recording writes it to `refusals.json` and a guarded test attaches it
 * to its report as `guard-refusals.json`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * One request the mapping guard refused, and why
 *
 * @see {@link GuardRefusal.Encoded} for fields such as `method` and `url`
 * @category models
 */
export class GuardRefusal extends S.Opaque<GuardRefusal, { readonly brand: unique symbol }>()(
  S.Struct({
    method: S.String.pipe(
      S.annotateKey({ description: "The refused request's method, or the kind of browser target" })
    ),
    url: S.String.pipe(S.annotateKey({ description: "The refused request's address" })),
    reason: S.String.pipe(S.annotateKey({ description: "Why the guard refused it, in words a person can act on" }))
  }).pipe($I.annotate("GuardRefusal", { description: "One request the mapping guard refused, and why" }))
) {
  /**
   * The refusals as JSON text, two spaces to a level so a person can read the file.
   *
   * @category schemas
   */
  static readonly ListJson = S.fromJsonString(S.Array(GuardRefusal), { space: 2 }).pipe(
    withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) }))
  )
}
export declare namespace GuardRefusal {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link GuardRefusal} for the schema that checks fields such as `method` and `url`
   * @category models
   */
  export interface Encoded {
    readonly method: string
    readonly url: string
    readonly reason: string
  }
}
