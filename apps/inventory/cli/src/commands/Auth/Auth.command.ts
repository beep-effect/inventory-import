/**
 * `auth`: sign-in's tables.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"

import { authSchemaCommand } from "./AuthSchema.command.ts"

/**
 * The `auth` group.
 *
 * @category commands
 */
export const authCommand = Command.make("auth").pipe(
  Command.withDescription("Sign-in's tables"),
  Command.withSubcommands([authSchemaCommand])
)
