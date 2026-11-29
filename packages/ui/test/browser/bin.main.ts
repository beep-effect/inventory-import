/**
 * The UI package's local tooling.
 *
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as Effect from "effect/Effect"
import * as Command from "effect/cli/Command"
import { testBrowserCommand } from "./TestBrowser.command.ts"

const ui = Command.make("inventory-ui").pipe(Command.withSubcommands([testBrowserCommand]))

Command.run(ui, { version: "0.0.0" }).pipe(Effect.provide(BunServices.layer), BunRuntime.runMain)
