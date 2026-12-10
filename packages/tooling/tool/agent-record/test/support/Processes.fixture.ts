/**
 * A process spawner that answers each command from a script the test writes, standing in for the git, gh and beep-cli
 * reads the agent record makes, without starting a process or reaching GitHub.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

const { Exited } = Data.taggedEnum<ChildProcessSpawner.ExitStatus>()

/** A finished process that printed `stdout` and exited with `code`. */
const finished = (answer: { readonly stdout: string; readonly code: number }) =>
  ChildProcessSpawner.makeHandle({
    pid: ChildProcessSpawner.ProcessId(1),
    exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(answer.code)),
    exitStatus: Effect.succeed(Exited({ code: ChildProcessSpawner.ExitCode(answer.code) })),
    isRunning: Effect.succeed(false),
    kill: () => Effect.void,
    stdin: Sink.drain,
    stdout: Stream.make(answer.stdout).pipe(Stream.encodeText),
    stderr: Stream.empty,
    all: Stream.empty,
    getInputFd: () => Sink.drain,
    getOutputFd: () => Stream.empty,
    unref: Effect.succeed(Effect.void)
  })

/**
 * A spawner that answers each command with what the effect `answer` gives for its program and words, so an answer can
 * also do what the real program would leave behind (a file it writes). A command the script does not know exits 1
 * with no output, as a missing or failing tool would.
 */
export const effectfulSpawner = (
  answer: (command: {
    readonly program: string
    readonly args: ReadonlyArray<string>
  }) => Effect.Effect<O.Option<{ readonly stdout: string; readonly code: number }>>
) =>
  ChildProcessSpawner.make((command) =>
    Effect.map(
      ChildProcess.isStandardCommand(command)
        ? answer({
            program: command.command,
            args: A.map(command.args, (word) => (P.isString(word) ? word : Redacted.value(word)))
          })
        : Effect.succeed(O.none<{ readonly stdout: string; readonly code: number }>()),
      (found) => finished(O.getOrElse(found, () => ({ stdout: "", code: 1 })))
    )
  )

/**
 * A spawner that answers each command with what `answer` returns for its program and words. A command the script
 * does not know exits 1 with no output, as a missing or failing tool would.
 */
export const scriptedSpawner = (
  answer: (command: {
    readonly program: string
    readonly args: ReadonlyArray<string>
  }) => O.Option<{ readonly stdout: string; readonly code: number }>
) => effectfulSpawner((command) => Effect.succeed(answer(command)))

/** A command's successful answer: it printed `stdout` and exited 0. */
export const printed = (stdout: string) => O.some({ stdout, code: 0 })
