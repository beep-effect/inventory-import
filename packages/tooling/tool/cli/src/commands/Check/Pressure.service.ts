/**
 * `check pressure`'s contract: one window's refusals, read from the edit record and from `ci.yml`'s runs.
 *
 * **Details**
 *
 * The edit lines are the ones whose call began inside the window. The runs are every completed run of `ci.yml` in
 * that window, through the census's own GitHub client. The tell's record gives a told job its read. The annotations of
 * a failed job whose name does not say what failed give its reason, inside the calls the census has left. A budget that
 * leaves runs unread marks the take incomplete, and the text withholds the median.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import type { CensusOptions } from "../Ci/Census.task.ts"
import { censusWindow, ghAgain, runsWithJobs } from "../Ci/Census.task.ts"
import type { CensusCache } from "../Ci/CensusCache.service.ts"
import type { CoreQuota } from "../Ci/CensusQuota.schema.ts"
import { CiGitHub } from "../Ci/CiGitHub.service.ts"
import { EditRecords } from "../Hook/EditRecords.service.ts"
import { ToldRecord } from "../Orchestrator/ToldRecord.service.ts"
import { partitions } from "./CiPartitions.data.ts"
import { unsettledNamesOf } from "./JobReasons.rules.ts"
import { jobReasonsIn } from "./JobReasons.task.ts"
import { lateChecks, lateSteps } from "./LateChecks.data.ts"
import type { PressureTake } from "./Pressure.schema.ts"
import { answerableNamesOf, hasFailed, holdsAnyOf, lateNamesOf, pressureTakeOf, reportOf } from "./Pressure.task.ts"

/**
 * One window as `check pressure` reads it: the take, and the calls the census made.
 *
 * @category models
 */
export interface PressureWindow {
  readonly take: PressureTake
  readonly made: number
  readonly fromCache: number
  readonly quota: CoreQuota
}

/**
 * What `check pressure` asks for.
 *
 * @category services
 */
export interface PressureShape {
  /** The window's refusals. Fails in words when the window is backwards or the census's calls would pass its limit. */
  readonly ofWindow: (options: CensusOptions) => Effect.Effect<PressureWindow, RepoError, CiGitHub | CensusCache>
}

const workflowFile = ".github/workflows/fleet-ci.yml"

const inSpan = (input: {
  readonly at: DateTime.Utc
  readonly since: DateTime.Utc
  readonly until: DateTime.Utc
}): boolean => !DateTime.isLessThan(input.at, input.since) && !DateTime.isGreaterThan(input.at, input.until)

const withheld = (input: { readonly reads: number; readonly left: number }): string =>
  `Read and kept the jobs of ${input.reads} runs not in the cache; ${input.left} are left. The median is withheld: part of the runs would read as the week.`

const makePressure = Effect.fn("Pressure.make")(function* (): Effect.fn.Return<
  PressureShape,
  never,
  EditRecords | ToldRecord | CiGitHub | CensusCache | Repo
> {
  const records = yield* EditRecords
  const toldRecord = yield* ToldRecord
  const repo = yield* Repo
  const ofWindow = Effect.fn("Pressure.ofWindow")(function* (
    options: CensusOptions
  ): Effect.fn.Return<PressureWindow, RepoError, CiGitHub | CensusCache> {
    const query = yield* censusWindow({ command: "check pressure", options })
    const asOf = yield* DateTime.now
    const read = yield* runsWithJobs({ query, choose: (listed) => listed, budget: options.budget })
    const lines = yield* records.read
    const kept = A.filter(lines, (record) =>
      inSpan({
        at: O.match(record.diagnostic, { onNone: () => record.at, onSome: (observed) => observed.written }),
        since: query.span.since,
        until: query.span.until
      })
    )
    const told = yield* toldRecord.read
    const workflow = yield* repo.text(repo.join(repo.root, workflowFile))
    const late = lateNamesOf({
      workflow,
      listed: A.appendAll(
        A.map(lateSteps, (one) => one.check),
        A.map(lateChecks, (one) => one.check)
      ),
      partitions: A.map(partitions, (partition) => partition.name)
    })
    const answerable = holdsAnyOf(answerableNamesOf(partitions))
    const mayHoldTypes = holdsAnyOf(unsettledNamesOf(partitions))
    const unsettled = (check: string) => mayHoldTypes(check) && !answerable(check)
    const { jobs, reasons, made } = yield* jobReasonsIn({
      repository: query.repository,
      reads: read.reads,
      asked: (job) => hasFailed(job) && holdsAnyOf(late)(job.name) && unsettled(job.name),
      allowed: Math.max(0, read.plan.allowed - read.made)
    })
    const github = yield* CiGitHub
    const quota = made === 0 ? read.quota : yield* github.coreQuota.pipe(ghAgain)
    const report = reportOf({ records: kept, jobs, told, late: holdsAnyOf(late), answerable, unsettled, reasons })
    const complete = read.plan.left === 0
    return {
      take: pressureTakeOf({
        repository: query.repository,
        span: query.span,
        asOf,
        report,
        note: complete ? O.none() : O.some(withheld({ reads: read.plan.reads, left: read.plan.left }))
      }),
      made: read.made + made,
      fromCache: read.fromCache,
      quota
    }
  })
  return { ofWindow }
})

/**
 * The refusals of a window, from the edit record and from `ci.yml`'s runs.
 *
 * @category services
 */
export class Pressure extends Context.Service<Pressure, PressureShape>()($I.id("Pressure")) {
  /**
   * Over the edit record, the tell's record and the census's GitHub client.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<Pressure, never, EditRecords | ToldRecord | CiGitHub | CensusCache | Repo> =
    makePressure().pipe(Effect.map(Pressure.of), Layer.effect(Pressure))
}
