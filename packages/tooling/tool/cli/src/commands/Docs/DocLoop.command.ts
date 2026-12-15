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
import * as Flag from "effect/cli/Flag"

import { example } from "../../Door.data.ts"
import { DocExtractorLive } from "./DocExtract.service.ts"
import { runDocLoop } from "./DocLoop.task.ts"

/**
 * Reviews a package's stale export blocks and changed source prose for publication.
 *
 * @category programs
 */
export const docsLoopCommand = Command.make(
  "loop",
  {
    package: Argument.String("package").pipe(Argument.withDescription("The workspace name or folder to review")),
    applyOnly: Flag.Boolean("apply-only").pipe(
      Flag.withDescription("Apply reviewed edits and print verdicts for the owning pull request"),
      Flag.withDefault(false)
    ),
    writtenCategories: Flag.Boolean("written-categories").pipe(
      Flag.withDescription("Include current written categories and documented functions that still need a category"),
      Flag.withDefault(false)
    )
  },
  ({ package: pkg, applyOnly, writtenCategories }) =>
    runDocLoop({ asked: pkg, applyOnly, writtenCategories }).pipe(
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
    "On a workstation with flock, start in a clean worktree at origin/main with the package's export ledger seeded by docs stale. Review stale export blocks and unreviewed source prose, verify findings independently and apply only confirmed replacements. Each stage requires a tool-free subscription runner with structured output and no MCP or saved session. Record reviewed fingerprints with the changes. Run the publication checks and open one normal pull request for the package. With --apply-only, start at any clean commit, apply the changes in place, and print the verdicts for the owning pull request. Add --written-categories for a migration pass over current written categories and documented functions still missing one. If interrupted, rerun with the same flags in its worktree to resume from the saved edits and verdicts."
  ),
  example({
    words: "@inventory/catalog-domain",
    does: "Reviews and publishes documentation changes for the catalog domain"
  })
)
