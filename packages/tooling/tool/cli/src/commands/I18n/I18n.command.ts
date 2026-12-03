/**
 * Fill translations of the repository's checked-in message catalogs.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { RepoError } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { Repo } from "../../Repo.service.ts"

const fillSpanish = Effect.fn("I18n.fillSpanish")(function* (): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const run = yield* repo.run("bun", ["cli/src/bin.main.ts", "i18n", "fill", "--locale", "es"], {
    cwd: repo.join(repo.root, "apps/inventory")
  })
  if (run.code !== 0)
    return yield* RepoError.make({ path: "i18n fill", message: Str.isNonEmpty(run.stderr) ? run.stderr : run.stdout })
  yield* Console.log(Str.trim(run.stdout))
})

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

/** Forward catalog commands to the inventory application. */
export const i18nCommand = Command.make("i18n").pipe(
  Command.withDescription("Translations of the inventory application's messages"),
  example({ words: "fill --locale es", does: "Fills missing and stale Spanish messages" }),
  Command.withSubcommands([fill])
)
