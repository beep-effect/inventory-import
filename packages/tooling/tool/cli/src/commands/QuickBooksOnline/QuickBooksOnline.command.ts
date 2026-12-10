/**
 * `quickbooks-online` commands: offline generation of the QuickBooks Online Accounting API driver from pinned upstream reference JSON, coverage reconciliation and drift checks.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Command from "effect/cli/Command"

import { example, examples } from "../../Door.data.ts"
import { checkQuickBooksCoverage, checkQuickBooksDrift, generateQuickBooksOnline } from "./QuickBooksOnline.task.ts"

/**
 * `quickbooks-online generate`.
 *
 * @category programs
 */
export const quickBooksGenerateCommand = Command.make("generate", {}, () => generateQuickBooksOnline()).pipe(
  Command.withShortDescription("Generate QuickBooks Online inventory and typed operations from pinned inputs"),
  Command.withDescription(
    "Compiles the pinned Intuit Accounting API v3 JSON inputs and curated corrections offline into spec/inventory.json, QuickBooksOperations.schema.ts, QuickBooksOperations.service.ts and the wire contract manifest."
  ),
  example({ words: "generate", does: "Regenerates the QuickBooks Online inventory and operation modules offline" })
)

/**
 * `quickbooks-online check-coverage`.
 *
 * @category programs
 */
export const quickBooksCoverageCommand = Command.make("check-coverage", {}, () => checkQuickBooksCoverage()).pipe(
  Command.withShortDescription("Reconcile every QuickBooks Online inventory row to a public export and wire test"),
  Command.withDescription(
    "Reads spec/inventory.json and verifies a unique 1-to-1 reconciliation against public operation exports and wire contract test entries, failing on any missing, uninventoried or duplicate operation."
  ),
  example({ words: "check-coverage", does: "Checks 1-to-1 coverage of all inventoried QuickBooks Online operations" })
)

/**
 * `quickbooks-online check-drift`.
 *
 * @category programs
 */
export const quickBooksDriftCommand = Command.make("check-drift", {}, () => checkQuickBooksDrift()).pipe(
  Command.withShortDescription("Fail if regenerating QuickBooks Online operations from pinned inputs produces a diff"),
  Command.withDescription(
    "Recompiles the pinned upstream inputs and curations in memory and compares the inventory and generated TypeScript files byte-for-byte against disk, reporting any new, removed or drifted operations."
  ),
  example({ words: "check-drift", does: "Verifies deterministic offline generation produces a clean diff" })
)

/**
 * The `quickbooks-online` CLI command group.
 *
 * @category programs
 */
export const quickBooksOnlineCommand = Command.make("quickbooks-online").pipe(
  Command.withShortDescription("Generate and verify the QuickBooks Online Accounting API driver"),
  Command.withDescription(
    "Offline generation, coverage reconciliation and drift checks for @beep/quickbooks-online from pinned Intuit Accounting API v3 inputs."
  ),
  examples([
    { words: "generate", does: "Regenerates inventory and operations offline" },
    { words: "check-coverage", does: "Reconciles every inventory row to a public export and wire test" },
    { words: "check-drift", does: "Verifies regeneration leaves a clean diff" }
  ]),
  Command.withSubcommands(A.make(quickBooksGenerateCommand, quickBooksCoverageCommand, quickBooksDriftCommand))
)
