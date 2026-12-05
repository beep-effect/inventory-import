/**
 * Keep the local Alchemy stack on its Portless listener while the checkout turns telemetry on or off.
 *
 * @packageDocumentation
 */

import type * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Schedule from "effect/Schedule"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Command from "effect/cli/Command"

import { App } from "../../App.service.ts"
import type { CommandFailed, ToolUnstarted } from "../../Cli.errors.ts"
import { ToolExited } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { bindingChangedExit, telemetryBinding } from "../Telemetry/TelemetryBinding.service.ts"
import { localProxy } from "./LocalProxy.service.ts"

type StackError = Config.ConfigError | CommandFailed | PlatformError.PlatformError | ToolUnstarted | ToolExited

const stack = Effect.fn("dev.stack")(function* (): Effect.fn.Return<
  void,
  StackError,
  App | FileSystem.FileSystem | Path.Path
> {
  const app = yield* App
  const binding = yield* telemetryBinding
  const generation = Effect.fn("dev.stack.generation")(function* (): Effect.fn.Return<
    boolean,
    StackError,
    Scope.Scope | App | Path.Path | FileSystem.FileSystem
  > {
    const port = yield* binding.read
    const args = ["run", "--cwd", app.file("..", ".."), "alchemy", "dev", "packages/infra/src/InventoryLocal.stack.ts"]
    const proxy = yield* localProxy
    const tool = O.isSome(port)
      ? binding.withLease({ port: port.value, project: proxy.name("inventory-telemetry"), command: "bun", args })
      : { command: "bun", args }
    const process = yield* app.running({
      ...tool,
      env: {
        ALCHEMY_TELEMETRY_DISABLED: "1",
        INVENTORY_MANAGED_OTLP_PORT: String(O.getOrElse(port, () => 0))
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
        code === 0 || (O.isSome(port) && code === bindingChangedExit)
          ? Effect.succeed(code === bindingChangedExit)
          : Effect.fail(ToolExited.make({ tool: "alchemy", code }))
      ),
      Effect.raceFirst(changed)
    )
  }, Effect.scoped)
  yield* generation().pipe(Effect.repeat({ while: (restart) => restart }))
})

/** Start the two local Workers and reload their bindings when the checkout's collector changes. */
export const stackCommand = Command.make("stack", {}, () => stack()).pipe(
  Command.withDescription("Run the local Inventory Workers with this checkout's current telemetry binding"),
  example({ does: "Starts the local stack on the listener the dev command assigned" })
)
