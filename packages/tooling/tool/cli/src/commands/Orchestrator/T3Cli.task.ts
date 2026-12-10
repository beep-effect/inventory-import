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
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Repo } from "../../Repo.service.ts"
import { LookupFailed } from "../Pr/Sources.schema.ts"

/**
 * Runs `t3 <args>` with `stdin` on its standard input and gives what it printed on standard output; a CLI that is not
 * set, cannot be started or exits other than 0 fails with `failed` of its words, on one line.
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
}): Effect.fn.Return<string, E, Repo> {
  const repo = yield* Repo
  const cli = yield* Config.schema(S.NonEmptyString, "T3CODE_CLI_PATH").pipe(
    Effect.mapError(() => call.failed("T3CODE_CLI_PATH is not set, so the T3 CLI could not be found"))
  )
  const answer = yield* repo
    .run(cli, call.args, { stdin: call.stdin })
    .pipe(Effect.mapError((failure) => call.failed(LookupFailed.reasonLine(failure.message))))
  if (answer.code === 0) return answer.stdout
  const said = Str.isEmpty(Str.trim(answer.stderr)) ? answer.stdout : answer.stderr
  const verb = pipe(call.args, A.take(2), A.join(" "))
  return yield* Effect.fail(call.failed(`t3 ${verb} exited ${answer.code}: ${LookupFailed.reasonLine(said)}`))
})
