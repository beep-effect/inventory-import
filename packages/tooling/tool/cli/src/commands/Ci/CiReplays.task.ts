/**
 * Asks turbo, before the merge queue's push to `main` is packed onto runners, which partitions have every result in the
 * shared cache. A question that cannot be answered names none, and the run is then packed as any other.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo, ToolCleanup } from "../../Repo.service.ts"
import type { PartitionId } from "../Check/CiPartition.schema.ts"
import type { ReplayQuestion } from "./CiReplays.rules.ts"
import { fetchesAll } from "./CiReplays.rules.ts"
import { DryRun } from "./CiReplays.schema.ts"

/**
 * How long the plan waits for turbo's answers before it packs the run as any other. Asking about every partition took 12
 * to 25 seconds on five shared cores; turbo itself gives a cache that does not answer a minute.
 *
 * @category constants
 */
export const replayQuestionLimit = Duration.seconds(40)

/** One partition's answer: a success where it only fetches stored results, else why it does not. */
interface ReplayAnswer {
  readonly partition: PartitionId
  readonly fetches: Result.Result<void, string>
}

/** Asks turbo about one partition; fails when turbo does, or when its answer cannot be read. */
const asked = Effect.fn("Ci.replays.ask")(function* ({
  partition,
  run
}: ReplayQuestion): Effect.fn.Return<ReplayAnswer, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run(run.tool, run.args, { env: run.env })
  if (answer.code !== 0)
    return yield* RepoError.make({
      path: partition,
      message: `turbo exited ${answer.code}: ${Str.trim(answer.stderr)}`
    })
  const dry = yield* DryRun.FromJson.decodeEffect(answer.stdout).pipe(
    Effect.mapError((cause) =>
      RepoError.make({ path: partition, message: `turbo's answer could not be read: ${cause.message}` })
    )
  )
  return { partition, fetches: fetchesAll(dry) }
})

/** Says that no partition is taken to fetch only, and why. */
const none = (why: string) =>
  Effect.as(Console.log(`ci plan: the runners are shared as on any other run: ${why}`), A.empty<PartitionId>())

/** Names the partitions that only fetch stored results, and each other one with the reason. */
const said = Effect.fnUntraced(function* (
  answers: ReadonlyArray<ReplayAnswer>
): Effect.fn.Return<ReadonlyArray<PartitionId>> {
  const held = A.map(
    A.filter(answers, ({ fetches }) => Result.isSuccess(fetches)),
    ({ partition }) => partition
  )
  yield* Console.log(
    `ci plan: ${held.length} of ${answers.length} partitions only fetch stored results, and may share runners${A.isReadonlyArrayNonEmpty(held) ? `: ${A.join(held, ", ")}` : ""}`
  )
  yield* Effect.forEach(
    answers,
    ({ partition, fetches }) =>
      Result.isFailure(fetches) ? Console.log(`  has work  ${partition}: ${fetches.failure}`) : Effect.void,
    { concurrency: 1, discard: true }
  )
  return held
})

/**
 * The partitions, of those asked about, whose every result the shared cache holds; prints them, and why each other one
 * is not among them.
 *
 * **Details**
 *
 * Never fails, and never takes much longer than `replayQuestionLimit`. With no shared cache set, a turbo that fails, an
 * answer that cannot be read or the time spent, it names none, whatever the other questions were answered.
 *
 * @category programs
 */
export const partitionsStored = Effect.fn("Ci.replays")(function* (
  questions: ReadonlyArray<ReplayQuestion>
): Effect.fn.Return<ReadonlyArray<PartitionId>, never, Repo> {
  if (!A.isReadonlyArrayNonEmpty(questions)) return []
  const cache = yield* Config.String("TURBO_API").pipe(
    Config.withDefault(""),
    Effect.orElseSucceed(() => "")
  )
  if (Str.isEmpty(cache)) return yield* none("no shared cache is set")
  const answers = yield* Effect.forEach(questions, asked, { concurrency: 4 }).pipe(
    Effect.provideService(ToolCleanup, { forceKillAfter: Duration.seconds(1) }),
    Effect.timeoutOption(replayQuestionLimit),
    Effect.result
  )
  if (Result.isFailure(answers)) return yield* none(`${answers.failure.path}: ${answers.failure.message}`)
  return yield* O.match(answers.success, {
    onNone: () => none(`turbo did not answer within ${Duration.format(replayQuestionLimit)}`),
    onSome: said
  })
})
