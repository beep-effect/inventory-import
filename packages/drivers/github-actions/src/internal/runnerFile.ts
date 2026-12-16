/**
 * The runner-file heredoc protocol (`GITHUB_OUTPUT`, `GITHUB_ENV` and `GITHUB_STATE` all take
 * `name<<DELIM\nvalue\nDELIM\n`), spelled once for `ActionOutputs` and `ActionState`.
 *
 * **Details**
 *
 * Delimiters are derived, never random. GitHub's own toolkit uses a random UUID here and accepts the tiny chance of
 * collision. Deriving the delimiter instead makes collision impossible rather than improbable, needs no randomness (so
 * no `Crypto` in `R` and no unreproducible output) and is trivially testable. A value that contains a delimiter would
 * terminate its block early and corrupt every entry after it, which is a value-controlled injection into the runner's
 * own file.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./identity.ts"

/** The base delimiter for a heredoc block. */
const BASE_DELIMITER = "EFFECTED_EOF"

/** One base delimiter and the underscore run that follows it. */
const DELIMITER_RUN = /EFFECTED_EOF_*/g

/** The characters and runs that break a block's name line. */
const UNUSABLE_NAME = /[\r\n=]|<<|<$/u

/**
 * The line ending a heredoc block is framed with: CRLF on a Windows runner, LF elsewhere.
 *
 * **Example** (Name the Windows framing)
 *
 * ```ts
 * import { LineEnding } from "./runnerFile.ts"
 *
 * LineEnding.is("\r\n") // => true
 * ```
 *
 * @see {@link LineEnding.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: the runner's own line-break bytes, written into its file as they are
export const LineEnding = LiteralKit(["\n", "\r\n"]).pipe(
  $I.annotate("LineEnding", {
    description: "The line ending a heredoc block is framed with: CRLF on a Windows runner, LF elsewhere."
  })
)

export type LineEnding = typeof LineEnding.Type

export declare namespace LineEnding {
  /**
   * {@link LineEnding} as it is encoded.
   *
   * @see {@link LineEnding} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "\n" | "\r\n"
}

/**
 * One heredoc block to frame: its name, its value and the line ending the runner expects.
 *
 * **Example** (Describe a block for a Linux runner)
 *
 * ```ts
 * import { HeredocBlock } from "./runnerFile.ts"
 *
 * HeredocBlock.make({ name: "answer", value: "42", lineEnding: "\n" }).name // => "answer"
 * ```
 *
 * @see {@link HeredocBlock.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class HeredocBlock extends S.Opaque<HeredocBlock, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The entry's name, already checked with isUsableName." })),
    value: S.String.pipe(S.annotateKey({ description: "The entry's value, written byte for byte." })),
    lineEnding: LineEnding.pipe(S.annotateKey({ description: "CRLF on a Windows runner, LF elsewhere." }))
  }).pipe(
    $I.annotate("HeredocBlock", {
      description: "One heredoc block to frame: its name, its value and the line ending the runner expects."
    })
  )
) {}

export declare namespace HeredocBlock {
  /**
   * {@link HeredocBlock} as it is encoded.
   *
   * @see {@link HeredocBlock} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly value: string
    readonly lineEnding: LineEnding.Encoded
  }
}

/**
 * A delimiter guaranteed absent from `value`.
 *
 * **Example** (Avoid an existing delimiter run)
 *
 * ```ts
 * import { delimiterFor } from "./runnerFile.ts"
 *
 * delimiterFor("EFFECTED_EOF__") // => "EFFECTED_EOF___"
 * ```
 *
 * @category converting
 */
export const delimiterFor = (value: string): string => {
  // Each match consumes the underscore run after one base delimiter, and no base delimiter can begin inside that run,
  // so the global scan resumes exactly where the run ends.
  const longestRun = A.reduce(A.fromIterable(Str.matchAll(DELIMITER_RUN)(value)), -1, (longest, match) =>
    Math.max(longest, match[0].length - BASE_DELIMITER.length)
  )
  return longestRun < 0 ? BASE_DELIMITER : `${BASE_DELIMITER}${Str.repeat(longestRun + 1)("_")}`
}

/**
 * Whether `name` can head a block without breaking the structure it lives in: non-empty, free of the line breaks that
 * would end it early, and free of the separators the runner's file-command parser would re-split the line on.
 *
 * **Details**
 *
 * The runner (`FileCommandManager`) locates the first `=` and the first `<<` on each line and whichever comes first
 * decides the shape: a `key=value` property assignment, or a `name<<delimiter` heredoc block. Because a block line is
 * always `name<<DELIMITER`, an `=` anywhere in the name precedes the marker and the line parses as a property
 * assignment cut at that `=`, leaving every line of the block to be read as stray entries; a `<<` inside the name
 * splits there instead and yields a delimiter the terminating line can never match. Either way the entries after the
 * malformed block are corrupted, so both separators are refused. A name ending in a single `<` corrupts the block the
 * same way: the composed header `name<<<DELIMITER` matches the runner's first `<<` one character early, so the
 * delimiter it waits for is `<DELIMITER` and the terminating line never matches, and the whole file is lost. An
 * interior `<` is safe (`a<b` still composes a header that splits exactly at the marker), so only the trailing
 * position is refused.
 *
 * **Example** (Reject runner-file separators)
 *
 * ```ts
 * import { isUsableName } from "./runnerFile.ts"
 *
 * isUsableName("a<b") // => true
 * isUsableName("a=") // => false
 * isUsableName("a<") // => false
 * ```
 *
 * @category predicates
 */
export const isUsableName = (name: string): boolean => Str.isNonEmpty(name) && !UNUSABLE_NAME.test(name)

/**
 * One heredoc block, ready to append. The caller has checked the name with {@link isUsableName}.
 *
 * **Details**
 *
 * Use CRLF framing for Windows runners and LF elsewhere. The framing newline stays separate from a terminal CR in the
 * payload, which the Windows runner would otherwise consume as part of CRLF. Payload bytes are unchanged.
 *
 * **Example** (Frame a validated output name)
 *
 * ```ts
 * import { heredocBlock } from "./runnerFile.ts"
 *
 * heredocBlock({ name: "answer", value: "42", lineEnding: "\n" }) // => "answer<<EFFECTED_EOF\n42\nEFFECTED_EOF\n"
 * ```
 *
 * @category converting
 */
export const heredocBlock = ({ lineEnding, name, value }: HeredocBlock.Encoded): string => {
  const delimiter = delimiterFor(value)
  return `${name}<<${delimiter}${lineEnding}${value}${lineEnding}${delimiter}${lineEnding}`
}
