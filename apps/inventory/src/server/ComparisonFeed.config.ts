/**
 * The one setting that turns the inventory feed on: where its local services are and the secrets the server holds for
 * them. `bun run beep app feed up` writes it for this checkout, and the site's Worker reads it as `INVENTORY_FEED`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

const secret = S.RedactedFromValue(S.NonEmptyString)

/**
 * Where the feed's services answer, and what they ask for
 *
 * **Gotchas**
 *
 * None of it may reach a browser, a log or an error text.
 *
 * @see {@link ComparisonFeedSettings.Encoded} for fields such as `electric` and `reader`
 * @category models
 */
export class ComparisonFeedSettings extends S.Opaque<ComparisonFeedSettings, { readonly brand: unique symbol }>()(
  S.Struct({
    electric: S.URLFromString.pipe(S.annotateKey({ description: "Where Electric answers" })),
    electricSecret: secret.pipe(S.annotateKey({ description: "What Electric asks of every reader" })),
    reader: secret.pipe(
      S.annotateKey({ description: "The copy's database, as the role that may only read which build is published" })
    ),
    relaySecret: secret.pipe(S.annotateKey({ description: "What the relay shows to read the change log" }))
  }).pipe(
    $I.annotate("ComparisonFeedSettings", { description: "Where the feed's services answer, and what they ask for" })
  )
) {
  static readonly decodeJsonOption = S.decodeUnknownOption(S.fromJsonString(this))
  static readonly encodeJson = S.encodeEffect(S.fromJsonString(this))
}

export declare namespace ComparisonFeedSettings {
  /**
   * The settings as `INVENTORY_FEED` holds them, inside its JSON text.
   *
   * @see {@link ComparisonFeedSettings} for the schema that checks fields such as `electric` and `reader`
   * @category models
   */
  export interface Encoded {
    readonly electric: string
    readonly electricSecret: string
    readonly reader: string
    readonly relaySecret: string
  }
}
