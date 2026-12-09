/**
 * Escapes each magic character of a glob, so the pattern matches only its own text. The output must stay byte for byte what minimatch writes.
 *
 * **Details**
 *
 * Ported from minimatch@11.0.8 (https://github.com/isaacs/minimatch, BlueOak-1.0.0); its notice is in the package's LICENSE.
 *
 * the options type comes from the extracted types leaf, and the
 * nested mode ternaries are a per-mode table (backslash or bracket) holding
 * the magic-character regexes, replacement and leading #/! escapes; output is
 * identical to upstream.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import type { EngineOptions } from "./types.ts"

const backslashMode = {
  withBraces: /[?*()[\]\\{}]/g,
  withoutBraces: /[?*()[\]\\]/g,
  replacement: "\\$&",
  comment: "\\#",
  negation: "\\!"
}

const bracketMode = {
  withBraces: /[?*()[\]{}]/g,
  withoutBraces: /[?*()[\]]/g,
  replacement: "[$&]",
  comment: "[#]",
  negation: "@(!)"
}

/**
 * Escape all magic characters in a glob pattern.
 *
 * **Details**
 *
 * If the `windowsPathsNoEscape` option is used, then characters are escaped
 * by wrapping in `[]`, because a magic character wrapped in a character class
 * can only be satisfied by that exact character. In this mode, `\` is _not_
 * escaped, because it is not interpreted as a magic character, but instead as
 * a path separator.
 *
 * If the `magicalBraces` option is used, then braces (`{` and `}`) will be
 * escaped.
 *
 * A leading `#` or `!` is escaped as well, so that the result is never a
 * comment or a negated pattern. In `windowsPathsNoEscape` mode, a leading `!`
 * is written as `@(!)`, because `[!` starts a negated class.
 *
 * @category converting
 */
export const escape: {
  /**
   * Data-last: the options first, for a pipe.
   *
   * **Example** (Escape braces in Windows path mode)
   *
   * ```ts
   * import { escape } from "./escape.ts"
   *
   * escape({ magicalBraces: true, windowsPathsNoEscape: true })("{a,b}") // => "[{]a,b[}]"
   * ```
   */
  (options?: Pick<EngineOptions, "windowsPathsNoEscape" | "magicalBraces">): (s: string) => string
  /**
   * Data-first: the glob, then the options.
   *
   * **Example** (Escape a wildcard with a backslash)
   *
   * ```ts
   * import { escape } from "./escape.ts"
   *
   * escape("*.ts", { windowsPathsNoEscape: false }) // => "\\*.ts"
   * ```
   */
  (s: string, options?: Pick<EngineOptions, "windowsPathsNoEscape" | "magicalBraces">): string
} = dual(
  (args) => P.isString(args[0]),
  (s: string, options?: Pick<EngineOptions, "windowsPathsNoEscape" | "magicalBraces">): string => {
    const given = O.fromUndefinedOr(options)
    const windowsPathsNoEscape = O.exists(given, (o) => o.windowsPathsNoEscape === true)
    const magicalBraces = O.exists(given, (o) => o.magicalBraces === true)
    const mode = windowsPathsNoEscape ? bracketMode : backslashMode
    const escaped = Str.replace(magicalBraces ? mode.withBraces : mode.withoutBraces, mode.replacement)(s)
    const leading = Str.startsWith("#")(escaped) ? mode.comment : Str.startsWith("!")(escaped) ? mode.negation : ""
    return Str.isEmpty(leading) ? escaped : `${leading}${Str.slice(1)(escaped)}`
  }
)
