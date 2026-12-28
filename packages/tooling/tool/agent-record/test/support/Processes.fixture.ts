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
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

const { Exited } = Data.taggedEnum<ChildProcessSpawner.ExitStatus>()

/** A finished process that printed `stdout` and exited with `code`. */
export const finished = (answer: { readonly stdout: string; readonly code: number }) =>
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

/** A command's successful answer: it printed `stdout` and exited 0. */
export const printed = (stdout: string) => O.some({ stdout, code: 0 })

/**
 * Answer a command from a script: its program and words, joined by spaces, are looked up whole in `exact`, else the
 * first of `prefixes` that starts them gives what it prints. A command the script does not name has no answer.
 */
export const answerOf =
  (script: {
    readonly exact: R.ReadonlyRecord<string, string>
    readonly prefixes: ReadonlyArray<readonly [string, string]>
  }) =>
  (command: { readonly program: string; readonly args: ReadonlyArray<string> }) => {
    const line = A.join([command.program, ...command.args], " ")
    return R.get(script.exact, line).pipe(
      O.orElse(() =>
        A.findFirst(script.prefixes, ([prefix]) => Str.startsWith(prefix)(line)).pipe(O.map(([, stdout]) => stdout))
      ),
      O.flatMap(printed)
    )
  }

/**
 * A failed run as the person reads it: its error's tag and reason, without the marks the runtime adds to an error it
 * reports. An error with no reason is kept as it is.
 */
export const saidFailure = <A, E>(result: Result.Result<A, E>) =>
  Result.mapError(result, (error) =>
    P.hasProperty(error, "_tag") && P.hasProperty(error, "reason") ? { tag: error._tag, reason: error.reason } : error
  )

/** What the command would read on its standard input, when the caller gives it as a stream. */
const inputOf = (stdin: ChildProcess.CommandOptions["stdin"]) =>
  Stream.isStream(stdin) ? stdin.pipe(Stream.decodeText(), Stream.mkString, Effect.orDie) : Effect.succeed("")

/**
 * A spawner that answers each command with what the effect `answer` gives for its program, its words and its standard
 * input, so an answer can also do what the real program would leave behind (a file it writes). A command the script
 * does not know exits 1 with no output, as a missing or failing tool would.
 */
export const effectfulSpawner = (
  answer: (command: {
    readonly program: string
    readonly args: ReadonlyArray<string>
    readonly stdin: string
  }) => Effect.Effect<O.Option<{ readonly stdout: string; readonly code: number }>>
) =>
  ChildProcessSpawner.make((command) =>
    Effect.map(
      ChildProcess.isStandardCommand(command)
        ? Effect.flatMap(inputOf(command.options.stdin), (stdin) =>
            answer({
              program: command.command,
              args: A.map(command.args, (word) => (P.isString(word) ? word : Redacted.value(word))),
              stdin
            })
          )
        : Effect.succeed(O.none<{ readonly stdout: string; readonly code: number }>()),
      (found) =>
        found.pipe(
          O.getOrElse(() => ({ stdout: "", code: 1 })),
          finished
        )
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
