/**
 * Fill translations of the repository's checked-in message catalogs.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example } from "../../Door.data.ts"
import { fillSpanish } from "./Fill.task.ts"

const fill = Command.make(
  "fill",
  {
    locale: Flag.ChoiceWithValue("locale", [["es", "es"]]).pipe(Flag.withDescription("Language of the entries to fill"))
  },
  () => fillSpanish()
).pipe(
  Command.withDescription(
    "Fill missing or stale Spanish catalog entries and check their message variables and approved vocabulary"
  ),
  example({ words: "--locale es", does: "Fills Spanish entries through the configured model" })
)

export const i18nCommand = Command.make("i18n").pipe(
  Command.withDescription("Translations of the inventory application's messages"),
  example({ words: "fill --locale es", does: "Fills missing and stale Spanish messages" }),
  Command.withSubcommands([fill])
)
