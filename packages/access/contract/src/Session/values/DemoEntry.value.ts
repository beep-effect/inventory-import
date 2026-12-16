/**
 * The only value a browser can supply when opening an emailed demo link.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { DemoTicket } from "./DemoTicket.value.ts"

/**
 * A request to open the demo named by an emailed link
 *
 * @see {@link DemoEntry.Encoded} for the ticket the browser submits when the reader opens the workspace.
 * @category models
 */
export class DemoEntry extends S.Opaque<DemoEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    ticket: DemoTicket.pipe(S.annotateKey({ description: "The private proof from the email" }))
  }).pipe($I.annotate("DemoEntry", { description: "A request to open the demo named by an emailed link" }))
) {
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace DemoEntry {
  /**
   * A link redemption without any caller-selected account, organization or role.
   *
   * @see {@link DemoEntry} for the schema that checks the submitted ticket and redacts it.
   * @category models
   */
  export interface Encoded {
    readonly ticket: DemoTicket.Encoded
  }
}
