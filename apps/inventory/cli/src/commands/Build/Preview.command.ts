/**
 * Serve the checked production build on localhost:4173. Alchemy starts the model and site Workers together on its
 * local providers. Vite fronts the site's actual address with the preview's compression and WebSocket proxy.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as Command from "effect/cli/Command"

import { App } from "../../App.service.ts"
import { ToolExited } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { catalogOrigin } from "../Journey/Journey.rules.ts"
import { waitForServer } from "../Journey/Journey.service.ts"

const preview = Effect.gen(function* () {
  const app = yield* App
  const port = yield* Config.Port("PORT").pipe(Config.withDefault(4173))
  const stack = yield* app.running({
    command: "bun",
    args: ["run", "--cwd", app.file("..", ".."), "alchemy", "dev", "packages/infra/src/InventoryPreview.stack.ts"],
    env: { ALCHEMY_TELEMETRY_DISABLED: "1", FORCE_COLOR: "0", NO_COLOR: "1" }
  })
  const origin = yield* waitForServer({ server: stack, port: 4174, originFrom: catalogOrigin })
  const vite = yield* app.installed(".bin/vite")
  const code = yield* app
    .attach({
      command: vite,
      args: ["preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort"],
      env: R.singleton("INVENTORY_PREVIEW_ORIGIN", origin)
    })
    .pipe(Effect.raceFirst(stack.exited.pipe(Effect.flatMap((code) => ToolExited.make({ tool: "alchemy", code })))))
  if (code !== 0) return yield* ToolExited.make({ tool: "vite preview", code })
}).pipe(Effect.scoped)

/**
 * Run the production build locally with its model service.
 *
 * @category commands
 */
export const previewCommand = Command.make("preview", {}, () => preview).pipe(
  Command.withDescription(
    "Serve the built site and its model Worker on local Alchemy providers, with the site at localhost:4173"
  ),
  example({ does: "Serves a production build after its identity check" })
)
