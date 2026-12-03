/**
 * What the contract's email names share beyond the kit's `Email`: a generator, since the kit's own checks cannot steer
 * one (a property test of any shape holding an email would find no value). The one thing not to break: a value this
 * generates is one the kit's `Email` reads.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { Email } from "@beep/schema/Email"

/** Addresses the kit's `Email` reads, as text: lower case, with a dot after the `@`. */
const GeneratedAddress = S.String.check(S.isPattern(/^[a-z][a-z0-9]{0,15}@[a-z]{1,12}\.(test|com)$/))

/**
 * The kit's `Email` on its decoded side, with a generator of its own: an address from `GeneratedAddress`, decoded by
 * the kit. Put last in an email name's decoding (`S.decodeTo(GeneratedEmail)`); it leaves the encoded side, the wire
 * and the API document, as they were.
 *
 * @category schemas
 */
export const GeneratedEmail = S.declare(S.is(Email), {
  toCodecArbitrary: () =>
    S.link<Email>()(GeneratedAddress, {
      decode: SchemaGetter.transformEffect((text) =>
        S.decodeEffect(Email)(text).pipe(Effect.mapError((error) => error.issue))
      ),
      encode: SchemaGetter.forbiddenEncoding
    })
})

/**
 * The decoded value of `GeneratedEmail`: the kit's `Email`.
 *
 * @category models
 */
export type GeneratedEmail = typeof GeneratedEmail.Type

/** The encoded value of `GeneratedEmail`, written out: already the kit's `Email`, since it only adds a generator. */
export declare namespace GeneratedEmail {
  export type Encoded = Email
}
