/**
 * A browser file as it crosses to the reader worker: passed as it is, since the structured clone copies a `File` and
 * the worker reads it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

// What a generated file is drawn from: its name and its text. A browser file has no schema of its own to draw one.
class DrawnFile extends S.Opaque<DrawnFile, { readonly brand: unique symbol }>()(
  S.Struct({ name: S.NonEmptyString, text: S.String }).annotate({
    description: "A file a test generates: its name and its text"
  })
) {}

// A browser file, passed as it is: the structured clone copies it, and the worker reads it. Only what is generated
// for it is said here, so it is refused in the same words as before.
export const BrowserFile = S.instanceOf(File, {
  toCodecArbitrary: () =>
    S.link<File>()(DrawnFile, {
      decode: SchemaGetter.transform((drawn: DrawnFile) => new File([drawn.text], drawn.name)),
      encode: SchemaGetter.forbiddenEncoding
    })
})

export type BrowserFile = typeof BrowserFile.Type
export declare namespace BrowserFile {
  export type Encoded = File
}
