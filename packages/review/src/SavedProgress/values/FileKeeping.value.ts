/**
 * The keeping of the file chosen under one progress key: which save is current, and whether the browser would not
 * keep its file. Only the current save's failure is said: a save replaced by another file, or let go by Start again,
 * fails without a word beside the file chosen since.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * Which save of the chosen file is current, and how it went
 *
 * **Details**
 *
 * Which save of the chosen file is current, and whether the browser would not keep it.
 *
 * @see {@link FileKeeping.Encoded} for the `save` and `notKept` fields
 * @category models
 */
export class FileKeeping extends S.Opaque<FileKeeping, { readonly brand: unique symbol }>()(
  S.Struct({
    save: S.Option(S.Symbol).annotateKey({
      description: "The current save's ticket, made by each keep; none once the file is let go"
    }),
    notKept: S.Boolean.annotateKey({ description: "Whether the browser would not keep the current save's file" })
  }).pipe($I.annotate("FileKeeping", { description: "Which save of the chosen file is current, and how it went" }))
) {}
export declare namespace FileKeeping {
  /**
   * The keeping of a chosen file as it is encoded (it lives in memory only).
   *
   * @see {@link FileKeeping} for the schema that checks the `save` and `notKept` fields
   * @category models
   */
  export interface Encoded {
    readonly save: O.Option<symbol>
    readonly notKept: boolean
  }
}
