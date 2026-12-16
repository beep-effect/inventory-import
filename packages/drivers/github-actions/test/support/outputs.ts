/**
 * An `ActionOutputs` test double that records every value it was asked to mask.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as Layer from "effect/Layer"

import type { ActionOutputsShape } from "@beep/github-actions/ActionOutputs"
import { ActionOutputs } from "@beep/github-actions/ActionOutputs"

/**
 * What {@link recordingOutputs} returns: the values masked so far, in call order, and the double as a service and as
 * a layer.
 *
 * @category models
 */
export interface RecordingOutputs {
  readonly masked: Array<string>
  readonly service: ActionOutputsShape
  readonly layer: Layer.Layer<ActionOutputs>
}

/**
 * An `ActionOutputs` whose `setSecret` appends each value to `masked`; every other member dies, as `makeTest`'s do.
 *
 * **Details**
 *
 * Unlike `ActionOutputs.recording`, which journals every member, a call to any member but `setSecret` fails the test,
 * so a suite that expects only masking notices an output it did not expect.
 *
 * @category constructors
 */
export const recordingOutputs = (): RecordingOutputs => {
  const masked: Array<string> = []
  const setSecret: ActionOutputsShape["setSecret"] = (value) =>
    Effect.sync(() => {
      masked.push(value)
    })
  return { masked, service: ActionOutputs.makeTest({ setSecret }), layer: ActionOutputs.layerTest({ setSecret }) }
}
