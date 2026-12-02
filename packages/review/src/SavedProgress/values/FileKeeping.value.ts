/**
 * The keeping of the file chosen under one progress key: which save is current, and whether the browser would not
 * keep its file. Only the current save's failure is said: a save replaced by another file, or let go by Start again,
 * fails without a word beside the file chosen since.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("SavedProgress")

/** Which save of the chosen file is current, and whether the browser would not keep it. */
export class FileKeeping extends S.Opaque<FileKeeping, { readonly brand: unique symbol }>()(
  S.Struct({
    save: S.Option(S.Symbol).annotateKey({
      description: "The current save's ticket, made by each keep; none once the file is let go"
    }),
    notKept: S.Boolean.annotateKey({ description: "Whether the browser would not keep the current save's file" })
  }).pipe($I.annoteSchema("FileKeeping", { description: "Which save of the chosen file is current, and how it went" }))
) {}
/** The keeping of a chosen file as it is encoded (it lives in memory only). */
export declare namespace FileKeeping {
  export interface Encoded {
    readonly save: O.Option<symbol>
    readonly notKept: boolean
  }
}
