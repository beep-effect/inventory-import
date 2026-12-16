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
import { authTrialAccountsCommand } from "./AuthTrialAccounts.command.ts"
import { authTrialAgentCommand } from "./AuthTrialAgent.command.ts"
import { authTrialAvailableCommand } from "./AuthTrialAvailable.command.ts"
import { authTrialChallengeCommand } from "./AuthTrialChallenge.command.ts"
import { authTrialDeviceCommand } from "./AuthTrialDevice.command.ts"
import { authTrialDirectoryCommand } from "./AuthTrialDirectory.command.ts"
import { authTrialEmailCodeCommand } from "./AuthTrialEmailCode.command.ts"
import { authTrialGroupsCommand } from "./AuthTrialGroups.command.ts"
import { authTrialInboxCommand } from "./AuthTrialInbox.command.ts"
import { authTrialKeysCommand } from "./AuthTrialKeys.command.ts"
import { authTrialMcpCommand } from "./AuthTrialMcp.command.ts"
import { authTrialOperatorsCommand } from "./AuthTrialOperators.command.ts"
import { authTrialOrganizationCommand } from "./AuthTrialOrganization.command.ts"
import { authTrialOutputsCommand } from "./AuthTrialOutputs.command.ts"
import { authTrialPasskeyCommand } from "./AuthTrialPasskey.command.ts"
import { authTrialProvidersCommand } from "./AuthTrialProviders.command.ts"
import { authTrialReferenceCommand } from "./AuthTrialReference.command.ts"
import { authTrialRemovedCommand } from "./AuthTrialRemoved.command.ts"
import { authTrialSocialCommand } from "./AuthTrialSocial.command.ts"
import { authTrialSsoCommand } from "./AuthTrialSso.command.ts"
import { authTrialStripeCommand } from "./AuthTrialStripe.command.ts"
import { authTrialTokensCommand } from "./AuthTrialTokens.command.ts"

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
    authTrialAccountsCommand,
    authTrialAgentCommand,
    authTrialAvailableCommand,
    authTrialChallengeCommand,
    authTrialDeviceCommand,
    authTrialDirectoryCommand,
    authTrialEmailCodeCommand,
    authTrialGroupsCommand,
    authTrialInboxCommand,
    authTrialKeysCommand,
    authTrialMcpCommand,
    authTrialOperatorsCommand,
    authTrialOrganizationCommand,
    authTrialOutputsCommand,
    authTrialPasskeyCommand,
    authTrialProvidersCommand,
    authTrialReferenceCommand,
    authTrialRemovedCommand,
    authTrialSocialCommand,
    authTrialSsoCommand,
    authTrialStripeCommand,
    authTrialTokensCommand
  ])
)
