/**
 * A read-only inventory of documentation coverage, separate from reference publication.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examples } from "../../Door.data.ts"
import { DocExtractorLive } from "./DocExtract.service.ts"
import { linkInventory } from "./DocInventory.task.ts"

/**
 * Write the review inventory without modifying source files.
 *
 * @category programs
 */
export const linkInventoryCommand = Command.make(
  "link-inventory",
  {
    asked: Flag.String("package").pipe(
      Flag.withDescription("Limit the inventory to a package name or folder"),
      Flag.optional
    )
  },
  ({ asked }) =>
    linkInventory(asked).pipe(
      (work) =>
        DocExtractorLive.pipe(
          Layer.build,
          Effect.flatMap((services) => Effect.provideContext(work, services))
        ),
      Effect.flatMap(Console.log)
    )
).pipe(
  Command.withShortDescription("Inventory JSDoc blocks and expected companion links"),
  Command.withDescription(
    "Write .data/docs/link-inventory.json with first-party modules, review blocks, exclusions, diagnostics and companion link destinations. --package limits the report to a package name or folder and writes under .data/docs/link-inventory/."
  ),
  examples([
    { does: "Inventory the whole repository" },
    { words: "--package packages/access/domain", does: "Inventory the access domain" }
  ])
)
