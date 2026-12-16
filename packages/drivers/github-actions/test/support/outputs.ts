/**
 * An `ActionOutputs` test double that records every value it was asked to mask.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"

import type { ActionOutputsShape } from "@beep/github-actions/ActionOutputs"
import { ActionOutputs } from "@beep/github-actions/ActionOutputs"

/**
 * What {@link recordingOutputs} returns: the values masked so far, in call order, and the double as a service and as
 * a layer.
 *
 * @category models
 */
export interface RecordingOutputs {
  readonly masked: ReadonlyArray<string>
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
  const masked = MutableRef.make<ReadonlyArray<string>>([])
  const setSecret: ActionOutputsShape["setSecret"] = (value) =>
    Effect.sync(() => {
      MutableRef.update(masked, A.append(value))
    })
  return {
    get masked(): ReadonlyArray<string> {
      return MutableRef.get(masked)
    },
    service: ActionOutputs.makeTest({ setSecret }),
    layer: ActionOutputs.layerTest({ setSecret })
  }
}
