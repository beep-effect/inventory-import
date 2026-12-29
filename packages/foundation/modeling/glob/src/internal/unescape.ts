/**
 * Removes the escapes of a glob, the inverse of escape. The output must stay what minimatch writes.
 *
 * **Details**
 *
 * Ported from minimatch@11.0.8 (https://github.com/isaacs/minimatch, BlueOak-1.0.0); its notice is in the package's LICENSE.
 *
 * the options type comes from the extracted types leaf, and
 * leading `@(!)` prefixes are stripped by one anchored match instead of
 * upstream's recursion per prefix, so long prefix runs cannot exhaust the
 * call stack; output is identical to upstream.
 *
 * The bracket escapes are read as minimatch@11.0.23 reads them: a character outside the basic plane is one
 * character, and one escape may follow another (`[a][b]`).
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import type { EngineOptions } from "./types.ts"

type UnescapeOptions = Pick<EngineOptions, "windowsPathsNoEscape" | "magicalBraces">

const leadingNegations = /^(?:@\(!\))+/

const removeEscapes: {
  (s: string, windowsPathsNoEscape: boolean, magicalBraces: boolean): string
  (windowsPathsNoEscape: boolean, magicalBraces: boolean): (s: string) => string
} = dual(3, (s: string, windowsPathsNoEscape: boolean, magicalBraces: boolean): string => {
  if (magicalBraces) {
    return windowsPathsNoEscape
      ? Str.replace(/\[([^/\\])\]/gu, "$1")(s)
      : Str.replace(/\\([^/])/g, "$1")(Str.replace(/(\\.)|\[([^/\\])\]/gu, "$1$2")(s))
  }
  return windowsPathsNoEscape
    ? Str.replace(/\[([^/\\{}])\]/gu, "$1")(s)
    : Str.replace(/\\([^/{}])/g, "$1")(Str.replace(/(\\.)|\[([^/\\{}])\]/gu, "$1$2")(s))
})

/**
 * Un-escape a string that has been escaped with `escape`.
 *
 * **Details**
 *
 * If the `windowsPathsNoEscape` option is used, then square-bracket escapes
 * are removed, but not backslash escapes. For example, it will turn the
 * string `'[*]'` into `*`, but it will not turn `'\\*'` into `'*'`, because
 * `\` is a path separator in `windowsPathsNoEscape` mode.
 *
 * When `windowsPathsNoEscape` is not set, then both square-bracket escapes
 * and backslash escapes are removed.
 *
 * In `windowsPathsNoEscape` mode, a leading `@(!)` (how `escape` writes a
 * leading `!`) is turned back into `!`.
 *
 * **Gotchas**
 *
 * Slashes (and backslashes in `windowsPathsNoEscape` mode) cannot be escaped
 * or unescaped.
 *
 * When `magicalBraces` is not set, escapes of braces (`{` and `}`) will not
 * be unescaped.
 * Here, disabling `magicalBraces` means passing `false`; omitting the option
 * uses its default of `true`.
 *
 * @category converting
 */
export const unescape: {
  /**
   * Data-last: the options first, for a pipe.
   *
   * **Example** (Keep a brace escape when braces are not magical)
   *
   * ```ts
   * import { unescape } from "./unescape.ts"
   *
   * unescape({ magicalBraces: false })("[{]") // => "[{]"
   * ```
   */
  (options?: UnescapeOptions): (s: string) => string
  /**
   * Data-first: the escaped glob, then the options.
   *
   * **Example** (Remove bracket escapes, keeping Windows separators)
   *
   * ```ts
   * import { unescape } from "./unescape.ts"
   *
   * unescape("[*]", { windowsPathsNoEscape: true }) // => "*"
   * ```
   */
  (s: string, options?: UnescapeOptions): string
} = dual(
  (args) => P.isString(args[0]),
  (s: string, options?: UnescapeOptions): string => {
    const given = O.fromUndefinedOr(options)
    const magicalBraces = !O.exists(given, (o) => o.magicalBraces === false)
    const windowsPathsNoEscape = O.exists(given, (o) => o.windowsPathsNoEscape === true)
    const prefixLength = windowsPathsNoEscape
      ? O.match(Str.match(leadingNegations)(s), { onNone: () => 0, onSome: (found) => found[0].length })
      : 0
    return `${Str.repeat(prefixLength / 4)("!")}${removeEscapes(Str.slice(prefixLength)(s), windowsPathsNoEscape, magicalBraces)}`
  }
)
