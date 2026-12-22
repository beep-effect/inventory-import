import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

/**
 * What the GitHub Actions runner reads as a workflow command, written from the runner's own source (its
 * `ActionCommand.cs` and `ActionCommandManager.cs`, `TryProcessCommand`) and used by the tests alone. The runner tries
 * two parsers on every line:
 *
 * - V2 (`TryParseV2`): `message.TrimStart()` with .NET's whitespace, then `StartsWith("::")`.
 * - legacy (`TryParse`): `message.IndexOf("##[")`, the `Prefix` constant, so `##[` is a command WHEREVER it occurs in
 *   the line. A bare `##`, with no `[` straight after it, is not a command.
 *
 * Lines are what .NET reading a stream gives: split at CRLF, CR or LF.
 * @see {@link isCommand} for the two parser rules for a single line
 */

/** The runner's line breaks. */
export const LINE_BREAK = /\r\n|\r|\n/

const DOT_NET_WHITESPACE = /^[\u0009-\u000d\u0020\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]/

/**
 * .NET's `Char.IsWhiteSpace`, which is what `TrimStart` removes. Note U+0085 is in it and U+200B and U+FEFF are not.
 */
export const isDotNetWhitespace = (ch: string): boolean => DOT_NET_WHITESPACE.test(ch)

/** Test one line with both parsers. Use {@link commandLines} to check a whole log. */
export const isCommand = (line: string): boolean => {
  let i = 0
  while (O.exists(Str.charAt(line, i), isDotNetWhitespace)) i++
  return Str.slice(i, i + 2)(line) === "::" || Str.includes("##[")(line)
}

/** The lines of `text` that {@link isCommand} recognizes as commands. */
export const commandLines = (text: string): ReadonlyArray<string> => A.filter(Str.split(LINE_BREAK)(text), isCommand)
