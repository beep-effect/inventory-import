/**
 * Fresh observations for a requested probe.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Layer from "effect/Layer"

import type { ProbeResult } from "@inventory/knowledge-contract/values/ProbeResult.value"

import type { ProbeReaderShape } from "./ProbeReader.port.ts"
import { ProbeReader } from "./ProbeReader.port.ts"

/**
 * Supply ProbeReader from the host's fixtures.
 *
 * @category layers
 */
export const ProbeReaderMemory = (fixtures: ReadonlyArray<ProbeResult>) =>
  Layer.sync(ProbeReader, () => {
    const observe: ProbeReaderShape["observe"] = Effect.fn("ProbeReader.observe")((probe) =>
      Effect.succeed(A.findFirst(fixtures, (x) => Eq.equals(x.probe, probe)))
    )
    return ProbeReader.of({ observe })
  })
