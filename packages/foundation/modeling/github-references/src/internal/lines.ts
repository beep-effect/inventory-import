/**
 * Reads a text one line at a time with a parser of one line, for the readers that take a whole pull request body.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as O from "effect/Option"
import * as Str from "effect/String"

/**
 * Keeps what a line parser finds in each line of a text, in the order of the lines, and passes over the lines it
 * finds nothing in.
 *
 * **Example** (Keep the lines a parser accepts)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Str from "effect/String"
 * import { parseEachLine } from "./lines.ts"
 *
 * const shouted = parseEachLine((line: string) => (Str.isEmpty(line) ? O.none() : O.some(Str.toUpperCase(line))))
 * shouted("fixes #1\n\nrefs #2") // => ["FIXES #1", "REFS #2"]
 * ```
 *
 * @category combinators
 */
export const parseEachLine =
  <T>(parse: (line: string) => O.Option<T>) =>
  (text: string): Array<T> =>
    A.getSomes(A.map(Str.split(text, "\n"), parse))
