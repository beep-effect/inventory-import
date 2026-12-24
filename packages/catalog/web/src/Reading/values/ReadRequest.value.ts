/**
 * What the page asks the reader worker: one file, and the sheet the person chose. It crosses in the schema's encoded
 * form and the worker decodes it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { BrowserFile } from "./BrowserFile.value.ts"

/**
 * A file and sheet crossing to the reader worker
 *
 * **Details**
 *
 * What the page asks the reader: one file, and the sheet the person chose (null the first time).
 *
 * @see {@link ReadRequest.Encoded} for the `file` and `sheet` fields
 * @category models
 */
export class ReadRequest extends S.Opaque<ReadRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    file: BrowserFile.annotateKey({ description: "The browser file chosen by the person" }),
    sheet: S.OptionFromNullOr(S.String).annotateKey({
      description: "Chosen sheet, or null on the wire for the first read"
    })
  }).pipe($I.annotate("ReadRequest", { description: "A file and sheet crossing to the reader worker" }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)

  /** The file name that can still be shown if the worker refuses the rest of the request. */
  static readonly FileNameHint = S.Struct({ file: S.Struct({ name: S.NonEmptyString }) }).pipe(
    withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
  )
}
export declare namespace ReadRequest {
  /**
   * The encoded form accepted by the `ReadRequest` schema, with `file`, `sheet`.
   *
   * @see {@link ReadRequest} for the schema that checks the `file` and `sheet` fields
   * @category models
   */
  export interface Encoded {
    readonly file: File
    readonly sheet: string | null
  }
}
