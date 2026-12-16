/**
 * The one sender of signals to processes other than this one: to one process by its pid, or to every process of one
 * group. It decides nothing; what may be signalled is proved by its caller on a fresh read of `/proc` right before.
 *
 * @packageDocumentation
 */

import * as Process from "node:process"

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import { $I } from "../../internal/identity.ts"
import type { ProcessSignal } from "./ProcessTable.schema.ts"

/**
 * What a guard asks of the kernel: a signal sent, and whether it was taken.
 *
 * @category services
 */
export interface ProcessSignalsShape {
  /** Sends `signal` to one process; false when the kernel refused it (gone, or not ours). */
  readonly toProcess: (input: { readonly pid: number; readonly signal: ProcessSignal }) => Effect.Effect<boolean>
  /** Sends `signal` to every process of one group; false when the kernel refused it. */
  readonly toGroup: (input: { readonly group: number; readonly signal: ProcessSignal }) => Effect.Effect<boolean>
}

/** `kill(2)` of `target` (a pid, or a group as its negative), its refusal read as false. */
const killed = (input: { readonly target: number; readonly signal: ProcessSignal }): Effect.Effect<boolean> =>
  Effect.try({ try: () => Process.kill(input.target, input.signal), catch: () => "refused" as const }).pipe(
    Effect.orElseSucceed(() => false)
  )

/**
 * The sender of signals to other processes.
 *
 * @category services
 */
export class ProcessSignals extends Context.Service<ProcessSignals, ProcessSignalsShape>()($I.id("ProcessSignals")) {
  /**
   * The real kernel: `kill(pid)` for one process, `kill(-group)` for a group.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<ProcessSignals> = Layer.sync(ProcessSignals, () => {
    const toProcess: ProcessSignalsShape["toProcess"] = (input) => killed({ target: input.pid, signal: input.signal })
    const toGroup: ProcessSignalsShape["toGroup"] = (input) => killed({ target: -input.group, signal: input.signal })
    return ProcessSignals.of({ toProcess, toGroup })
  })
}
