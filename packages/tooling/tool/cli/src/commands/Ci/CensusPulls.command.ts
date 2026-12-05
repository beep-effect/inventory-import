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
 * `ci census-pulls [--since <instant>] [--until <instant>] [--repo <owner/name>] [--json]`, with GitHub's GraphQL API
 * through `gh`; the `ci` group gives it the runs and jobs.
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
    "Reads every completed run of `ci.yml` made in a window (the last seven days by default), every event, each run once at the latest attempt the listing shows, and the jobs of each, four `gh` calls at a time; the attempts before each run's latest are counted apart, not read. Reads the pull requests updated since the window began through GitHub's GraphQL API, with their file paths. A job's billed minutes are its length rounded up to a whole minute, as GitHub counts a job, when it started and ended and was not skipped (a cancelled job that started counts); a merged pull request is one whose merge is in the window. Prints, for each event (pull_request, merge_group, push, other) and in all: runs, runs cancelled, billed job-minutes and those inside cancelled runs, and each over the pull requests merged: a ratio over the window, every run whether its pull request merged or not. Prints the time from a push to both required gates (\"Check, test and build\", \"Proofs and search of the model\"): over first attempts of pull_request runs, from the run being made to the later end of the two, at p50 and p90 by nearest rank, over the runs both answered (success or failure) and over those both passed, for each class of change and in all. A run belongs to the pull request of its branch whose life holds the run's making; its class is code when any of the pull request's paths is not a document, documents when every path is one and the list is whole, and unread otherwise or when no one pull request matches. Times in seconds. Reads only; writes nothing to GitHub."
  ),
  examples([
    { does: "The last seven days' cost for each merged pull request" },
    {
      words: "--since 2026-11-28T00:00:00Z --until 2026-12-05T00:00:00Z",
      does: "The week to 5 December"
    },
    { words: "--json", does: "The last seven days as JSON" }
  ]),
  Command.provide(CensusPullsGitHubLive)
)
