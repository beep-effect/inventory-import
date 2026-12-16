/**
 * The plain argv of a scripted child process, for suites that assert on what a command would run.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Redacted from "effect/Redacted"
import type * as CommandLine from "effect/process/CommandLine"

/**
 * The plain argv a real spawner hands the child. `ChildProcess` arguments are `CommandLine.Word`s, so the suites
 * script on the unwrapped text.
 *
 * @category getters
 */
export const commandArgs = (command: { readonly args: ReadonlyArray<CommandLine.Word> }): ReadonlyArray<string> =>
  A.map(command.args, (word) => (Redacted.isRedacted(word) ? Redacted.value(word) : word))
