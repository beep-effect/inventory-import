/**
 * `hook bash`: the PreToolUse guard on Bash as a command (DECISIONS, 2026-11-29, "the push guard"). It reads Claude
 * Code's payload on standard input and prints the refusal for its command, if it has one: a pull request body written
 * past the provenance footer, or a push CLAUDE.md keeps for Benjamin. `.claude/hooks/bash-guard.sh` runs it and turns
 * a printed refusal into exit 2; anyone can pipe a payload to it to see what the guard says of a command.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Command from "effect/cli/Command"

import { prHookMain } from "../Pr/PrHook.task.ts"

/** `hook bash`. */
export const hookBashCommand = Command.make("bash", {}, () => prHookMain).pipe(
  Command.withDescription(
    "Read a PreToolUse payload for Bash on standard input and print the refusal for its command, if any: a pull request body without the footer, or a push kept for Benjamin. Prints nothing otherwise"
  )
)

/** The `hook` group. */
export const hookCommand = Command.make("hook").pipe(
  Command.withDescription("The checks Claude Code's hooks run before a tool, as commands"),
  Command.withSubcommands(A.make(hookBashCommand))
)
