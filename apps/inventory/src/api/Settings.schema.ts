/**
 * Shares the address decoder used by server settings and public browser flags. Both treat an empty value as
 * an absent address and require any nonempty value to be a URL.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../internal/identity.ts"

/**
 * An address setting: empty is none, anything else a URL
 *
 * **Details**
 *
 * An address setting decoded straight to its Option: empty is none, anything else must be a URL. Read it with
 * `Config.withDefault(O.none())` so an unset setting is none too.
 *
 *
 *
 * @see {@link OptionalUrl.Encoded} for an empty string or a URL
 * @category models
 */
export const OptionalUrl = S.Union([
  S.Literal("").pipe(
    S.decodeTo(S.Option(S.URL), {
      decode: SchemaGetter.transform(() => O.none()),
      encode: SchemaGetter.forbiddenEncoding
    })
  ),
  S.URLFromString.pipe(
    S.decodeTo(S.Option(S.URL), {
      decode: SchemaGetter.transform(O.some),
      encode: SchemaGetter.forbiddenEncoding
    })
  )
]).pipe(
  $I.annotate("OptionalUrl", { description: "An address setting: empty is none, anything else a URL" }),
  withStatics((schema) => ({ decodeExit: S.decodeExit(schema) }))
)

export type OptionalUrl = typeof OptionalUrl.Type

export declare namespace OptionalUrl {
  /**
   * The encoded value of `OptionalUrl`, written out: the setting's text.
   *
   * @see {@link OptionalUrl} for the decoder that treats an empty string as an absent URL
   * @category models
   */
  export type Encoded = string
}
