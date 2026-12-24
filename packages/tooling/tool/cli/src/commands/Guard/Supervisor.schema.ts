/**
 * The private launch request and outcome carried between the CLI and its detached supervisor.
 *
 * @packageDocumentation
 */

import * as Os from "node:os"

import * as Data from "effect/Data"
import * as Duration from "effect/Duration"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import type { ProcessIdentity, StopSignal } from "../Check/ProcessTable.schema.ts"
import { GuardOrder } from "./RunGuard.schema.ts"

const SupervisorGrace = GuardOrder.fields.grace
  .check(
    S.makeFilter(
      (grace) => {
        const millis = Duration.toMillis(grace)
        return Number.isSafeInteger(millis) && millis >= 0 && Duration.equals(grace, Duration.millis(millis))
      },
      { expected: "a nonnegative grace period in whole milliseconds" }
    )
  )
  .pipe(withStatics((schema) => ({ is: S.is(schema) })))

/**
 * The owner, launcher and shutdown settings for a run
 *
 * **Details**
 *
 * The CLI sends this request when it starts the supervisor.
 *
 * @see {@link SupervisorOrder.Encoded} for fields such as `owner` and `launcher`
 * @see {@link GuardOrder} for the order passed to the guard
 * @category models
 */
export class SupervisorOrder extends S.Opaque<SupervisorOrder, { readonly brand: unique symbol }>()(
  S.Struct({
    owner: GuardOrder.fields.owner,
    launcher: GuardOrder.fields.launcher,
    signal: GuardOrder.fields.signal,
    grace: SupervisorGrace
  }).pipe($I.annotate("SupervisorOrder", { description: "The owner, launcher and shutdown settings for a run" }))
) {
  static readonly Grace = SupervisorGrace
  static readonly FromJson = S.fromJsonString(SupervisorOrder).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace SupervisorOrder {
  /**
   * The supervisor's encoded launch request.
   *
   * @see {@link SupervisorOrder} for the schema that checks fields such as `owner` and `launcher`
   * @category models
   */
  export interface Encoded {
    readonly owner: ProcessIdentity.Encoded
    readonly launcher?: ProcessIdentity.Encoded
    readonly signal: StopSignal.Encoded
    readonly grace: number
  }
}

/**
 * The work's exit code or signal
 *
 * **Details**
 *
 * The supervisor writes the outcome to its private status pipe.
 *
 * @see {@link WorkStatus.Encoded} for the work status supplied as a string
 * @category models
 */
// literal-case: the host's signal names
export const WorkStatus = S.fromJsonString(S.Union([S.Int, S.Literals(R.keys(Os.constants.signals))])).pipe(
  $I.annotate("WorkStatus", { description: "The work's exit code or signal" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeOption: S.decodeOption(schema),
    encodeUnknownEffect: S.encodeUnknownEffect(schema),
    exitStatus: (status: number | keyof typeof Os.constants.signals): ChildProcessSpawner.ExitStatus =>
      P.isNumber(status) ? Exited({ code: ChildProcessSpawner.ExitCode(status) }) : Signaled({ signal: status })
  }))
)

export type WorkStatus = typeof WorkStatus.Type

export declare namespace WorkStatus {
  /**
   * The work's exit status as a JSON line.
   *
   * @see {@link WorkStatus} for the schema that checks the work status supplied as a string
   * @category models
   */
  export type Encoded = string
}

const { Exited, Signaled } = Data.taggedEnum<ChildProcessSpawner.ExitStatus>()
