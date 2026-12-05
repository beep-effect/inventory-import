/**
 * The workstation command that reviews and publishes one package's documentation.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"

import { example } from "../../Door.data.ts"
import { DocExtractorLive } from "./DocExtract.service.ts"
import { runDocLoop } from "./DocLoop.task.ts"

/**
 * Reviews a package's stale export blocks and changed source prose and opens one normal pull request.
 *
 * @category programs
 */
export const docsLoopCommand = Command.make(
  "loop",
  { package: Argument.String("package").pipe(Argument.withDescription("The workspace name or folder to review")) },
  ({ package: pkg }) =>
    runDocLoop(pkg).pipe(
      (run) =>
        DocExtractorLive.pipe(
          Layer.build,
          Effect.flatMap((extractor) => Effect.provideContext(run, extractor))
        ),
      Effect.flatMap((lines) => Effect.forEach(lines, (line) => Console.log(line), { concurrency: 1, discard: true }))
    )
).pipe(
  Command.withShortDescription("Review and fix one package's documentation on the workstation"),
  Command.withDescription(
    "On a workstation with flock, start in a clean worktree at origin/main with the package's export ledger seeded by docs stale. Review stale export blocks and unreviewed source prose, verify findings on Opus and apply only confirmed comment replacements from Codex. Record reviewed fingerprints with the changes. Run the publication checks and open one normal pull request for the package. If publication fails, rerun the same command in its worktree to resume from the saved edits and verdicts."
  ),
  example({
    words: "@inventory/catalog-domain",
    does: "Reviews and publishes documentation changes for the catalog domain"
  })
)
