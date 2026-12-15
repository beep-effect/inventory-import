/**
 * Count merge outcomes against the recorded model and effort of one evidenced Claude Code session.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepositoryName, TextSetting } from "@beep/agent-record-model/Common"
import { EvidenceKind, LinkTarget } from "@beep/agent-record-model/Link"
import type { CheckRun } from "@beep/agent-record-model/Outcome"
import { CommitId, Conclusion, Rework } from "@beep/agent-record-model/Outcome"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { ViewStopped } from "./AgentRecordTool.errors.ts"
import { TransferStopped } from "./AgentRecordTool.errors.ts"
import { coverageLine, mergeLinkEvidence } from "./MergeLinks.task.ts"
import { mainChecks, runOutcomeReader } from "./Outcomes.task.ts"
import { $I } from "./internal/identity.ts"

class ReworkReading extends S.Opaque<ReworkReading, { readonly brand: unique symbol }>()(
  S.Struct({
    repository: RepositoryName.pipe(S.annotateKey({ description: "The enrolled repository analyzed" })),
    merge: CommitId.pipe(S.annotateKey({ description: "The first-parent commit analyzed" })),
    through: CommitId.pipe(S.annotateKey({ description: "The main tip used to bound the observation" })),
    mark: S.Literals(["Reworked", "NoReworkObserved", "Unknown"]).pipe(
      S.annotateKey({ description: "The result of the thirty-day observation" })
    ),
    rewrites: S.Array(Rework).pipe(S.annotateKey({ description: "Rewrites attributed to the examined merge" }))
  }).pipe($I.annotate("ReworkReading", { description: "The summary fields of the rework command's JSON result" }))
) {
  static readonly FromJson = S.fromJsonString(ReworkReading).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}

/**
 * The sweep's main-check verdict, shared by rates and individual proposal follow-up.
 *
 * @category getters
 */
export const redMain = (checks: ReadonlyArray<CheckRun.Encoded>): O.Option<boolean> => {
  if (A.some(checks, (check) => Conclusion.is.Failure(check.conclusion))) return O.some(true)
  const successful = A.some(checks, (check) => Conclusion.is.Success(check.conclusion))
  const finished = A.every(
    checks,
    (check) => Conclusion.is.Success(check.conclusion) || Conclusion.is.Skipped(check.conclusion)
  )
  return successful && finished ? O.some(false) : O.none()
}

const consistentRewrites = (result: ReworkReading): boolean =>
  (result.mark === "Reworked") === A.isReadonlyArrayNonEmpty(result.rewrites) &&
  A.every(result.rewrites, (row) => row.repository === result.repository && row.merge === result.merge)

/**
 * Read the counted merge at the exact main tip shared by replay, rates and settlement.
 * A known negative has an empty list. A missing or inconsistent observation has no list.
 *
 * @category programs
 */
export const pinnedRewrites = Effect.fn("agents.pinnedRewrites")(function* (input: {
  readonly cwd: string
  readonly repository: string
  readonly file: string
  readonly merge: string
  readonly tip: CommitId
}): Effect.fn.Return<
  O.Option<ReadonlyArray<Rework>>,
  TransferStopped | S.SchemaError,
  ChildProcessSpawner.ChildProcessSpawner
> {
  const raw = yield* runOutcomeReader({
    program: "beep-cli",
    cwd: input.cwd,
    args: ["docs", "rework", input.repository, "--enrollment", input.file, "--merge", input.merge]
  }).pipe(Effect.option)
  if (O.isNone(raw)) return O.none()
  const result = yield* ReworkReading.FromJson.decodeEffect(raw.value)
  if (result.repository !== input.repository || result.merge !== input.merge || result.through !== input.tip)
    return yield* TransferStopped.make({
      reason: "Rework evidence does not match the pinned main history. Retry the report."
    })
  return result.mark === "Unknown" || !consistentRewrites(result) ? O.none() : O.some(result.rewrites)
})

const rate = (marks: ReadonlyArray<O.Option<boolean>>): string => {
  const judged = A.getSomes(marks)
  const hits = A.filter(judged, (hit) => hit).length
  const percent = A.isReadonlyArrayNonEmpty(judged) ? `${((100 * hits) / judged.length).toFixed(1)}%` : "unknown"
  return `${percent} (${hits} of ${judged.length} judged, ${marks.length - judged.length} unknown)`
}

const settingLabel = (setting: TextSetting) =>
  TextSetting.guards.Known(setting)
    ? S.encodeEffect(S.fromJsonString(S.String))(setting.value)
    : Effect.succeed("unknown")

/**
 * Print coverage, then independent rework and red-main rates. Attribution requires a single recorded session with
 * branch evidence. Unrecorded settings remain unknown.
 *
 * @category programs
 */
export const outcomeRates = Effect.fn("agents.rates")(function* (
  input: Parameters<typeof mergeLinkEvidence>[0]
): Effect.fn.Return<
  void,
  TransferStopped | ViewStopped | PlatformError.PlatformError | S.SchemaError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const path = yield* Path.Path
  const { enrolled, tip, sessions, report } = yield* mergeLinkEvidence(input)
  yield* Console.log(coverageLine(report))
  const claude = A.groupBy(
    A.filter(sessions, (session) => session.session.harness === "ClaudeCode"),
    (session) => session.session.sessionId
  )
  const supported = A.flatMap(report.links, (link) =>
    link.session.harness === "ClaudeCode" &&
    LinkTarget.guards.Merge(link.target) &&
    A.some(link.evidence, (item) => EvidenceKind.is.GitFact(item.kind))
      ? [{ merge: link.target.merge, sessionId: link.session.sessionId }]
      : []
  )
  const attributed = A.flatMap(R.values(A.groupBy(supported, (link) => link.merge)), (links) => {
    if (links.length !== 1) return []
    const { merge, sessionId } = A.headNonEmpty(links)
    return O.match(R.get(claude, sessionId), {
      onNone: () => [],
      onSome: (witnesses) => (witnesses.length === 1 ? [{ merge, settings: A.headNonEmpty(witnesses).settings }] : [])
    })
  })
  yield* Console.log(
    `Attribution: ${attributed.length} commits have one Claude Code session with Git evidence; ${report.total - attributed.length} have no unique attribution.`
  )
  const readChecks = mainChecks(enrolled)
  const readings = yield* Effect.forEach(
    attributed,
    Effect.fnUntraced(function* ({
      merge,
      settings
    }): Effect.fn.Return<
      { readonly cohort: string; readonly rework: O.Option<boolean>; readonly red: O.Option<boolean> },
      TransferStopped | S.SchemaError,
      ChildProcessSpawner.ChildProcessSpawner
    > {
      const rewrites = yield* pinnedRewrites({
        cwd: path.resolve("."),
        repository: input.repository,
        file: input.file,
        merge,
        tip
      })
      const checks = yield* readChecks(merge)
      const model = yield* settingLabel(settings.modelAnswered)
      const effort = yield* settingLabel(settings.effort)
      return {
        cohort: `Model ${model} · effort ${effort}`,
        rework: O.map(rewrites, A.isReadonlyArrayNonEmpty),
        red: redMain(checks)
      }
    }),
    { concurrency: 1 }
  )
  const cohorts = A.groupBy(readings, (item) => item.cohort)
  const entries = R.toEntries(cohorts)
  for (const [cohort, rows] of A.sort(
    entries,
    Order.mapInput(Order.String, (entry: (typeof entries)[number]) => entry[0])
  )) {
    yield* Console.log(
      `${cohort}: rework ${rate(A.map(rows, (row) => row.rework))} · red main ${rate(A.map(rows, (row) => row.red))}`
    )
  }
  if (A.isReadonlyArrayEmpty(readings)) yield* Console.log("No attributed merges. Both rates are unknown (0 judged).")
})
