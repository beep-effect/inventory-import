/**
 * The secrets `feed up` makes for one checkout's inventory feed.
 *
 * @packageDocumentation
 */

import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { $I } from "../../../../src/internal/identity.ts"

const secret = S.RedactedFromValue(S.NonEmptyString)

/** 32 random bytes in hexadecimal, so that each may stand in a URL as it is. */
const minted = () => Redacted.make(SecureRandom.randomHexUnsafe(32))

/**
 * One password for each role of the feed's database, Electric's secret and the relay's.
 *
 * @see {@link FeedSecrets.Encoded} for fields such as `relay` and `electricSecret`
 * @category models
 */
export class FeedSecrets extends S.Opaque<FeedSecrets, { readonly brand: unique symbol }>()(
  S.Struct({
    owner: secret.pipe(S.annotateKey({ description: "The database's own superuser" })),
    relay: secret.pipe(S.annotateKey({ description: "The role that writes the copy" })),
    electric: secret.pipe(S.annotateKey({ description: "The role Electric replicates with" })),
    reader: secret.pipe(S.annotateKey({ description: "The role the site looks up a published build with" })),
    electricSecret: secret.pipe(S.annotateKey({ description: "What Electric asks of every reader" })),
    relaySecret: secret.pipe(S.annotateKey({ description: "What the relay shows the site" }))
  }).pipe($I.annotate("FeedSecrets", { description: "The secrets of one checkout's inventory feed" }))
) {
  static readonly decodeJson = S.decodeEffect(S.fromJsonString(this))
  static readonly encodeJson = S.encodeEffect(S.fromJsonString(this))
  static readonly mint = () =>
    FeedSecrets.make({
      owner: minted(),
      relay: minted(),
      electric: minted(),
      reader: minted(),
      electricSecret: minted(),
      relaySecret: minted()
    })
}

export declare namespace FeedSecrets {
  /**
   * The secrets as the checkout's private file holds them.
   *
   * @see {@link FeedSecrets} for the schema that checks fields such as `relay` and `electricSecret`
   * @category models
   */
  export interface Encoded {
    readonly owner: string
    readonly relay: string
    readonly electric: string
    readonly reader: string
    readonly electricSecret: string
    readonly relaySecret: string
  }
}
