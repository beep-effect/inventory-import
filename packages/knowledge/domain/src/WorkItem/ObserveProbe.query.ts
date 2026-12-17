/**
 * Observe a probe a checked caller asks to have checked, now.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { Probe } from "@inventory/knowledge-contract/values/Probe.value"
import { ProbeResult } from "@inventory/knowledge-contract/values/ProbeResult.value"

import { $I } from "../internal/identity.ts"
import { ProbeReader } from "./ProbeReader.port.ts"

/**
 * Observe a probe a checked caller asks to have checked, now.
 *
 * **When to use**
 *
 * Only from the server Api: the site's Propose and Accept routes observe every probe before they send a command.
 *
 * **Details**
 *
 * The read declares no session: no page reaches the server Api. The answer carries no observation when the reader
 * cannot observe the probe at all, and the route refuses the command with that reason.
 *
 * @category models
 */
export class ObserveProbe extends Domain.Query(
  "ObserveProbe",
  {
    input: {
      probe: Probe.annotateKey({ description: "Check to observe." })
    },
    success: S.Struct({
      observed: ProbeResult.annotateKey({ description: "What the check found, when it could be observed." }).pipe(
        S.OptionFromOptionalKey
      )
    })
  },
  $I.named("ObserveProbe", { description: "Observe a probe a checked caller asks to have checked, now." })
) {}

/**
 * Serve ObserveProbe on the host's `ProbeReader`.
 *
 * @category layers
 */
export const ObserveProbeLive = ObserveProbe.toLayer(
  Effect.gen(function* () {
    const reader = yield* ProbeReader
    return Effect.fn("ObserveProbe.read")(function* (input): Effect.fn.Return<
      Domain.Query.ResultOf<typeof ObserveProbe>
    > {
      const observed = yield* reader.observe(input.probe)
      return { observed }
    })
  })
)
