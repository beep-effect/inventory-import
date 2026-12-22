/**
 * The workstation command that reviews and publishes one package's documentation.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { RepoError } from "../../Cli.errors.ts"
import { examples } from "../../Door.data.ts"
import { DocExtractorLive } from "./DocExtract.service.ts"
import { runDocLoop } from "./DocLoop.task.ts"
import { docLoopWorkstation } from "./DocLoopReview.task.ts"
import { sweepLinks } from "./DocSweep.task.ts"

const review = (
  input: Parameters<typeof runDocLoop>[0] & { readonly fullInventory: boolean; readonly changedBlocks: boolean }
): ReturnType<typeof runDocLoop> => {
  const modes = A.filter([input.fullInventory, input.changedBlocks], (enabled) => enabled)
  if (A.isReadonlyArrayEmpty(modes)) return runDocLoop(input)
  if (modes.length > 1 || input.applyOnly || input.writtenCategories || A.isReadonlyArrayNonEmpty(input.under))
    return Effect.fail(
      RepoError.make({
        path: "docs loop",
        message: "Use either --full-inventory or --changed-blocks alone for a read-only link review."
      })
    )
  return docLoopWorkstation.pipe(Effect.andThen(sweepLinks({ asked: input.asked, changedBlocks: input.changedBlocks })))
}

/**
 * Reviews one owner's complete link inventory or a package's stale documentation for publication.
 *
 * @category programs
 */
export const docsLoopCommand = Command.make(
  "loop",
  {
    package: Argument.String("package").pipe(Argument.withDescription("The workspace name or folder to review")),
    changedBlocks: Flag.Boolean("changed-blocks").pipe(
      Flag.withDescription("Review only added or edited JSDoc blocks since the merge base with main"),
      Flag.withDefault(false)
    ),
    fullInventory: Flag.Boolean("full-inventory").pipe(
      Flag.withDescription(
        "Review every inventory item independently twice and save local receipts without publishing"
      ),
      Flag.withDefault(false)
    ),
    applyOnly: Flag.Boolean("apply-only").pipe(
      Flag.withDescription("Apply reviewed edits and print verdicts for the owning pull request"),
      Flag.withDefault(false)
    ),
    writtenCategories: Flag.Boolean("written-categories").pipe(
      Flag.withDescription("Include current written categories and documented functions that still need a category"),
      Flag.withDefault(false)
    ),
    under: Flag.String("under").pipe(
      Flag.withDescription("Limit review to source files under a package-relative path under src/; repeat for several"),
      Flag.atLeast(1),
      Flag.optional
    )
  },
  ({ package: pkg, fullInventory, changedBlocks, applyOnly, writtenCategories, under }) =>
    review({
      asked: pkg,
      fullInventory,
      changedBlocks,
      applyOnly,
      writtenCategories,
      under: O.getOrElse(under, A.empty<string>)
    }).pipe(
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
    "Use --full-inventory alone at a clean checked commit for a read-only review of every block and uncovered export in a workspace or . for the repository root. Use --changed-blocks instead for added or edited JSDoc blocks since the merge base with main. Two isolated readers save resumable verdicts under .data/docs/link-sweep for full reviews or .data/docs/link-sweep-changed for edits. Open findings fail the run. For the stale queue on a workstation with flock, start in a clean worktree at origin/main with the package's export ledger seeded by docs stale. Review stale export blocks and unreviewed source prose, verify findings independently and apply only confirmed replacements. Each stage requires a tool-free subscription runner with structured output and no MCP or saved session. Record reviewed fingerprints with the changes. Run the publication checks and open one normal pull request for the package. With --apply-only, start at any clean commit, apply the changes in place, and print the verdicts for the owning pull request. Add --written-categories for a migration pass over current written categories and documented functions still missing one. Add --under <path> (repeatable) to review only source files under those package-relative source paths and record only that subset in the review ledgers so large packages can be reviewed in resumable slices. If interrupted, rerun with the same flags in its worktree to resume from the saved edits and verdicts."
  ),
  examples([
    {
      words: "@beep/table-schema --changed-blocks",
      does: "Checks only the JSDoc blocks changed on the branch"
    },
    {
      words: "@inventory/catalog-domain",
      does: "Reviews and publishes documentation changes for the catalog domain"
    },
    {
      words: "@beep/repo-cli --written-categories --under src/commands/Laws",
      does: "Reviews only documentation under one subdirectory of a package"
    }
  ])
)
