/**
 * `journey`: the app played in a real browser, as a person would use it, each journey on this checkout's own
 * development server.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"

import { gridKeysCommand } from "./GridKeys.command.ts"
import { twoReviewersCommand } from "./TwoReviewers.command.ts"

/**
 * The `journey` group.
 *
 * @category commands
 */
export const journeyCommand = Command.make("journey").pipe(
  Command.withDescription("The app played in a real browser: the grid's typing, and two reviewers on one draft"),
  Command.withSubcommands([gridKeysCommand, twoReviewersCommand])
)
