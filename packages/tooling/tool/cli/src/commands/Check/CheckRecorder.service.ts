/**
 * The recorder of check runs: it runs a check as one recorded run, writing `Started` and `Ended` lines to the host's
 * records file (`~/.cache/beep/check-records/<host>.ndjson`), with a meter window open between them, and reads the
 * lines back for `check history`.
 *
 * **Details**
 *
 * The one thing not to break: recording never changes the check. Its value, failure, interruption, exit code and
 * output are what they would be without it; a record that cannot be written is said in one sentence on standard error
 * and passed over. On GitHub's runner it records nothing and starts no sampler, decided in one place.
 *
 * The contract only: the layers are declared here and built with the recorder's implementation.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Path from "effect/Path"

import type { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import type { CheckRecordLine, RecordId, RunStart, TurboNote } from "./CheckRecord.schema.ts"
import type { HostBudget } from "./HostBudget.service.ts"
import type { ProcessMeter } from "./ProcessMeter.service.ts"
import type { ProcessTable } from "./ProcessTable.service.ts"

/**
 * The run being recorded in this fiber, which the check runner tells of each turbo run it makes.
 *
 * @category models
 */
export interface Recording {
  /** The run's id, which its two lines share. */
  readonly id: RecordId
  /** Adds one turbo run to the run's `Ended` line. */
  readonly note: (note: TurboNote) => Effect.Effect<void>
}

/**
 * The run being recorded in this fiber, none outside a recorded run. A reference, so a reader of it (the check runner)
 * asks for no service and a test that records nothing provides nothing.
 *
 * @category services
 */
export const CurrentRecording = Context.Reference<O.Option<Recording>>($I.id("CurrentRecording"), {
  defaultValue: O.none
})

/**
 * What a command asks of the recorder.
 *
 * @category services
 */
export interface CheckRecorderShape {
  /**
   * Runs `self` as one recorded run, unchanged in value, failure and interruption: appends `Started`, opens a meter
   * window, provides `CurrentRecording`, then appends `Ended` with how it ended and prints one line. It records
   * nothing, and `self` runs as it is, on GitHub's runner, when `BEEP_CHECK_RECORDED_BY` names a recording already
   * measuring this tree, or when `BEEP_CHECK_RECORD` is `0`.
   */
  readonly recorded: {
    (start: RunStart): <A, E, R>(self: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
    <A, E, R>(self: Effect.Effect<A, E, R>, start: RunStart): Effect.Effect<A, E, R>
  }
  /** Every line of this host's file and its archives, oldest first, how many could not be read, and the file. */
  readonly lines: Effect.Effect<{
    readonly lines: ReadonlyArray<CheckRecordLine>
    readonly unread: number
    readonly file: string
  }>
}

/**
 * Records check runs on the host they run on.
 *
 * @category services
 */
export class CheckRecorder extends Context.Service<CheckRecorder, CheckRecorderShape>()($I.id("CheckRecorder")) {
  /**
   * The real host: `$HOME/.cache/beep/check-records/<hostname>.ndjson`.
   *
   * @category layers
   */
  declare static readonly layer: Layer.Layer<
    CheckRecorder,
    never,
    FileSystem.FileSystem | Path.Path | Repo | HostBudget | ProcessMeter | ProcessTable
  >

  /**
   * Records into `folder` and nowhere else, under a fixed host name and file limit: for a test.
   *
   * @category layers
   */
  declare static readonly layerAt: (input: {
    readonly folder: string
    readonly host: string
  }) => Layer.Layer<
    CheckRecorder,
    never,
    FileSystem.FileSystem | Path.Path | Repo | HostBudget | ProcessMeter | ProcessTable
  >
}
