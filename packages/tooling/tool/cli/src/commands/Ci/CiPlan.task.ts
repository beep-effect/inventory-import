/**
 * `ci plan`: the partitions a run of CI allocates from the partition table for its event and change, printed for a
 * person and, for a workflow, written as the matrix and the lists each required name waits for; with `--verify`, the
 * check an allocated job runs on the plan it was given.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { CheckFailed, RepoError } from "../../Cli.errors.ts"
import type { Repo } from "../../Repo.service.ts"
import { readChange } from "../Check/CheckProfile.command.ts"
import { ChangeRead } from "../Check/CheckProfile.schema.ts"
import type { PartitionId } from "../Check/CiPartition.schema.ts"
import { CiPlan, MatrixRow } from "../Check/CiPartition.schema.ts"
import { partitions } from "../Check/CiPartitions.data.ts"
import { allocatedFor, gapText, leftOut, matrixRows, planFor, planLines } from "../Check/CiPlan.rules.ts"
import { CiEvent } from "./Census.schema.ts"
import { RunnerLine } from "./Ci.schema.ts"
import { Runner } from "./Runner.service.ts"

const planJson = S.fromJsonString(CiPlan)
const rowsJson = S.fromJsonString(S.Array(MatrixRow))
const idsJson = S.fromJsonString(S.Array(S.String))

/** The run's event, `GITHUB_EVENT_NAME`; a workstation, which names none, plans as a pull request does. */
const eventOfRun = Config.schema(CiEvent, "GITHUB_EVENT_NAME").pipe(Config.withDefault("pull_request"))

/** The plan the plan job published, `PLAN`, when the job was given one. */
const publishedPlan = Config.option(Config.schema(planJson, "PLAN"))

/** A setting that could not be read, as the CLI's own failure. */
const unreadSetting = (cause: Config.ConfigError) =>
  RepoError.make({ path: "GITHUB_EVENT_NAME", message: `The plan's settings could not be read: ${cause.message}` })

/** An output the plan could not encode, as the CLI's own failure. */
const unwritten = (cause: S.SchemaError) =>
  RepoError.make({ path: "GITHUB_OUTPUT", message: `The plan could not be written: ${cause.message}` })

/** The change a pull request's plan reads, once; a merge group and a push, which run everything, read none. */
const changeOf = Effect.fn("Ci.plan.change")(function* (input: {
  readonly event: CiEvent
  readonly base: string
}): Effect.fn.Return<ChangeRead, never, Repo> {
  if (input.event !== "pull_request")
    return ChangeRead.cases.Unread.make({ why: `a ${input.event} event runs every partition` })
  return yield* readChange(input.base)
})

/** Writes the matrix, each required name's list and the plan itself to the step's outputs. */
const writeOutputs = Effect.fn("Ci.plan.outputs")(function* (plan: CiPlan): Effect.fn.Return<void, RepoError, Runner> {
  const runner = yield* Runner
  const matrix = yield* S.encodeEffect(rowsJson)(matrixRows({ plan, table: partitions })).pipe(
    Effect.mapError(unwritten)
  )
  const check = yield* S.encodeEffect(idsJson)(allocatedFor({ plan, table: partitions, required: "Check" })).pipe(
    Effect.mapError(unwritten)
  )
  const proofs = yield* S.encodeEffect(idsJson)(allocatedFor({ plan, table: partitions, required: "Proofs" })).pipe(
    Effect.mapError(unwritten)
  )
  const whole = yield* S.encodeEffect(planJson)(plan).pipe(Effect.mapError(unwritten))
  yield* runner.output([
    RunnerLine.cases.Plain.make({ name: "matrix", value: `{"include":${matrix}}` }),
    RunnerLine.cases.Plain.make({ name: "check", value: check }),
    RunnerLine.cases.Plain.make({ name: "proofs", value: proofs }),
    RunnerLine.cases.Plain.make({ name: "plan", value: whole })
  ])
})

/** The check of one partition's job: fails with each gap's sentence when the plan it was given leaves work out. */
const verifyPlan = Effect.fn("Ci.plan.verify")(function* (input: {
  readonly derived: CiPlan
  readonly partition: PartitionId
  readonly change: ChangeRead
}): Effect.fn.Return<void, RepoError | CheckFailed> {
  const published = yield* publishedPlan.pipe(Effect.mapError(unreadSetting))
  const plan = O.getOrElse(published, () => input.derived)
  const gaps = leftOut({ plan, partition: input.partition, change: input.change, table: partitions })
  if (A.isReadonlyArrayNonEmpty(gaps)) {
    yield* Effect.forEach(gaps, (gap) => Console.error(`ci plan --verify ${input.partition}: ${gapText(gap)}`), {
      concurrency: 1,
      discard: true
    })
    return yield* CheckFailed.make({})
  }
  yield* Console.log(
    `ci plan --verify ${input.partition}: the plan holds this partition and leaves out no partition with work`
  )
})

/**
 * `ci plan <base>`: the plan of this run's event (`GITHUB_EVENT_NAME`, a pull request where none is named) and its
 * change since `base`, printed; with `github`, the matrix, the partitions each required name waits for and the plan
 * written to the step's outputs; with `verify`, the plan given in `PLAN` (or the plan derived here, where none is)
 * checked for the named partition, failing with a sentence for each gap.
 *
 * @category programs
 */
export const ciPlanStep = Effect.fn("Ci.plan")(function* (options: {
  readonly base: string
  readonly github: boolean
  readonly verify: O.Option<PartitionId>
}): Effect.fn.Return<void, RepoError | CheckFailed, Repo | Runner> {
  const event = yield* eventOfRun.pipe(Effect.mapError(unreadSetting))
  const change = yield* changeOf({ event, base: options.base })
  const plan = planFor({ event, change, table: partitions })
  yield* Effect.forEach(planLines({ plan, table: partitions }), (line) => Console.log(line), {
    concurrency: 1,
    discard: true
  })
  if (options.github) yield* writeOutputs(plan)
  if (O.isSome(options.verify)) yield* verifyPlan({ derived: plan, partition: options.verify.value, change })
})
