/**
 * A page of the caller's own claims, and the cursor of the next page.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { MyProposal } from "./MyProposal.value.ts"

/**
 * A page of the caller's own claims, and the cursor of the next page.
 *
 * **Details**
 *
 * `cursor` is none on the last page. Pass it as `after` to read the next one.
 *
 * @see {@link MyProposalPage.Encoded} for the page on the wire.
 * @category models
 */
export class MyProposalPage extends S.Opaque<MyProposalPage, { readonly brand: unique symbol }>()(
  S.Struct({
    entries: S.Array(MyProposal.annotateKey({ description: "One claim." })).annotateKey({
      description: "The claims on this page."
    }),
    cursor: S.String.annotateKey({ description: "Cursor of the next page." }).pipe(S.OptionFromNullOr)
  }).pipe(
    $I.annotate("MyProposalPage", {
      description: "A page of the caller's own claims, and the cursor of the next page."
    })
  )
) {}
export declare namespace MyProposalPage {
  /**
   * The encoded form of MyProposalPage.
   *
   * @see {@link MyProposalPage} for reading a missing cursor as none.
   * @category models
   */
  export interface Encoded {
    readonly entries: ReadonlyArray<MyProposal.Encoded>
    readonly cursor: string | null
  }
}
