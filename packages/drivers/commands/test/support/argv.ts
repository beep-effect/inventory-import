/**
 * The argv a standard command would spawn, for the tests that compare built commands.
 *
 * @packageDocumentation
 */

import { assert } from "@effect/vitest"
import * as ChildProcess from "effect/process/ChildProcess"
import type * as CommandLine from "effect/process/CommandLine"

/**
 * The executable and its arguments, failing the test when the command is a pipeline.
 *
 * @category getters
 */
export const argv = (command: ChildProcess.Command): ReadonlyArray<CommandLine.Word> =>
  ChildProcess.isStandardCommand(command)
    ? [command.command, ...command.args]
    : assert.fail("expected a standard command")
