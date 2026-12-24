/**
 * A file the person chose, read as an Effect that fails with `FileMoved` instead of dying. The one thing a reader must
 * not break: the browser holds a chosen file by reference, so moving, renaming, deleting or editing it on disk after it
 * was chosen makes every later read reject. That is the file, not a bug, and it is said in its own words ("The file was
 * moved or changed, choose it again").
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * A chosen file that the browser could no longer read
 *
 * **Details**
 *
 * The chosen file could not be read any more: it was moved, renamed, deleted or changed on disk after it was chosen.
 * `cause` is what the browser rejected with (`NotReadableError`, `NotFoundError`), kept whole for the log.
 *
 * @see {@link FileMoved.Encoded} for the `_tag` and `cause` fields
 * @category errors
 */
export class FileMoved extends S.TaggedError<FileMoved, { readonly brand: unique symbol }>($I.id("FileMoved"))(
  "FileMoved",
  {
    cause: S.Defect({ includeStack: true }).annotateKey({ description: "What the browser rejected the read with" })
  },
  { description: "A chosen file that the browser could no longer read" }
) {
  /** Preserve the cause of the rejected operation. */
  static readonly fromCause = (cause: unknown) => FileMoved.make({ cause })

  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly encodeOption = S.encodeOption(this)
  static readonly is = S.is(this)
}
export declare namespace FileMoved {
  /**
   * `FileMoved` as it is encoded.
   *
   * @see {@link FileMoved} for the schema that checks the `_tag` and `cause` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "FileMoved"
    readonly cause: S.Json
  }
}

/**
 * The bytes of a chosen file, or `FileMoved` when the browser can no longer read it.
 *
 * **Example** (Reading a chosen file as UTF-8 bytes)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { fileBytes } from "@inventory/client/File.browser"
 *
 * const bytes = await Effect.runPromise(fileBytes(new Blob(["é"])))
 * Array.from(new Uint8Array(bytes))
 * // => [195, 169]
 * ```
 *
 * @category programs
 */
export const fileBytes = (file: Blob): Effect.Effect<ArrayBuffer, FileMoved> =>
  Effect.tryPromise({ try: () => file.arrayBuffer(), catch: FileMoved.fromCause })
