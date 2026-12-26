/**
 * One run of the T3 CLI that `T3CODE_CLI_PATH` names, from the repository's root, with its text on standard input:
 * what the send to a thread and the start of a thread both go through.
 *
 * **Details**
 *
 * Must not break: a CLI that is not set, cannot be started or exits other than 0 is a failure naming what it said,
 * built by the caller's own error; its answer is never taken as done. The text goes on standard input, never as an
 * argument, so a long message fits and no shell reads it.
 *
 *
 * When the CLI on disk refuses because a running server owns the database (the desktop app updated its AppImage while
 * the app it started still runs), the same call runs once more through the running server's own CLI, found in the
 * process list; when none is found, the refusal stands and says so.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Repo } from "../../Repo.service.ts"
import { LookupFailed } from "../Pr/Sources.schema.ts"
import { mountedCli, runningServerMount, serverOwnsDatabase, threadIsMissing } from "./T3Cli.rules.ts"

/**
 * Runs `t3 <args>` with `stdin` on its standard input and gives what it printed on standard output; a CLI that is not
 * set or cannot be started, or exits other than 0 for any reason but the running server owning the database (the call
 * then goes through that server's own CLI), fails with `failed` of its words, on one line. Where the caller gives
 * `missing`, a CLI whose words confirm that the thread is missing fails with that instead.
 *
 * **Details**
 *
 * The words of a refusal name the CLI's first two arguments, such as `t3 thread send exited 1: ...`, and take its
 * standard error, or its standard output when that is empty.
 *
 * @category programs
 */
export const runT3 = Effect.fn("T3Cli.run")(function* <E>(call: {
  readonly args: ReadonlyArray<string>
  readonly stdin: string
  readonly failed: (said: string) => E
  readonly missing?: (said: string) => E
}): Effect.fn.Return<string, E, Repo> {
  const repo = yield* Repo
  const cli = yield* Config.schema(S.NonEmptyString, "T3CODE_CLI_PATH").pipe(
    Effect.mapError(() => call.failed("T3CODE_CLI_PATH is not set, so the T3 CLI could not be found"))
  )
  const answer = yield* repo
    .run(cli, call.args, { stdin: call.stdin })
    .pipe(Effect.mapError((failure) => call.failed(LookupFailed.reasonLine(failure.message))))
  if (answer.code === 0) return answer.stdout
  const said = saidOf(answer)
  if (!serverOwnsDatabase(said)) return yield* Effect.fail(refusedBy({ call, code: answer.code, said }))
  return yield* throughServer({ call, first: { code: answer.code, said } })
})

/** The caller's failure for a CLI that ran and refused: its own for a thread confirmed missing, else that of any failure. */
const refusedBy = <E>(run: {
  readonly call: {
    readonly args: ReadonlyArray<string>
    readonly failed: (said: string) => E
    readonly missing?: (said: string) => E
  }
  readonly code: number
  readonly said: string
}): E => {
  const { call, code, said } = run
  const fail = threadIsMissing(said) ? (call.missing ?? call.failed) : call.failed
  return fail(refusal({ args: call.args, code, said }))
}

/** What a run that exited other than 0 said: its standard error, or its standard output when that is empty. */
const saidOf = (answer: { readonly stdout: string; readonly stderr: string }): string =>
  Str.isEmpty(Str.trim(answer.stderr)) ? answer.stdout : answer.stderr

/** The words of a refusal, naming the CLI's first two arguments. */
const refusal = (run: { readonly args: ReadonlyArray<string>; readonly code: number; readonly said: string }): string =>
  `t3 ${pipe(run.args, A.take(2), A.join(" "))} exited ${run.code}: ${LookupFailed.reasonLine(run.said)}`

/** The same call once more, through the CLI of the running server's own build, found in the process list. */
const throughServer = Effect.fn("T3Cli.throughServer")(function* <E>(retry: {
  readonly call: {
    readonly args: ReadonlyArray<string>
    readonly stdin: string
    readonly failed: (said: string) => E
    readonly missing?: (said: string) => E
  }
  readonly first: { readonly code: number; readonly said: string }
}): Effect.fn.Return<string, E, Repo> {
  const { call } = retry
  const repo = yield* Repo
  const listed = yield* repo
    .run("ps", ["-eo", "args="])
    .pipe(Effect.mapError((failure) => call.failed(LookupFailed.reasonLine(failure.message))))
  const mount = runningServerMount(listed.stdout)
  if (O.isNone(mount)) {
    return yield* Effect.fail(
      call.failed(
        `${refusal({ args: call.args, code: retry.first.code, said: retry.first.said })}; no running T3 server's own CLI was found to send through instead`
      )
    )
  }
  const [program, entry] = mountedCli(mount.value)
  const answer = yield* repo
    .run(program, A.prepend(call.args, entry), { stdin: call.stdin, env: R.singleton("ELECTRON_RUN_AS_NODE", "1") })
    .pipe(Effect.mapError((failure) => call.failed(LookupFailed.reasonLine(failure.message))))
  if (answer.code === 0) return answer.stdout
  return yield* Effect.fail(refusedBy({ call, code: answer.code, said: saidOf(answer) }))
})
