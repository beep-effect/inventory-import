/**
 * `journey`: the app played in a real browser, as a person would use it, on a development server.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"

import { example } from "../../Door.data.ts"
import { apiReferenceCommand } from "./ApiReference.command.ts"
import { browserAccountsCommand } from "./BrowserAccounts.command.ts"
import { browserHandoffCommand } from "./BrowserHandoff.command.ts"
import { gridKeysCommand } from "./GridKeys.command.ts"
import { importSampleCommand } from "./ImportSample.command.ts"
import { importSeriesCommand } from "./ImportSeries.command.ts"
import { inventoryComparisonFeedCommand } from "./InventoryComparisonFeed.command.ts"
import { itemEditorCommand } from "./ItemEditor.command.ts"
import { offlineImportDraftCommand } from "./OfflineImportDraft.command.ts"
import { offlineImportReadinessCommand } from "./OfflineImportReadiness.command.ts"
import { offlineImportSharingCommand } from "./OfflineImportSharing.command.ts"
import { takeBackCommand } from "./TakeBack.command.ts"
import { takeBackKeptCommand } from "./TakeBackKept.command.ts"
import { twoReviewersCommand } from "./TwoReviewers.command.ts"
import { uiVerificationCommand } from "./UiVerification.command.ts"
import { usernameCommand } from "./Username.command.ts"

/**
 * The `journey` group.
 *
 * @category commands
 */
export const journeyCommand = Command.make("journey").pipe(
  Command.withDescription("The app played in a real browser"),
  example({ words: "--help", does: "Lists the journeys played in a real browser" }),
  Command.withSubcommands([
    apiReferenceCommand,
    browserHandoffCommand,
    browserAccountsCommand,
    gridKeysCommand,
    uiVerificationCommand,
    twoReviewersCommand,
    itemEditorCommand,
    usernameCommand,
    importSampleCommand,
    importSeriesCommand,
    offlineImportDraftCommand,
    offlineImportReadinessCommand,
    offlineImportSharingCommand,
    inventoryComparisonFeedCommand,
    takeBackCommand,
    takeBackKeptCommand
  ])
)
