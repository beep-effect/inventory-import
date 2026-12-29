/**
 * What keeps a shared draft from being confirmed on this device.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * How many choices of the draft are not settled, by what each waits for
 *
 * @see {@link ConfirmBlock.Encoded} for the `waiting`, `held`, `uncertain` and `refused` fields
 * @category models
 */
export class ConfirmBlock extends S.Opaque<ConfirmBlock, { readonly brand: unique symbol }>()(
  S.Struct({
    waiting: S.Natural.annotateKey({ description: "Choices, or take-backs of them, that still have to go out" }),
    held: S.Natural.annotateKey({ description: "Choices held behind a shared change, which wait for the person" }),
    uncertain: S.Natural.annotateKey({ description: "Choices sent, withdrawn or taken back, with an unknown outcome" }),
    refused: S.Natural.annotateKey({ description: "Choices the import refused, which wait for the person" })
  }).pipe(
    $I.annotate("ConfirmBlock", {
      description: "How many choices of the draft are not settled, by what each waits for"
    })
  )
) {}
export declare namespace ConfirmBlock {
  /**
   * The `ConfirmBlock` shape as it is encoded.
   *
   * @see {@link ConfirmBlock} for the schema that checks the `waiting`, `held`, `uncertain` and `refused` fields
   * @category models
   */
  export interface Encoded {
    readonly waiting: number
    readonly held: number
    readonly uncertain: number
    readonly refused: number
  }
}
