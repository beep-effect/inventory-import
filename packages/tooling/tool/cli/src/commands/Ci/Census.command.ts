/**
 * `ci census`: a census of a workflow's runs in a window, read through `gh`, which judges CI's wait for a runner and its
 * work.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examples } from "../../Door.data.ts"
import { CensusWorkflow } from "./Census.schema.ts"
import { census } from "./Census.task.ts"

/**
 * The flags of a census of `ci.yml`'s runs: the window, the repository, the most calls it may make, and JSON in place
 * of the tables. `ci census` and `ci census-pulls` read the same window the same way.
 *
 * @category constants
 */
export const censusFlags = {
  since: Flag.String("since").pipe(
    Flag.withDescription("The first instant of the window, ISO 8601 (default: seven days before --until)"),
    Flag.withSchema(S.DateTimeUtcFromString),
    Flag.optional
  ),
  until: Flag.String("until").pipe(
    Flag.withDescription("The last instant of the window, ISO 8601 (default: now)"),
    Flag.withSchema(S.DateTimeUtcFromString),
    Flag.optional
  ),
  repo: Flag.String("repo").pipe(
    Flag.withDescription("The repository, <owner>/<name> (default: the checkout's, as gh repo view names it)"),
    Flag.optional
  ),
  budget: Flag.Int("budget").pipe(
    Flag.withDescription(
      "The most calls to GitHub this census may make, in place of half of what remains; the oldest runs not in the cache that fit are read and kept, and no table is printed until every run is read"
    ),
    Flag.withSchema(S.Int.check(S.isGreaterThanOrEqualTo(1))),
    Flag.optional
  ),
  json: Flag.Boolean("json").pipe(
    Flag.withDescription("The census as one JSON document, times in milliseconds, in place of the tables"),
    Flag.withDefault(false)
  )
}

const workflow = Flag.Literals("workflow", CensusWorkflow.literals).pipe(
  Flag.withDescription("The workflow whose runs are counted, by its file under .github/workflows (default: ci.yml)"),
  Flag.withDefault(CensusWorkflow.Enum["ci.yml"])
)

const ceiling = Flag.Int("ceiling").pipe(
  Flag.withDescription(
    "The longest p95 a job's work may have, in whole seconds: exits non-zero and names each job and event over it, and each event with fewer than 20 answered runs; a job measured in fewer than 20 is judged by its slowest run and named, and one cancelled after it held its runner for longer is over, unless no step of it had begun: it is then named and not judged"
  ),
  Flag.withSchema(S.Int.check(S.isGreaterThanOrEqualTo(1))),
  Flag.map(Duration.seconds),
  Flag.optional
)

/**
 * `ci census [--since <instant>] [--until <instant>] [--repo <owner/name>] [--budget <calls>] [--json]
 * [--workflow <file>] [--ceiling <seconds>]`.
 *
 * @category programs
 */
export const ciCensusCommand = Command.make("census", { ...censusFlags, workflow, ceiling }, (options) =>
  census(options)
).pipe(
  Command.withShortDescription(
    "A census of a workflow's runs in a window (ci.yml's by default): each event's runs, each job's wait for a runner and work at p50 and p95, and the time to each required name's answer"
  ),
  Command.withDescription(
    "Reads the completed runs of one workflow (`ci.yml`, or the one `--workflow` names) made in a window (the last seven days by default) through `gh api`, cutting a window GitHub counts at 1,000 runs or more, the most one listing gives, in halves until each fits before any is listed, and the jobs of each run, four `gh` calls at a time. First reads the account's core quota (`gh api rate_limit`, which costs no call of it), counts the window's runs with one call and refuses, listing nothing, a window whose listing alone would take more than the census may make; then refuses, exiting non-zero, a census whose calls (the listing's pages and one for each run not in the cache) would take more than half of what remains; `--budget <calls>` replaces the half, reads the oldest runs not in the cache that fit, and leaves the rest for the next census, printing no table until every run is read. The jobs of an attempt of a completed run are kept, whatever they say, in `~/.cache/beep/ci-census/<owner>/<name>/` (under `XDG_CACHE_HOME` when it is set), so a second census of the same window makes only its listing calls. Counts first attempts only (`run_attempt` 1) and says how many reruns and runs of other events it left out. Prints: for each event the workflow is counted on (pull_request, merge_group and push for `ci.yml`; pull_request and merge_group for `hold.yml`; push for `fallow.yml`; workflow_run for `reference.yml`), its runs and how many concluded success, failure and cancelled; on its own line, how many push runs to main failed, naming a window in which main was red; for `ci.yml`, for pull_request and for merge_group (a push to main starts neither name), and for each required name (\"Check, test and build\", \"Proofs and search of the model\"), the time from the run being made to the name's answer at p50 and p95; for each event and job, its runs, the wait for a runner (started less made) and the work (completed less started) at p50 and p95, a cancelled or skipped job left out of both and counted apart. Times in seconds, percentiles by nearest rank. With `--ceiling <seconds>` it then exits non-zero, naming each job and event whose work takes longer at p95, each event with fewer than 20 answered runs, and each job an event started that no run measured. A job with fewer than 20 measured runs on an event (counted over every runner that held it, since the plan packs short jobs together) is judged by its slowest run and listed with it; a job an event only skipped, or cancelled on a runner before a step of it began, is listed and not judged. Ends with a line on the calls made to GitHub, the runs read from the cache and the quota left (on standard error with `--json`). Reads only; writes nothing to GitHub."
  ),
  examples([
    { does: "The census of the last seven days" },
    {
      words: "--since 2026-11-28T00:00:00Z --until 2026-12-05T00:00:00Z",
      does: "The census of the week to 5 December"
    },
    { words: "--json", does: "The last seven days' census as JSON" },
    {
      words: "--ceiling 300",
      does: "The last seven days' census, failing when a job takes more than five minutes at p95"
    },
    { words: "--workflow hold.yml --ceiling 300", does: "The same of the pull request hold" },
    { words: "--budget 500", does: "At most 500 calls: the oldest runs not in the cache, kept for the next census" }
  ])
)
