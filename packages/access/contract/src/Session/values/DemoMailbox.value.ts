/**
 * One address as entered to request a new email. An address is never a proof of identity.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { AccountEmail } from "../../values/AccountEmail.value.ts"

/**
 * One recipient address, normalized and redacted
 *
 * @see {@link DemoMailbox.Encoded} for the email address to submit when requesting another link.
 * @category models
 */
export class DemoMailbox extends S.Opaque<DemoMailbox, { readonly brand: unique symbol }>()(
  S.Struct({
    email: AccountEmail.pipe(S.annotateKey({ description: "The recipient's sign-in address" }))
  }).pipe($I.annotate("DemoMailbox", { description: "One recipient address, normalized and redacted" }))
) {
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace DemoMailbox {
  /**
   * The address supplied by the user.
   *
   * @see {@link DemoMailbox} for the schema that normalizes and redacts the address.
   * @category models
   */
  export interface Encoded {
    readonly email: AccountEmail.Encoded
  }
}
