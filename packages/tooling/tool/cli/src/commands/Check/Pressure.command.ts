/**
 * `check pressure`: the refusals of a window, from the edit record and from `ci.yml`'s runs.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Command from "effect/cli/Command"

import { RepoError } from "../../Cli.errors.ts"
import { examples } from "../../Door.data.ts"
import { censusFlags } from "../Ci/Census.command.ts"
import type { CensusOptions } from "../Ci/Census.task.ts"
import { CensusCache } from "../Ci/CensusCache.service.ts"
import { summaryLine } from "../Ci/CensusQuota.rules.ts"
import { CiGitHub, CiGitHubLive } from "../Ci/CiGitHub.service.ts"
import { EditRecords } from "../Hook/EditRecords.service.ts"
import { ToldRecord } from "../Orchestrator/ToldRecord.service.ts"
import { PressureTake } from "./Pressure.schema.ts"
import { Pressure } from "./Pressure.service.ts"
import { pressureLines } from "./Pressure.task.ts"

/**
 * Prints the window's refusals, then the census's line on its calls. With `--json`, the take is one JSON document
 * and the calls line goes to standard error. A window that left runs unread withholds the median in the text; the
 * JSON still holds the numbers of what was read, with `complete` false.
 *
 * @category programs
 */
export const pressure = Effect.fn("Check.pressure")(function* (
  options: CensusOptions
): Effect.fn.Return<void, RepoError, Pressure | CiGitHub | CensusCache> {
  const service = yield* Pressure
  const read = yield* service.ofWindow(options)
  const summary = summaryLine({ made: read.made, fromCache: read.fromCache, quota: read.quota })
  const say = options.json ? Console.error : Console.log
  const text = options.json
    ? yield* PressureTake.FromJson.encodeEffect(read.take).pipe(
        Effect.mapError((cause) => RepoError.make({ path: "check pressure", message: cause.message }))
      )
    : A.join(pressureLines(read.take), "\n")
  yield* Console.log(text)
  yield* say(summary)
})

/**
 * `check pressure [--since <instant>] [--until <instant>] [--repo <owner/name>] [--budget <calls>] [--json]`.
 *
 * @category programs
 */
export const checkPressureCommand = Command.make("pressure", censusFlags, (options) => pressure(options)).pipe(
  Command.provide(
    Pressure.layer.pipe(Layer.provideMerge(Layer.mergeAll(CiGitHubLive, EditRecords.layer, ToldRecord.layer)))
  ),
  Command.withShortDescription(
    "The refusals of a window, from the edit record and from ci.yml's runs: each check, its stage, its harness and the time from the write to the read"
  ),
  Command.withDescription(
    'Reads the edit record (`beep/edit-hook.ndjson` and its archive in the git common dir), the tell\'s record and the completed runs of `ci.yml` in a window (the last seven days by default), through the same `gh` reads as `ci census`, with the same flags. Prints one line a refusal: the check, the stage (edit, commit, push or ci), the harness (or ci, or unknown when an edit line names none), and the time from the write to the read. An edit that refused is one line per law that refused, written when the call began and read when the call ended. A failed or timed-out CI job is one line, named by the job, and its write is unknown, so it counts as over the limit: the commit\'s time is later than the write. Its read is when the tell sent its refusal lines to the owning session (`beep/told.ndjson`, a line marked Sent whose job name and end match); a job the tell did not send keeps its read unknown too. The line says "write unknown" or "write or read unknown". A refusal repeated on the next push counts again. A job counts once, whatever failed in it. A refusal is late when its check is on the committed late list, is a type error refused at the edit, is a partition\'s name, or is a workflow job whose name is written in ci.yml and that holds a refusing step. A job whose name joins several checks with " + " is late when any of them is. For the late refusals it prints the share caught before a push, the share seen only in CI, and the median and the 90th percentile by nearest rank, with every refusal missing its write or its read counted as over the limit (40 seconds for the median, 3 minutes for the 90th percentile). It prints them twice: over every late check, and over the late checks that can answer before a push, which are those the edit hook runs, the law partitions the pre-push hook runs, and each failed package check or planning job whose annotations on GitHub name a failed type check, whatever else failed beside it. A package check whose annotations name only lint, tests or builds is left out of the second: neither the edit hook nor the pre-push hook runs those. One whose reason cannot be read, or whose annotations name no task, counts in the second and is shown as "reason unknown". Reading a reason costs one call a job, and one more for a run cached without job ids, inside the same budget. It prints each reason with its count and its jobs, and the rank the 90th percentile falls on beside the number of known times. A CI refusal is not linked to an edit, so one mistake refused at both counts twice. A window that left runs unread (`--budget`) withholds the medians in the text; `--json` still encodes the numbers of what was read, with `complete` false. For each refused edit, diagnostics selects the first law whose finding identifies a mistake and a correction. Timing runs from post-edit payload arrival through reply delivery, including the other files in a batch. Reports samples, generic refusals, unknowns, median and p90 by check and harness. Legacy counts and unlinked CI failures stay unknown. JSON identifies the CI repository, resolved span, census start and sample status. A window of any length is Measured once it has ended, its census is complete, and it holds at least 20 calls of one hook version, at least 20 late refusals with both ends and a useful late reply. Check the median, p90, coverage and cost separately. Also prints the edit calls in the window, the 95th percentile of their time and the highest peak memory the record holds. For each hook digest across harnesses it shows p95 time, p95 peak, median starting RSS, p95 time of each part of the call with its sample count (fix, format, laws, types and advice), how many files had a TypeScript program built for their schema advice, and p95 peak by original file size. It does not exit non-zero when a call is long or large. Ends with the line `ci census` ends with, on standard error with `--json`.'
  ),
  examples([
    { does: "The refusals of the last seven days" },
    {
      words: "--since 2026-12-10T00:00:00Z --until 2026-12-17T00:00:00Z",
      does: "The refusals of the week from 10 December"
    },
    { words: "--json", does: "The last seven days' refusals as JSON" },
    {
      words: "--budget 500",
      does: "At most 500 calls: the oldest runs not in the cache, and no median until the rest are read"
    }
  ])
)
