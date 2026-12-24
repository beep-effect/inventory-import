/**
 * The file the person chose, as the saved progress stores it, so the screen can say which one and read it again
 * from IndexedDB. Its identity is the one it had in `SavedProgress.schema.ts`.
 *
 * @packageDocumentation
 */

import type * as ByteSize from "effect/ByteSize"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { $I } from "../../internal/identity.ts"

// A file's size, stored as its number of bytes. A size as a File gives it is a safe integer, and a generated one is
// drawn as one too: the decoded `ByteSize` admits more, which the stored number cannot hold. Only what is generated
// is said here, so what the size accepts, on every side, is `ByteSizeFromNumber`'s own.
const FileSize = S.ByteSizeFromNumber.annotate({
  toCodecArbitrary: () =>
    S.link<ByteSize.ByteSize>()(
      S.Int.check(S.isBetween({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER })),
      SchemaTransformation.byteSizeFromNumber
    )
})

/**
 * The file the person chose
 *
 * **Details**
 *
 * The file the person chose, so the screen can say which one and read it again from IndexedDB.
 *
 * @see {@link StoredFile.Encoded} for fields such as `name` and `size`
 * @category models
 */
export class StoredFile extends S.Opaque<StoredFile, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.check(S.isMinLength(1), S.isMaxLength(255)).pipe(
      S.annotateKey({ description: "The file's name as it was chosen" })
    ),
    size: FileSize.pipe(S.annotateKey({ description: "The file's size" })),
    lastModified: S.DateTimeUtcFromMillis.pipe(S.annotateKey({ description: "When the file was last changed" })),
    sheet: S.OptionFromNullOr(S.String.check(S.isMinLength(1), S.isMaxLength(200))).pipe(
      S.annotateKey({ description: "The sheet the person picked; null for the first read" })
    )
  }).pipe($I.annotate("StoredFile", { description: "The file the person chose" }))
) {
  static readonly decodeOption = S.decodeOption(this)
}
export declare namespace StoredFile {
  /**
   * `StoredFile` as it is stored.
   *
   * @see {@link StoredFile} for the schema that checks fields such as `name` and `size`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly size: number
    readonly lastModified: number
    readonly sheet: string | null
  }
}
