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
    'Reads the edit record (`beep/edit-hook.ndjson` and its archive in the git common dir), the tell\'s record and the completed runs of `ci.yml` in a window (the last seven days by default), through the same `gh` reads as `ci census`, with the same flags. Prints one line a refusal: the check, the stage (edit, commit, push or ci), the harness (or ci, or unknown when an edit line names none), and the time from the write to the read. An edit that refused is one line per law that refused, written when the call began and read when the call ended. A failed or timed-out CI job is one line, named by the job, and its write is unknown, so it is left out of the median: the commit\'s time is later than the write. Its read is when the tell sent its refusal lines to the owning session (`beep/told.ndjson`, a line marked Sent whose job name and end match); a job the tell did not send keeps its read unknown too. The line says "write unknown" or "write or read unknown". A refusal repeated on the next push counts again. A job counts whole, because the jobs list does not say which step failed. A refusal is late when its check is on the committed late list, is a partition\'s name, or is a workflow job whose name is written in ci.yml and that holds a refusing step. The median and the 90th percentile are nearest rank over the late refusals that have both ends. A window that left runs unread (`--budget`) withholds that median in the text; `--json` still encodes the numbers of what was read, with `complete` false. For each refused edit, diagnostics selects the first law whose finding identifies a mistake and a correction. Timing runs from post-edit payload arrival through reply delivery, including the other files in a batch. Reports samples, generic refusals, unknowns, median and p90 by check and harness. Legacy counts and unlinked CI failures stay unknown. JSON identifies the CI repository, resolved span, census start and weekly sample status. Only an elapsed seven-day window with a complete census and useful late observations is Measured. Check the median, p90, coverage and cost separately. Also prints the edit calls in the window, the 95th percentile of their time and the highest peak memory the record holds. For each hook digest across harnesses it shows p95 time, p95 peak, median starting RSS, p95 time of each part of the call with its sample count (fix, format, laws, types and advice), how many files had a TypeScript program built for their schema advice, and p95 peak by original file size. It does not exit non-zero when a call is long or large. Ends with the line `ci census` ends with, on standard error with `--json`.'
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
