/**
 * Checks what a commit's message says against what it changed: its header's type and scope, its `Change-Class`
 * trailer, its `Advances` trailer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import type { Line } from "../../Report.schema.ts"
import { emit } from "../../Report.schema.ts"
import { RunnerLive } from "../Ci/Runner.service.ts"
import { check, notes, prepare, query, record, report } from "./Commits.task.ts"

/**
 * `commits check <range>`.
 *
 * @category programs
 */
export const commitsCheckCommand = Command.make(
  "check",
  {
    range: Argument.String("range").pipe(
      Argument.withDescription("The commits to check, as git names a range: origin/main..HEAD")
    ),
    report: Flag.Boolean("report").pipe(
      Flag.withDefault(false),
      Flag.withDescription(
        "Report only: write what the check found to the run's summary (GITHUB_STEP_SUMMARY, or standard output), and never fail"
      )
    )
  },
  (input) => (input.report ? report(input) : Effect.flatMap(check(input), emit<Line>(identity)))
).pipe(
  Command.withShortDescription("Check each commit of a range: its type, its scope and its two trailers"),
  Command.withDescription(
    "Read every commit of `<range>`, merges left out, and check each: its header's type is a conventional one, as commitlint's parser reads it; its scope, read through the alias table, names a workspace, an exploration, `scratch` or `repo`, and a kind of change or a goal's slug is refused with the trailer it belongs in; its `Change-Class` trailer holds the classes its paths give it, `doc-comment` as the author adds it; its `Advances` trailer, when it has one, names a goal and a step that goal's plan numbers. Fails when any commit fails. With `--report` it writes findings to the run's summary and passes. CI uses that option only for pull requests opened before 2026-12-16 22:52:51 UTC. Writes nothing else."
  ),
  examples([
    { words: "origin/main..HEAD", does: "Checks the commits this branch adds to main" },
    { words: "HEAD~1..HEAD", does: "Checks the last commit" },
    { words: "--report HEAD^1..HEAD^2", does: "Reports on the commits a pull request's merge adds, and passes" }
  ]),
  Command.provide(RunnerLive)
)

/**
 * `commits prepare <file> [<source>]`.
 *
 * @category programs
 */
export const commitsPrepareCommand = Command.make(
  "prepare",
  {
    file: Argument.String("file").pipe(
      Argument.withDescription("The commit message file git passes to prepare-commit-msg")
    ),
    source: Argument.String("source").pipe(
      Argument.withDescription("The message source git passes as $2 (message, template, merge, squash, commit)"),
      Argument.optional
    )
  },
  (input) => prepare(input)
).pipe(
  Command.withShortDescription("Pre-fill Change-Class from staged paths and Advances from a goal branch"),
  Command.withDescription(
    "Add `Change-Class:` from the staged paths and `Advances:` from a `<goal>/...` branch to `<file>` before any git comment block, keeping any trailer already written. Leaves merge, squash and amend messages alone. Run by lefthook's `prepare-commit-msg` hook."
  ),
  examples([
    { words: ".git/COMMIT_EDITMSG", does: "Pre-fills trailers in the commit message file" },
    { words: ".git/COMMIT_EDITMSG message", does: "Pre-fills trailers in a `-m` message file" }
  ])
)

/**
 * `commits query [<range>]`.
 *
 * @category programs
 */
export const commitsQueryCommand = Command.make(
  "query",
  {
    range: Argument.String("range").pipe(
      Argument.withDescription("The revision or range to query (defaults to HEAD)"),
      Argument.optional
    ),
    changeClass: Flag.String("class").pipe(
      Flag.withDescription("Keep only commits with this Change-Class (e.g. schema, tooling)"),
      Flag.optional
    ),
    scope: Flag.String("scope").pipe(
      Flag.withDescription("Keep only commits whose resolved scope matches this place (aliases resolved)"),
      Flag.optional
    ),
    goal: Flag.String("goal").pipe(
      Flag.withDescription("Keep only commits whose Advances trailer names this goal or goal step"),
      Flag.optional
    ),
    type: Flag.String("type").pipe(
      Flag.withDescription("Keep only commits whose conventional header declares this type"),
      Flag.optional
    ),
    since: Flag.String("since").pipe(
      Flag.withDescription("Only commits on or after this date (passed to git log --since)"),
      Flag.optional
    ),
    until: Flag.String("until").pipe(
      Flag.withDescription("Only commits on or before this date (passed to git log --until)"),
      Flag.optional
    ),
    limit: Flag.Int("limit").pipe(Flag.withDescription("At most this many matching commits"), Flag.optional)
  },
  (input) => Effect.flatMap(query(input), emit<Line>(identity))
).pipe(
  Command.withShortDescription("Query git history as JSON lines by change class, scope, goal or date"),
  Command.withDescription(
    "Read non-merge commits from `<range>` (default `HEAD`), decode each commit's header through the scope alias table and its `Change-Class` trailer (falling back to the classes derived from its paths for older history), apply any `--class`, `--scope`, `--goal`, `--type`, `--since`, `--until` or `--limit` filters, and print each match as one JSON line."
  ),
  examples([
    { words: "--class schema --since 2026-12-01", does: "Lists schema commits since December 1 as JSON lines" },
    { words: "--scope cli --limit 20", does: "Lists the 20 latest commits targeting repo-cli" },
    { words: "--goal commit-record", does: "Lists commits advancing commit-record" }
  ])
)

/**
 * `commits record [<commit>]`.
 *
 * @category programs
 */
export const commitsRecordCommand = Command.make(
  "record",
  {
    commit: Argument.String("commit").pipe(
      Argument.withDescription("The merge or regular commit to roll up (defaults to HEAD)"),
      Argument.optional
    ),
    trailers: Flag.Boolean("trailers").pipe(
      Flag.withDescription("Print Change-Class and Advances trailer lines instead of JSON"),
      Flag.withDefault(false)
    )
  },
  (input) => Effect.flatMap(record(input), emit<Line>(identity))
).pipe(
  Command.withShortDescription("Roll up a merge commit's Change-Class and Advances record from its branch commits"),
  Command.withDescription(
    "Read the local `refs/notes/commit-record` note first, reconstructing a missing or unreadable note from history. Read the rolled-up `Change-Class` and `Advances` record for `<commit>` (default `HEAD`). For a two-parent merge commit, rolls up every non-merge commit reachable from its second parent excluding its first (`p1..p2`), avoiding double-counting nested merges and falling back to path-derived classes when a commit lacks a trailer. Prints JSON by default, or git trailer lines with `--trailers`."
  ),
  examples([
    { words: "HEAD", does: "Prints HEAD's rolled-up record as JSON" },
    { words: "--trailers HEAD", does: "Prints HEAD's rolled-up record as Change-Class and Advances trailer lines" }
  ])
)

/**
 * Fill the local merge record notes.
 *
 * @category programs
 */
export const commitsNotesCommand = Command.make("notes", {}, () => Effect.flatMap(notes(), emit<Line>(identity))).pipe(
  Command.withShortDescription("Write missing first-parent merge records to git notes"),
  Command.withDescription(
    "Backfill missing JSON records for first-parent merges through HEAD in local `refs/notes/commit-record`. Requires full history. Existing notes are preserved. Does not push."
  ),
  example({ words: "", does: "Records every unnoted merge on the current first-parent history" })
)

/**
 * The `commits` group.
 *
 * @category programs
 */
export const commitsCommand = Command.make("commits").pipe(
  Command.withDescription("What a commit's message says, checked against what it changed"),
  example({ words: "--help", does: "Lists the commands that read commit messages" }),
  Command.withSubcommands(
    A.make(commitsCheckCommand, commitsPrepareCommand, commitsQueryCommand, commitsRecordCommand, commitsNotesCommand)
  )
)
