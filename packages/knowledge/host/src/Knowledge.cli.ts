/**
 * The knowledge CLI an agent runs, `bun run beep knowledge`. Not built yet: it has no command.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"

/**
 * The root of the knowledge CLI, with no command yet.
 *
 * @category programs
 */
export const knowledgeCommand = Command.make("knowledge")
