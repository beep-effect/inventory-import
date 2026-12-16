/**
 * Display paths in command diagnostics. Filesystem operations keep the paths they received.
 *
 * @packageDocumentation
 */

import { homedir } from "node:os"

import * as A from "effect/Array"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Regex from "effect/RegExp"
import * as Str from "effect/String"

import * as Path from "@beep/utils/Path"

const longestFirst = Order.mapInput(Order.flip(Order.Number), (part: string) => part.length)

const checkout = Path.resolve(import.meta.dirname, "../../../../..")

/**
 * Rewrites repository and home prefixes in a diagnostic, including repeated paths from the operating system.
 * A path supplied separately can also be outside both directories, in which case it is relative to the repository.
 *
 * **Example** (Displaying a repository path in a diagnostic)
 *
 * ```ts
 * import { diagnosticPath } from "@beep/cli-help/DiagnosticPath"
 *
 * diagnosticPath({ text: "could not read /example/repo/data.csv", root: "/example/repo" })
 * // => "could not read ./data.csv"
 * ```
 *
 * @category formatting
 */
export const diagnosticPath = ({
  text,
  file,
  root,
  home
}: {
  readonly text: string
  readonly file?: string | undefined
  readonly root?: string | undefined
  readonly home?: string
}): string => {
  const from = P.isString(root) ? root : checkout
  const prefixes: Record<string, string> = { [homedir()]: "~", [from]: "." }
  if (P.isString(home)) prefixes[home] = "~"
  if (
    P.isString(file) &&
    Path.isAbsolute(file) &&
    !R.some(prefixes, (_, dir) => file === dir || Str.startsWith(file, dir + Path.sep))
  ) {
    R.assignProperty(prefixes, file, Path.relative(from, file))
  }
  const alternatives = A.sort(
    A.filter(R.keys(prefixes), (part) => part.length > 1),
    longestFirst
  )
  const pattern = new RegExp(
    /(^|[\s'"`(=,:[]|file:\/\/)/.source +
      "(" +
      A.join(A.map(alternatives, Regex.escape), "|") +
      ")" +
      /(?=$|[\\/\s'"`),:;!?\]]|\.(?=\s|$))/.source,
    "g"
  )
  return pattern[Symbol.replace](text, (_whole, before: string, prefix: string) => before + prefixes[prefix])
}
