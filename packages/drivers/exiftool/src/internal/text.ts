/**
 * The text clean-ups the ExifTool service shares: a file ending read in lower case as one of the endings exiftool may
 * write, and captured output without its surrounding whitespace.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { ExiftoolWritableExtension } from "../ExiftoolModels.rules.ts"
import { $I } from "./identity.ts"

/**
 * A file ending, without its dot, read in lower case as one of the endings exiftool may write.
 *
 * **Example** (Read an upper-case ending)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { WritableExtensionText } from "./text.ts"
 *
 * O.isSome(WritableExtensionText.decodeOption("PNG")) // => true
 * O.isNone(WritableExtensionText.decodeOption("mp4")) // => true
 * ```
 *
 * @see {@link WritableExtensionText.Encoded} for the writable extension text supplied as a string
 * @category models
 */
export const WritableExtensionText = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  S.decodeTo(ExiftoolWritableExtension),
  $I.annotate("WritableExtensionText", {
    description: "A file ending, without its dot, read in lower case as one of the endings exiftool may write."
  }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

export type WritableExtensionText = typeof WritableExtensionText.Type

export declare namespace WritableExtensionText {
  /**
   * {@link WritableExtensionText} as it is encoded: the ending as the file spells it.
   *
   * @see {@link WritableExtensionText} for the schema that checks the writable extension text supplied as a string
   * @category models
   */
  export type Encoded = string
}

/** Whitespace at either edge of a text, line breaks included. */
const EDGE_WHITESPACE = /^\s+|\s+$/g

/**
 * The text without the whitespace at its two edges.
 *
 * **Example** (Strip a trailing newline)
 *
 * ```ts
 * import { stripEdges } from "./text.ts"
 *
 * stripEdges("  13.10\n") // => "13.10"
 * ```
 *
 * @category formatting
 */
export const stripEdges = (text: string): string => Str.replace(EDGE_WHITESPACE, "")(text)
