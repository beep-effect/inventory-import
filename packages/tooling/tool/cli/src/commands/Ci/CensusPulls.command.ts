/**
 * `ci census-pulls`: what CI costs for each merged pull request in a window, and the time from a push to both required
 * gates by class of change, read through `gh`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examples } from "../../Door.data.ts"
import { CensusPullsGitHubLive } from "./CensusPulls.service.ts"
import { censusPulls } from "./CensusPulls.task.ts"

/**
 * `ci census-pulls [--since <instant>] [--until <instant>] [--repo <owner/name>] [--budget <calls>] [--json]`, with
 * GitHub's GraphQL API through `gh`; the `ci` group gives it the runs and jobs, and the cache of the jobs read.
 *
 * @category programs
 */
export const ciCensusPullsCommand = Command.make(
  "census-pulls",
  {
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
  },
  (options) => censusPulls(options)
).pipe(
  Command.withShortDescription(
    "CI's cost for each merged pull request in a window: runs and billed job-minutes by event, and the time from a push to both required gates by class of change at p50 and p90"
  ),
  Command.withDescription(
    "Reads every completed run of `ci.yml` made in a window (the last seven days by default), every event, each run once at the latest attempt the listing shows, and the jobs of each, through `ci census`'s guarded read; the attempts before each run's latest are counted apart, not read. First reads the account's core quota (`gh api rate_limit`, which costs no call of it) and refuses, exiting non-zero, a census whose calls (the listing's pages and one for each run not in the cache) would take more than half of what remains; `--budget <calls>` replaces the half, reads the oldest runs not in the cache that fit, and leaves the rest for the next census, reading no pull request and printing no table until every run is read. The jobs of an attempt of a completed run are kept in `~/.cache/beep/ci-census/<owner>/<name>/` (under `XDG_CACHE_HOME` when it is set), the cache `ci census` keeps, so a second read of the same window makes only its listing calls. Once every run is read, reads the pull requests updated since the window began through GitHub's GraphQL API, with their file paths. A job's billed minutes are its length rounded up to a whole minute, as GitHub counts a job, when it started and ended and was not skipped (a cancelled job that started counts); a merged pull request is one whose merge is in the window. Prints, for each event (pull_request, merge_group, push, other) and in all: runs, runs cancelled, billed job-minutes and those inside cancelled runs, and each over the pull requests merged: a ratio over the window, every run whether its pull request merged or not. Prints the time from a push to both required gates (\"Check, test and build\", \"Proofs and search of the model\"): over first attempts of pull_request runs, from the run being made to the later end of the two, at p50 and p90 by nearest rank, over the runs both answered (success or failure) and over those both passed, for each class of change and in all. A run belongs to the pull request of its branch whose life holds the run's making; its class is code when any of the pull request's paths is not a document, documents when every path is one and the list is whole, and unread otherwise or when no one pull request matches. Times in seconds. Ends with a line on the calls made to GitHub's REST API, the runs read from the cache and the quota left (on standard error with `--json`). Reads only; writes nothing to GitHub."
  ),
  examples([
    { does: "The last seven days' cost for each merged pull request" },
    {
      words: "--since 2026-11-28T00:00:00Z --until 2026-12-05T00:00:00Z",
      does: "The week to 5 December"
    },
    { words: "--json", does: "The last seven days as JSON" },
    { words: "--budget 500", does: "At most 500 calls: the oldest runs not in the cache, kept for the next census" }
  ]),
  Command.provide(CensusPullsGitHubLive)
)
