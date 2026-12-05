/**
 * The documentation review queue and the command that records a package's reviewed exports.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examples } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { DocExtractorLive } from "./DocExtract.service.ts"
import { docsStale } from "./DocStale.task.ts"

/**
 * Lists the exports whose code has changed since their documentation block was last written or reviewed.
 *
 * @category programs
 */
export const docsStaleCommand = Command.make(
  "stale",
  {
    asked: Flag.String("package").pipe(
      Flag.withDescription("Limit the queue to one package, by folder or name"),
      Flag.optional
    ),
    seed: Flag.Boolean("seed").pipe(
      Flag.withDescription("Generate only missing package ledgers"),
      Flag.withDefault(false)
    ),
    write: Flag.Boolean("write").pipe(
      Flag.withDescription("Update the selected package's ledger"),
      Flag.withDefault(false)
    ),
    reviewed: Flag.String("reviewed").pipe(
      Flag.withDescription("An export ID cleared by review. Repeat for each reviewed export"),
      Flag.atLeast(1),
      Flag.optional
    )
  },
  ({ asked, seed, write, reviewed }) =>
    docsStale({ asked, seed, write, reviewed: O.getOrElse(reviewed, A.empty<string>) }).pipe(
      (queue) =>
        DocExtractorLive.pipe(
          Layer.build,
          Effect.flatMap((extractor) => Effect.provideContext(queue, extractor))
        ),
      Effect.flatMap(emit(identity))
    )
).pipe(
  Command.withShortDescription("List exports with changed code and unchanged documentation"),
  Command.withDescription(
    "Read the documentation extractor's export IDs and compare code and block hashes with each package's generated ledgers/docs-reviewed.json. The queue runs without a model and prints the location and ID of each candidate. Git history supplies the baseline for a new or rewritten block that has yet to enter the ledger. Missing blocks belong to the documentation block law. --seed creates missing ledgers from the current tree. --write requires --package and records new or changed blocks plus the export IDs explicitly acknowledged with --reviewed. Existing stale exports stay queued until acknowledged."
  ),
  examples([
    { does: "Lists queued documentation across the repository" },
    { words: "--package packages/catalog/domain", does: "Lists queued documentation in the catalog domain" },
    { words: "--seed", does: "Creates missing package ledgers" },
    {
      words: "--package packages/catalog/domain --write",
      does: "Records new or changed blocks and retains pending candidates"
    }
  ])
)
