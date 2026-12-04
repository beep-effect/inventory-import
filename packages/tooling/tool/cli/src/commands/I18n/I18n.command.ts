/**
 * The repository entry for the inventory application's catalog commands.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example } from "../../Door.data.ts"
import { forward } from "../Forward/Forward.task.ts"

const fill = Command.make(
  "fill",
  { locale: Flag.String("locale").pipe(Flag.withDescription("Language to fill (es)")) },
  ({ locale }) => forward({ cli: "app", args: ["i18n", "fill", "--locale", locale] })
).pipe(
  Command.withDescription("Fill a language's missing and stale entries through the inventory application"),
  example({ words: "--locale es", does: "Fills Spanish catalogs with the inventory model" })
)

/**
 * Forward catalog commands to the inventory application.
 *
 * @category programs
 */
export const i18nCommand = Command.make("i18n").pipe(
  Command.withDescription("The inventory application's message catalogs"),
  example({ words: "fill --locale es", does: "Checks and fills the Spanish entries" }),
  Command.withSubcommands([fill])
)
