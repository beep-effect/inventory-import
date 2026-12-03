/**
 * Open Studio on a local inventory database.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example } from "../../Door.data.ts"
import { Migrations } from "./Migrations.service.ts"

/** Open Studio on loopback. */
export const studioCommand = Command.make(
  "studio",
  {
    target: Flag.Literals("target", ["dev", "vite"]).pipe(
      Flag.withDescription("The local Alchemy (dev) or plain Vite database"),
      Flag.withDefault("dev" as const)
    )
  },
  ({ target }) => Migrations.use((migrations) => migrations.studio(target))
).pipe(
  Command.provide(Migrations.layer),
  Command.withDescription("Open Studio on the local Alchemy or Vite SQLite database."),
  example({ words: "--target dev", does: "Opens the local Alchemy database on loopback" })
)
