/**
 * `reason`, gate 9: the reasoner's runs on the real machine (`ReasonMachine.service.ts`). It prints what each run came
 * to, or the refusal, and fails when the gate fails: it never skips. A stop that is no refusal (a pin that does not
 * decode, no home folder for the cache) is printed too and fails the same way.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Command from "effect/cli/Command"

import { GateFailed, Machine, reason, refusalSentence } from "../Reason.service.ts"
import { machineLive } from "../ReasonMachine.service.ts"

const failed = GateFailed.make({ gate: "reason" })

const stoppedReason = (stopped: unknown): Effect.Effect<never, GateFailed> =>
  Console.error(`reason FAIL  gate 9, the reasoner stopped:\n${String(stopped)}`).pipe(
    Effect.andThen(Effect.fail(failed))
  )

/**
 * The gate run on this machine, its lines printed. The machine is built once, for the run.
 *
 * @category commands
 */
export const runReason = Effect.fn("ontology.runReason")(function* (): Effect.fn.Return<void, GateFailed, Machine> {
  return yield* reason().pipe(
    Effect.flatMap((lines) => Console.log(A.join(["reason OK  gate 9, the reasoner:", ...lines], "\n"))),
    Effect.catch((refusal) =>
      Effect.andThen(
        Console.error(`reason FAIL  gate 9, the reasoner:\n${refusalSentence(refusal)}`),
        Effect.fail(failed)
      )
    ),
    Effect.catchDefect(stoppedReason)
  )
})

/**
 * `reason`.
 *
 * @category commands
 */
export const reasonCommand = Command.make("reason", {}, () => runReason()).pipe(
  Command.withDescription("Gate 9: run the reasoner on the generated ontology and each fixture, with the pinned ROBOT"),
  Command.provide(
    machineLive.pipe(
      // A machine that cannot be built for a reason of the gate's (the pin, no cache folder) is a refusal, said as one.
      Layer.catch((refusal) =>
        Layer.effect(
          Machine,
          Console.error(`reason FAIL  gate 9, the reasoner:\n${refusalSentence(refusal)}`).pipe(
            Effect.andThen(Effect.fail(failed))
          )
        )
      ),
      Layer.catchCause((cause) =>
        Layer.effect(Machine, Effect.failCause(cause).pipe(Effect.catchDefect(stoppedReason)))
      )
    )
  )
)
