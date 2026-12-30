/**
 * `ci relevance`: for each pull request merged in a window, the billed minutes its runs of `ci.yml` spent in jobs and
 * tasks its change could not fail, by event and by cause, and the window's share against the 10% line, read through
 * `gh`; then this host's local check runs of the window and the task time their changes could not fail, with no line.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examples } from "../../Door.data.ts"
import { censusFlags } from "./Census.command.ts"
import { CensusPullsGitHubLive } from "./CensusPulls.service.ts"
import { NightListingsLive } from "./NightListings.service.ts"
import { relevance, relevanceWeekly } from "./Relevance.task.ts"
import { RelevanceTimesLive } from "./RelevanceTimes.service.ts"

const lookbackFlag = Flag.Int("lookback").pipe(
  Flag.withDescription(
    "How many days before the window the runs are listed from, so a pull request opened before it keeps its first runs (default: 7)"
  ),
  Flag.withSchema(S.Int.check(S.isBetween({ minimum: 0, maximum: 60 }))),
  Flag.withDefault(7)
)

const liveServices = Layer.mergeAll(CensusPullsGitHubLive, NightListingsLive, RelevanceTimesLive)

/**
 * `ci relevance [--since <instant>] [--until <instant>] [--repo <owner/name>] [--budget <calls>] [--lookback <days>]
 * [--json] [--local]`; the `ci` group gives it the runs and jobs, the cache of the jobs read, and the host's check record.
 *
 * @category programs
 */
export const ciRelevanceCommand = Command.make(
  "relevance",
  {
    since: censusFlags.since,
    until: censusFlags.until,
    repo: censusFlags.repo,
    budget: Flag.Int("budget").pipe(
      Flag.withDescription(
        "The most calls to GitHub's REST API the report may make, jobs and kept times together, in place of half of what remains; the oldest runs not in the cache that fit are read and kept, and no table is printed until every run is read"
      ),
      Flag.withSchema(S.Int.check(S.isGreaterThanOrEqualTo(1))),
      Flag.optional
    ),
    lookback: lookbackFlag,
    json: Flag.Boolean("json").pipe(
      Flag.withDescription("The report as one JSON document, minutes as numbers, in place of the table"),
      Flag.withDefault(false)
    ),
    local: Flag.Boolean("local").pipe(
      Flag.withDescription(
        "Only this host's local check runs of the window, read from its check record and kept turbo summaries; no call to GitHub"
      ),
      Flag.withDefault(false)
    )
  },
  (options) => relevance(options)
).pipe(
  Command.withShortDescription(
    "For each merged pull request, the billed minutes of ci.yml spent on jobs and tasks its change could not fail, by event and cause, against the 10% line; then this host's local check runs, with no line"
  ),
  Command.withDescription(
    "Reads the pull requests merged in a window (the last seven days by default) with their paths through GitHub's GraphQL API, then the runs of `ci.yml` that belong to each: its own pull_request runs (its branch, made in its life, as `ci census-pulls` matches them), its merge groups' runs (the queue's branch names it) and the push its merge made (the push run on main that checked the merge's own commit). One push can bring several merges: the last of them has its run, so its minutes count once, and the run is judged by the paths of them all, with the others named in the row's notes. A merge whose own commit no push run checked was brought by the next push run on main made within 10 minutes of it. Their jobs come through `ci census`'s guarded read: its quota check, its cache in `~/.cache/beep/ci-census/` and `--budget`. Like `ci census-pulls`, this report rounds each job up to whole minutes and counts a cancelled job only if assigned a runner. For cached cancellations without a runner ID, only starts after creation count. Minutes in cancelled runs are shown separately. The December 15, 2026 baseline counted timed cancellations even without a runner. Recount December 2, 6 and 9 under the same rule before comparing that baseline with a new report. The planning job's minutes are billed and never irrelevant, and are shown apart. A job is reached when the plan (`ci plan`'s partition rules, asked as for a pull request with its paths and the checkout's workspaces) allocates a partition its name holds; a job it leaves out is irrelevant whole, cause \"job not reached\". Inside a reached job the tasks come from turbo's kept times, the `turbo-runs-*` artifacts each job uploads (`.turbo/runs/*.json`), downloaded with `gh run download` and kept in `~/.cache/beep/ci-relevance/`: a task is reached when a changed path is among the files turbo hashed for it, or a task it waits for is reached; a task turbo's summary leaves out because it has no script (`transit`) is read as the plan reads it, from the checkout's workspaces and `turbo.json` files; a law listed as reading the whole tree counts as reached and is printed in a column of its own; a task turbo replayed is not counted against the change. Any other task that ran is irrelevant, cause \"forced run\" when its turbo run was given `--force`, \"inputs wider than the change\" when the change reached it only through what every task hashes (turbo's global inputs, the lockfile), and \"no cache result\" otherwise. A job's minutes are shared among its tasks by their share of the time its tasks ran, the tasks running at one moment sharing it equally; the job's time outside its tasks is shared the same way. Prints one row for each merged pull request (its class, its files, its billed minutes by event, the minutes in jobs and tasks it did not reach, the whole-tree column and its share irrelevant), the irrelevant minutes by cause, the window's share against the 10% line, a second share that counts a job's time outside its tasks as irrelevant only when none of its tasks was relevant, a third, for information only, that counts `generated:write`, whose inputs leave out the sources it reads, as needed when a package's source, `package.json` or `tsconfig` file changed and a task that waits for it ran (the line is read on the first alone), and the documents-only changes' billed minutes at the median and p90 against the 5-minute line. Cost: a first read costs about 30 calls of the core quota for each merged pull request, about 5 for its runs' jobs and the rest for the kept times of its reached jobs (one call to list a run's artifacts and one for each downloaded); on 2026-12-09, 53 merged pull requests cost 1,629 calls. A week of a hundred merged pull requests is therefore about 3,000 calls, and of three hundred about 9,000, against the 5,000 an hour every agent of the account shares: the report refuses to take more than half of what remains unless `--budget` is given, which reads the oldest runs that fit, keeps them, and leaves the rest for the next read, so a week is read over two or more hours. A second read of the same window costs only the listing's few calls. Then the local section: this host's check runs that started in the window, read from its check record (`check history`'s file and archives) and the turbo summaries each run's worktree kept in `.turbo/runs`, those written while it ran. A run's task time is the minutes its turbo tasks ran, the tasks running at one moment sharing it equally; time outside turbo's tasks is not counted. Its tasks are judged by the same rules as a reached job's, a task with no script from the checkout's own workspaces and `turbo.json` files among them, against the paths its record kept (a push's step takes its push's): only a run whose record kept every path of its change is judged; a run over the whole tree (`bun run check`, `check laws` and the like) keeps the branch's paths against main and is judged the same way. One whose paths were cut, one of a change with no paths recorded (written before records kept them) and one over the whole tree recorded before such runs kept the branch's paths are counted apart with their task time, never as reached or not. A run stopped while turbo ran notes that turbo run with its counts unknown; its time is counted from the summary where one was kept, and the report says how many had none. A run whose summaries are gone (its worktree removed, `leftovers --remove`, or a push's step run in a clone since removed) is named, its task time a floor. No line is set for local runs: the share is printed and not judged. With `--local` only the local section is printed (or, with `--json`, one JSON document of the window and the local runs), and no call is made to GitHub; without it the local section follows the whole report, after the GitHub read. Ends with a line on the calls made and the quota left (on standard error with `--json`). Reads only; writes nothing to GitHub."
  ),
  examples([
    { does: "The last seven days' merged pull requests" },
    {
      words: "--since 2026-12-01T00:00:00Z --until 2026-12-08T00:00:00Z --budget 1500",
      does: "The week to 8 December, at most 1,500 calls this hour"
    },
    { words: "--json", does: "The last seven days as JSON" },
    { words: "--local", does: "This host's local check runs of the last seven days, with no call to GitHub" }
  ]),
  Command.provide(liveServices)
)

/**
 * `ci relevance-weekly [--since <instant>] [--until <instant>] [--repo <owner/name>] [--within <seconds>]
 * [--lookback <days>] [--emit] [--rehearse] [--dry-run]`: one step of the weekly report, which goes on from what the
 * steps before it kept, prints the report once every run is read, and opens or comments on the `ci-relevance` issue on
 * Monday UTC (or with `--emit`/`--rehearse`) when over the line.
 *
 * @category programs
 */
export const ciRelevanceWeeklyCommand = Command.make(
  "relevance-weekly",
  {
    since: censusFlags.since,
    until: censusFlags.until,
    repo: censusFlags.repo,
    within: Flag.Int("within").pipe(
      Flag.withDescription(
        "The whole time this step may take, in whole seconds: no read starts in the last 15% of it, a read still running at its end is stopped, and what was read is kept for the next step (default: no limit)"
      ),
      Flag.withSchema(S.Int.check(S.isGreaterThanOrEqualTo(1))),
      Flag.map(Duration.seconds),
      Flag.optional
    ),
    lookback: lookbackFlag,
    emit: Flag.Boolean("emit").pipe(
      Flag.withDescription(
        "Evaluate the lines and open or comment on the ci-relevance issue even when today is not Monday UTC"
      ),
      Flag.withDefault(false)
    ),
    rehearse: Flag.Boolean("rehearse").pipe(
      Flag.withDescription(
        "Rehearse exceeding the line on purpose: evaluates and opens or comments on the ci-relevance issue without blocking merges"
      ),
      Flag.withDefault(false)
    ),
    dryRun: Flag.Boolean("dry-run").pipe(
      Flag.withDescription("Write the summary and log the verdict without opening or commenting on any GitHub issue"),
      Flag.withDefault(false)
    )
  },
  (options) => relevanceWeekly(options)
).pipe(
  Command.withShortDescription(
    "One step of the weekly relevance report, within `--within` seconds: reads what the steps before it left, prints the report once every run is read, and on Monday UTC opens or comments on `ci-relevance` when weekly waste exceeds 10% irrelevant or 5-minute documents median"
  ),
  Command.withDescription(
    "`ci.yml`, job `relevance`: one of the steps that make the weekly report, run one after another, over the window (`--since`/`--until` or `RELEVANCE_SINCE`/`RELEVANCE_UNTIL`, default seven days). The first step of a workflow run (`GITHUB_RUN_ID`) lists the window and keeps the listing in `~/.cache/beep/ci-relevance/<owner>/<name>/night.json`; the steps after it read it there, so all of them report on one window, and another run or window never reads it. Each step reads the jobs and the kept turbo times that are not in `~/.cache/beep/ci-census` and `~/.cache/beep/ci-relevance`, the oldest runs first, keeps each as its read ends, and stops at `--within` seconds or at half of the calls to GitHub that remained when it started. A step that ends before every run is read prints how many runs are left and that the report is unfinished, in the log and in `GITHUB_STEP_SUMMARY`, prints no table and exits 0. The step that finds every run read prints the report and sets the step output `report` to `printed`; on Monday UTC (`--emit`, or `--rehearse` / `REHEARSE_RELEVANCE=true`) it also opens or comments on the open `ci-relevance` issue when irrelevant share exceeds 10% or documents-only median exceeds 5 billed minutes. The steps after it say so and end, and write nothing twice. Advisory only: never blocks merges."
  ),
  examples([
    {
      words: "--within 180",
      does: "Read what is left of the last seven days for at most 180 seconds, and print the report if nothing is left"
    },
    {
      words: "--emit --dry-run",
      does: "Evaluate the weekly line now without opening or commenting on a GitHub issue"
    },
    {
      words: "--since 2026-12-01T00:00:00Z --until 2026-12-08T00:00:00Z --rehearse",
      does: "Rehearse opening or commenting on the ci-relevance issue for a fixed window"
    }
  ]),
  Command.provide(liveServices)
)
