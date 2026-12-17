/**
 * Fresh observations for a requested probe.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"

import type { Probe } from "@inventory/knowledge-contract/values/Probe.value"
import type { ProbeResult } from "@inventory/knowledge-contract/values/ProbeResult.value"

import { $I } from "../internal/identity.ts"

/**
 * Fresh observations for a requested probe.
 *
 * **Details**
 *
 * A probe whose source could not be reached is observed as `NotChecked`, never as a failure: the recheck raises nothing
 * on it, and the screen says "Could not check".
 *
 * @category services
 */
export interface ProbeReaderShape {
  readonly observe: (probe: Probe) => Effect.Effect<O.Option<ProbeResult>>
}

/**
 * Fresh observations for a requested probe.
 *
 * @category services
 */
export class ProbeReader extends Context.Service<ProbeReader, ProbeReaderShape>()($I.id("ProbeReader")) {}
