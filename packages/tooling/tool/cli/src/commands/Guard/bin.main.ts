/**
 * The private guard entrypoint. The supervisor handles stop signals itself so it can keep its process group anchored
 * through the grace period.
 *
 * @packageDocumentation
 */

import * as Process from "node:process"

import * as BunServices from "@effect/platform-bun/BunServices"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Runtime from "effect/Runtime"
import * as S from "effect/Schema"

import { RepoError } from "../../Cli.errors.ts"
import { ProcessSignals } from "../Check/ProcessSignals.service.ts"
import { ProcessTable } from "../Check/ProcessTable.service.ts"
import { SupervisorOrder } from "./Supervisor.schema.ts"
import { supervise } from "./Supervisor.task.ts"

const args = A.drop(Process.argv, 2)
const services = Layer.merge(ProcessSignals.layer, ProcessTable.layer).pipe(Layer.provideMerge(BunServices.layer))
const runSupervisor = Runtime.makeRunMain(({ fiber, teardown }) => {
  fiber.addObserver((exit) => teardown(exit, (code) => Process.exit(code)))
})

const run = Effect.gen(function* () {
  const encoded = A.head(args)
  const command = A.get(args, 1)
  if (O.isNone(encoded) || O.isNone(command))
    return yield* RepoError.make({ path: "run guard", message: "The supervisor did not receive its launch request." })
  const order = yield* S.decodeEffect(S.fromJsonString(SupervisorOrder))(encoded.value)
  yield* supervise({ order, command: command.value, args: A.drop(args, 2) })
})

Layer.build(services).pipe(
  Effect.flatMap((context) => Effect.provideContext(run, context)),
  Effect.scoped,
  runSupervisor
)
