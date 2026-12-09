/**
 * `auth`: sign-in's tables.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"

import { example } from "../../Door.data.ts"
import { authSchemaCommand } from "./AuthSchema.command.ts"
import { authStoreCommand } from "./AuthStore.command.ts"
import { authTrialCommand } from "./AuthTrial.command.ts"
import { authTrialAvailableCommand } from "./AuthTrialAvailable.command.ts"
import { authTrialChallengeCommand } from "./AuthTrialChallenge.command.ts"
import { authTrialDirectoryCommand } from "./AuthTrialDirectory.command.ts"
import { authTrialInboxCommand } from "./AuthTrialInbox.command.ts"
import { authTrialOutputsCommand } from "./AuthTrialOutputs.command.ts"
import { authTrialProvidersCommand } from "./AuthTrialProviders.command.ts"
import { authTrialRemovedCommand } from "./AuthTrialRemoved.command.ts"

/**
 * The `auth` group.
 *
 * @category commands
 */
export const authCommand = Command.make("auth").pipe(
  Command.withDescription("Sign-in's tables"),
  example({ words: "--help", does: "Lists the sign-in tables' commands" }),
  Command.withSubcommands([
    authSchemaCommand,
    authStoreCommand,
    authTrialCommand,
    authTrialAvailableCommand,
    authTrialChallengeCommand,
    authTrialDirectoryCommand,
    authTrialInboxCommand,
    authTrialOutputsCommand,
    authTrialProvidersCommand,
    authTrialRemovedCommand
  ])
)
