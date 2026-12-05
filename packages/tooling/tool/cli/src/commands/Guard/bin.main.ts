/**
 * The private guard entrypoint. The supervisor handles stop signals itself so it can keep its process group anchored
 * through the grace period. The legacy per-child observer uses the normal runtime interrupt handling.
 *
 * @packageDocumentation
 */

import * as Process from "node:process"

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Runtime from "effect/Runtime"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"

import { RepoError } from "../../Cli.errors.ts"
import { ProcessSignals } from "../Check/ProcessSignals.service.ts"
import { ProcessTable } from "../Check/ProcessTable.service.ts"
import { guardCommand } from "./Guard.command.ts"
import { SupervisorOrder } from "./Supervisor.schema.ts"
import { supervise } from "./Supervisor.task.ts"

const args = A.drop(Process.argv, 2)
const services = Layer.merge(ProcessSignals.layer, ProcessTable.layer).pipe(Layer.provideMerge(BunServices.layer))
const runSupervisor = Runtime.makeRunMain(({ fiber, teardown }) => {
  fiber.addObserver((exit) => teardown(exit, (code) => Process.exit(code)))
})

if (O.contains(A.head(args), "guard")) {
  Command.runWith(Command.make("beep").pipe(Command.withSubcommands([guardCommand])), { version: "0.0.0" })(args).pipe(
    Effect.provide(services),
    BunRuntime.runMain
  )
} else {
  Effect.gen(function* () {
    const encoded = A.head(args)
    const command = A.get(args, 1)
    if (O.isNone(encoded) || O.isNone(command))
      return yield* RepoError.make({ path: "run guard", message: "The supervisor did not receive its launch request." })
    const order = yield* S.decodeEffect(SupervisorOrder)(encoded.value)
    yield* supervise({ order, command: command.value, args: A.drop(args, 2) })
  }).pipe(Effect.scoped, Effect.provide(services), runSupervisor)
}
