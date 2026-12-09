/**
 * `ci relevance`: for each pull request merged in a window, the billed minutes its runs of `ci.yml` spent in jobs and
 * tasks its change could not fail, by event and by cause, and the window's share against the 10% line, read through
 * `gh`.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examples } from "../../Door.data.ts"
import { CensusPullsGitHubLive } from "./CensusPulls.service.ts"
import { relevance } from "./Relevance.task.ts"
import { RelevanceTimesLive } from "./RelevanceTimes.service.ts"

/**
 * `ci relevance [--since <instant>] [--until <instant>] [--repo <owner/name>] [--budget <calls>] [--lookback <days>]
 * [--json]`; the `ci` group gives it the runs and jobs, and the cache of the jobs read.
 *
 * @category programs
 */
export const ciRelevanceCommand = Command.make(
  "relevance",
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
        "The most calls to GitHub's REST API the report may make, jobs and kept times together, in place of half of what remains; the oldest runs not in the cache that fit are read and kept, and no table is printed until every run is read"
      ),
      Flag.withSchema(S.Int.check(S.isGreaterThanOrEqualTo(1))),
      Flag.optional
    ),
    lookback: Flag.Int("lookback").pipe(
      Flag.withDescription(
        "How many days before the window the runs are listed from, so a pull request opened before it keeps its first runs (default: 7)"
      ),
      Flag.withSchema(S.Int.check(S.isBetween({ minimum: 0, maximum: 60 }))),
      Flag.withDefault(7)
    ),
    json: Flag.Boolean("json").pipe(
      Flag.withDescription("The report as one JSON document, minutes as numbers, in place of the table"),
      Flag.withDefault(false)
    )
  },
  (options) => relevance(options)
).pipe(
  Command.withShortDescription(
    "For each merged pull request, the billed minutes of ci.yml spent on jobs and tasks its change could not fail, by event and cause, against the 10% line"
  ),
  Command.withDescription(
    "Reads the pull requests merged in a window (the last seven days by default) with their paths through GitHub's GraphQL API, then the runs of `ci.yml` that belong to each: its own pull_request runs (its branch, made in its life, as `ci census-pulls` matches them), its merge groups' runs (the queue's branch names it) and the push its merge made (the first push run on main from a minute before the merge to fifteen after). Their jobs come through `ci census`'s guarded read: its quota check, its cache in `~/.cache/beep/ci-census/` and `--budget`. A job's billed minutes are its length rounded up to a whole minute, as `ci census-pulls` counts them; a cancelled run's count, and are shown apart. The planning job's minutes are billed and never irrelevant, and are shown apart. A job is reached when the plan (`ci plan`'s partition rules, asked as for a pull request with its paths and the checkout's workspaces) allocates a partition its name holds; a job it leaves out is irrelevant whole, cause \"job not reached\". Inside a reached job the tasks come from turbo's kept times, the `turbo-runs-*` artifacts each job uploads (`.turbo/runs/*.json`), downloaded with `gh run download` and kept in `~/.cache/beep/ci-relevance/`: a task is reached when a changed path is among the files turbo hashed for it, or a task it waits for is reached; a law listed as reading the whole tree counts as reached and is printed in a column of its own; a task turbo replayed is not counted against the change. Any other task that ran is irrelevant, cause \"forced run\" when its turbo run was given `--force`, \"inputs wider than the change\" when the change reached it only through what every task hashes (turbo's global inputs, the lockfile), and \"no cache result\" otherwise. A job's minutes are shared among its tasks by their share of the time its tasks ran, the tasks running at one moment sharing it equally; the job's time outside its tasks is shared the same way. Prints one row for each merged pull request (its class, its files, its billed minutes by event, the minutes in jobs and tasks it did not reach, the whole-tree column and its share irrelevant), the irrelevant minutes by cause, the window's share against the 10% line, and the documents-only changes' billed minutes at the median and p90 against the 5-minute line. Cost: a first read costs about 30 calls of the core quota for each merged pull request, about 5 for its runs' jobs and the rest for the kept times of its reached jobs (one call to list a run's artifacts and one for each downloaded); on 2026-12-09, 53 merged pull requests cost 1,629 calls. A week of a hundred merged pull requests is therefore about 3,000 calls, and of three hundred about 9,000, against the 5,000 an hour every agent of the account shares: the report refuses to take more than half of what remains unless `--budget` is given, which reads the oldest runs that fit, keeps them, and leaves the rest for the next read, so a week is read over two or more hours. A second read of the same window costs only the listing's few calls. Ends with a line on the calls made and the quota left (on standard error with `--json`). Reads only; writes nothing to GitHub."
  ),
  examples([
    { does: "The last seven days' merged pull requests" },
    {
      words: "--since 2026-12-01T00:00:00Z --until 2026-12-08T00:00:00Z --budget 1500",
      does: "The week to 8 December, at most 1,500 calls this hour"
    },
    { words: "--json", does: "The last seven days as JSON" }
  ]),
  Command.provide(Layer.mergeAll(CensusPullsGitHubLive, RelevanceTimesLive))
)
