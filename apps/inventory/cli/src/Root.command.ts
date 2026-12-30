/**
 * The root command of the app's CLI: one group for each thing the app's tooling is about, its database, sign-in's
 * schema, the dev server over HTTPS, the telemetry stack, the inventory feed, the build, the readers' snapshots, Lighthouse and the
 * browser journeys.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"

import { helpTreeCommand } from "@beep/cli-help/Mount"

import { door, example } from "./Door.data.ts"
import { adminCommand } from "./commands/Admin/Admin.command.ts"
import { analyticsCommand } from "./commands/Analytics/Analytics.command.ts"
import { apiCommand } from "./commands/Api/Api.command.ts"
import { authCommand } from "./commands/Auth/Auth.command.ts"
import { buildCommand } from "./commands/Build/Build.command.ts"
import { dbCommand } from "./commands/Db/Db.command.ts"
import { devCommand } from "./commands/Dev/Dev.command.ts"
import { feedCommand } from "./commands/Feed/Feed.command.ts"
import { i18nCommand } from "./commands/I18n/I18n.command.ts"
import { journeyCommand } from "./commands/Journey/Journey.command.ts"
import { lighthouseCommand } from "./commands/Lighthouse/Lighthouse.command.ts"
import { offlineMeasureCommand } from "./commands/OfflineMeasure/OfflineMeasure.command.ts"
import { parityCommand } from "./commands/Parity/Record.command.ts"
import { quickBooksSandboxCommand } from "./commands/QuickBooks/QuickBooksSandbox.command.ts"
import { seedCommand } from "./commands/Seeds/Seed.command.ts"
import { telemetryCommand } from "./commands/Telemetry/Telemetry.command.ts"

/**
 * `inventory <group> <command>`.
 *
 * @category commands
 */
export const rootCommand = Command.make("inventory").pipe(
  Command.withDescription(
    "The app's own commands: its database, its dev server, its build, its checks and its journeys"
  ),
  example({ words: "--help", does: "Lists the app's groups" }),
  Command.withSubcommands([
    dbCommand,
    authCommand,
    adminCommand,
    analyticsCommand,
    apiCommand,
    devCommand,
    telemetryCommand,
    feedCommand,
    buildCommand,
    parityCommand,
    quickBooksSandboxCommand,
    lighthouseCommand,
    i18nCommand,
    journeyCommand,
    offlineMeasureCommand,
    seedCommand,
    helpTreeCommand({ root: (): Command.Command.Any => rootCommand, door })
  ])
)
