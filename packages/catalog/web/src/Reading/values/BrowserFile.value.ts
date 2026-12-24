/**
 * A browser file as it crosses to the reader worker: passed as it is, since the structured clone copies a `File` and
 * the worker reads it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

// What a generated file is drawn from: its name and its text. A browser file has no schema of its own to draw one.
class DrawnFile extends S.Opaque<DrawnFile, { readonly brand: unique symbol }>()(
  S.Struct({ name: S.NonEmptyString, text: S.String }).pipe(
    $I.annotate("DrawnFile", {
      description: "A file a test generates: its name and its text"
    })
  )
) {}

/**
 * A file copied to the reader worker by the browser
 *
 * **Details**
 *
 * Structured clone copies the file itself so the worker can read it.
 *
 * @see {@link BrowserFile.Encoded} for the `File` input
 * @category models
 */
export const BrowserFile = S.instanceOf(File, {
  toCodecArbitrary: () =>
    S.link<File>()(DrawnFile, {
      decode: SchemaGetter.transform((drawn: DrawnFile) => new File([drawn.text], drawn.name)),
      encode: SchemaGetter.forbiddenEncoding
    })
}).pipe(
  $I.annotate("BrowserFile", { description: "A file copied to the reader worker by the browser" }),
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)

export type BrowserFile = typeof BrowserFile.Type
export declare namespace BrowserFile {
  /**
   * The encoded form accepted by the `BrowserFile` schema.
   *
   * @see {@link BrowserFile} for the schema that checks the `File` input
   * @category models
   */
  export type Encoded = File
}
