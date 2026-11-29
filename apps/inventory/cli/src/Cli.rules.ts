/**
 * What the CLI reads before a command does: the words it is started with, where one command hands all of its own
 * on to another tool.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

/** The commands whose words all go on to the tool they start: `dev https` hands its own to vite. */
const handsOn: ReadonlyArray<ReadonlyArray<string>> = [["dev", "https"]]

/** The words the CLI keeps for itself after a command's name: they still show its help. */
const ownWords: ReadonlyArray<string> = ["--", "--help", "-h", "--version", "--completions", "--wizard", "--log-level"]

/**
 * The words with `--` put after a command that hands its own on, so a flag of the tool's (`--port 5174`) is not read
 * as one of the CLI's. Words that already start with `--`, or that ask for the CLI's help, are left as they are.
 *
 * @example
 * passedThrough(["dev", "https", "--port", "5174"]) // ["dev", "https", "--", "--port", "5174"]
 * passedThrough(["db", "migrate"]) // ["db", "migrate"]
 *
 * @category rules
 */
export const passedThrough = (args: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.match(
    A.filter(handsOn, (command) => A.join(A.take(args, A.length(command)), " ") === A.join(command, " ")),
    {
      onEmpty: () => args,
      onNonEmpty: ([command]) => {
        const rest = A.drop(args, A.length(command))
        if (A.isReadonlyArrayEmpty(rest) || A.some(A.take(rest, 1), (word) => A.contains(ownWords, word))) return args
        return [...command, "--", ...rest]
      }
    }
  )
