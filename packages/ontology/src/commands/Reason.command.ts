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

import { GateFailed, reason, refusalSentence } from "../Reason.service.ts"
import { machineLive } from "../ReasonMachine.service.ts"

const failed = GateFailed.make({ gate: "reason" })

/**
 * The gate run on this machine, its lines printed. The machine is built once, for the run.
 *
 * @category commands
 */
export const runReason = Effect.fn("ontology.runReason")(function* (): Effect.fn.Return<void, GateFailed> {
  return yield* Layer.build(machineLive).pipe(
    Effect.flatMap((context) => reason().pipe(Effect.provideContext(context))),
    Effect.scoped,
    Effect.flatMap((lines) => Console.log(A.join(["reason OK  gate 9, the reasoner:", ...lines], "\n"))),
    Effect.catch((refusal) =>
      Effect.andThen(
        Console.error(`reason FAIL  gate 9, the reasoner:\n${refusalSentence(refusal)}`),
        Effect.fail(failed)
      )
    ),
    Effect.catchDefect((stopped) =>
      Effect.andThen(
        Console.error(`reason FAIL  gate 9, the reasoner stopped:\n${String(stopped)}`),
        Effect.fail(failed)
      )
    )
  )
})

/**
 * `reason`.
 *
 * @category commands
 */
export const reasonCommand = Command.make("reason", {}, () => runReason()).pipe(
  Command.withDescription("Gate 9: run the reasoner on the generated ontology and each fixture, with the pinned ROBOT")
)
