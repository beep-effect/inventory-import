/**
 * The private launch request and outcome carried between the CLI and its detached supervisor.
 *
 * @packageDocumentation
 */

import * as Os from "node:os"

import * as Data from "effect/Data"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { $I } from "../../internal/identity.ts"
import { GuardOrder } from "./RunGuard.schema.ts"

/**
 * The owner, its launcher and the shutdown settings sent when the supervisor is started.
 *
 * @category models
 */
export class SupervisorOrder extends S.Opaque<SupervisorOrder, { readonly brand: unique symbol }>()(
  S.fromJsonString(
    S.Struct({
      owner: GuardOrder.fields.owner,
      launcher: GuardOrder.fields.launcher,
      signal: GuardOrder.fields.signal,
      grace: GuardOrder.fields.grace
    })
  ).pipe($I.annotate("SupervisorOrder", { description: "The owner, launcher and shutdown settings for a run" }))
) {}

export declare namespace SupervisorOrder {
  /**
   * The supervisor's encoded launch request.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * The work's exit code or signal, on the supervisor's private status pipe.
 *
 * @category models
 */
// literal-case: the host's signal names
export const WorkStatus = S.fromJsonString(S.Union([S.Int, S.Literals(R.keys(Os.constants.signals))])).pipe(
  $I.annotate("WorkStatus", { description: "The work's exit code or signal" })
)

export type WorkStatus = typeof WorkStatus.Type

export declare namespace WorkStatus {
  /**
   * The work's exit status as a JSON line.
   *
   * @category models
   */
  export type Encoded = string
}

const Exited = Data.tagged<Extract<ChildProcessSpawner.ExitStatus, { readonly _tag: "Exited" }>>("Exited")
const Signaled = Data.tagged<Extract<ChildProcessSpawner.ExitStatus, { readonly _tag: "Signaled" }>>("Signaled")

/**
 * The child-process exit status read from the supervisor's private pipe.
 *
 * @category converting
 */
export const workExitStatus = (status: WorkStatus): ChildProcessSpawner.ExitStatus =>
  P.isNumber(status) ? Exited({ code: ChildProcessSpawner.ExitCode(status) }) : Signaled({ signal: status })
