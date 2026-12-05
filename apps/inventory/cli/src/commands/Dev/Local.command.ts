/**
 * Start the selected local application under its checkout's HTTPS origin.
 *
 * @packageDocumentation
 */
import * as Effect from "effect/Effect"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"

import { App } from "../../App.service.ts"
import { example } from "../../Door.data.ts"
import { localProxy } from "./LocalProxy.service.ts"

const service = Argument.Literals("service", [
  "inventory",
  "inventory-vite",
  "inventory-preview",
  "taxonomy",
  "taxonomy-preview"
]).pipe(Argument.withDescription("The app or local preview to serve"))

/** Route an app process and release its route when that process exits. */
export const localCommand = Command.make("local", { service }, ({ service }) =>
  Effect.gen(function* () {
    const app = yield* App
    const proxy = yield* localProxy
    const vite = yield* app.installed(".bin/vite")
    const root = app.file("..", "..")
    switch (service) {
      case "inventory":
        return yield* proxy.run(
          service,
          ["bun", "run", "--cwd", root, "alchemy", "dev", "packages/infra/src/InventoryLocal.stack.ts"],
          { ALCHEMY_TELEMETRY_DISABLED: "1" }
        )
      case "inventory-preview":
        return yield* proxy.run(service, ["bun", "cli/src/bin.main.ts", "build", "preview"])
      case "inventory-vite":
        return yield* proxy.run(service, [vite])
      case "taxonomy":
        return yield* proxy.run(service, [vite, app.file("..", "taxonomy")])
      case "taxonomy-preview":
        return yield* proxy.run(service, [vite, "preview", app.file("..", "taxonomy")])
    }
  })
).pipe(
  Command.withDescription("Serve a local app at its checkout’s named HTTPS origin"),
  example({ words: "inventory", does: "Starts Inventory's Alchemy stack behind Portless" })
)
