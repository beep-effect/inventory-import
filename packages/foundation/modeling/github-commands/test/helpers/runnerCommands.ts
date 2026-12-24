import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

/**
 * These tests flag lines that could start a GitHub Actions workflow command. The prefix checks follow
 * `ActionCommand.cs` and `TryProcessCommand` in `ActionCommandManager.cs`. They stop before parsing the command body.
 *
 * - V2 matches `::` after trimming leading .NET whitespace, even when nothing follows the prefix.
 * - The legacy check matches `##[` anywhere in the line. A bare `##` does not match.
 *
 * Split the stream at CRLF, CR or LF, as the runner does.
 * @see {@link isCommand} for the two prefix checks on a single line
 */

/** The runner's line breaks. */
export const LINE_BREAK = /\r\n|\r|\n/

const DOT_NET_WHITESPACE = /^[\u0009-\u000d\u0020\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]/

/**
 * .NET's `Char.IsWhiteSpace`, which is what `TrimStart` removes. Note U+0085 is in it and U+200B and U+FEFF are not.
 */
export const isDotNetWhitespace = (ch: string): boolean => DOT_NET_WHITESPACE.test(ch)

/** Check one line for either command prefix. Use {@link commandLines} to check a whole log. */
export const isCommand = (line: string): boolean => {
  let i = 0
  while (O.exists(Str.charAt(line, i), isDotNetWhitespace)) i++
  return Str.slice(i, i + 2)(line) === "::" || Str.includes("##[")(line)
}

/** The lines of `text` that {@link isCommand} flags as possible commands. */
export const commandLines = (text: string): ReadonlyArray<string> => A.filter(Str.split(LINE_BREAK)(text), isCommand)
