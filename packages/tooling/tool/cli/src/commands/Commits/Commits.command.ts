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
import { check, report } from "./Commits.task.ts"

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
      Flag.withDescription(
        "Report only: write what the check found to the run's summary (GITHUB_STEP_SUMMARY, or standard output), and never fail"
      )
    )
  },
  (input) => (input.report ? report(input) : Effect.flatMap(check(input), emit<Line>(identity)))
).pipe(
  Command.withShortDescription("Check each commit of a range: its type, its scope and its two trailers"),
  Command.withDescription(
    "Read every commit of `<range>`, merges left out, and check each: its header's type is a conventional one, as commitlint's parser reads it; its scope, read through the alias table, names a workspace, an exploration, `scratch` or `repo`, and a kind of change or a goal's slug is refused with the trailer it belongs in; its `Change-Class` trailer holds the classes its paths give it, `doc-comment` as the author adds it; its `Advances` trailer, when it has one, names a goal and a step that goal's plan numbers. Fails when a commit does, but with `--report`: then it writes what it found to the run's summary and passes, as CI runs it on the commits a pull request adds. Writes nothing else."
  ),
  examples([
    { words: "origin/main..HEAD", does: "Checks the commits this branch adds to main" },
    { words: "HEAD~1..HEAD", does: "Checks the last commit" },
    { words: "--report HEAD^1..HEAD^2", does: "Reports on the commits a pull request's merge adds, and passes" }
  ]),
  Command.provide(RunnerLive)
)

/**
 * The `commits` group.
 *
 * @category programs
 */
export const commitsCommand = Command.make("commits").pipe(
  Command.withDescription("What a commit's message says, checked against what it changed"),
  example({ words: "--help", does: "Lists the commands that read commit messages" }),
  Command.withSubcommands(A.make(commitsCheckCommand))
)
