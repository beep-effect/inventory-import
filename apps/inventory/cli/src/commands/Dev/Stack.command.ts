/**
 * Keep the local Alchemy stack on its Portless listener while the checkout turns telemetry on or off.
 *
 * @packageDocumentation
 */
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"
import * as Stream from "effect/Stream"
import * as Command from "effect/cli/Command"

import { App } from "../../App.service.ts"
import { ToolExited } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { telemetryBinding } from "../Telemetry/TelemetryBinding.service.ts"

const stack = Effect.gen(function* () {
  const app = yield* App
  const binding = yield* telemetryBinding
  const generation = Effect.gen(function* () {
    const port = yield* binding.read
    const process = yield* app.running({
      command: "bun",
      args: ["run", "--cwd", app.file("..", ".."), "alchemy", "dev", "packages/infra/src/InventoryLocal.stack.ts"],
      env: {
        ALCHEMY_TELEMETRY_DISABLED: "1",
        ...O.match(port, { onNone: () => ({}), onSome: (value) => ({ INVENTORY_MANAGED_OTLP_PORT: String(value) }) })
      }
    })
    yield* process.said.pipe(Stream.runForEach(app.writeErr), Effect.forkScoped)
    const changed = binding.read.pipe(
      Effect.repeat({
        schedule: Schedule.spaced("1 second"),
        until: (next) => O.getOrUndefined(next) !== O.getOrUndefined(port)
      }),
      Effect.as(true)
    )
    return yield* process.exited.pipe(
      Effect.flatMap((code) =>
        code === 0 ? Effect.succeed(false) : Effect.fail(ToolExited.make({ tool: "alchemy", code }))
      ),
      Effect.raceFirst(changed)
    )
  }).pipe(Effect.scoped)
  yield* generation.pipe(Effect.repeat({ while: (restart) => restart }))
})

/** Start the two local Workers and reload their bindings when the checkout's collector changes. */
export const stackCommand = Command.make("stack", {}, () => stack).pipe(
  Command.withDescription("Run the local Inventory Workers with this checkout's current telemetry binding"),
  example({ does: "Starts the local stack on the listener the dev command assigned" })
)
