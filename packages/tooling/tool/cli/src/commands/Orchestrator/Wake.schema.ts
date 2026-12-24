/**
 * What wakes the orchestrator: the sweep sent to the thread the role's record names, and the systemd user timer that
 * runs that send every half hour on the machine it is installed on.
 *
 * **Details**
 *
 * Must not break: a delivery goes only to the thread the record names for a generation that is held, neither released
 * nor lapsed, and it renews nothing; only the holder renews. A lapsed lease is filled by a successor thread instead. The timer's files are built from the clone and the T3 CLI
 * alone, so the same clone always writes the same files.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { SessionKey } from "../Pr/Provenance.schema.ts"
import { Generation, MachineName, RoleHolder } from "./Role.schema.ts"
import { SuccessorOutcome } from "./Successor.schema.ts"
import { OrchestratorSweep } from "./Sweep.schema.ts"

/**
 * The systemd user service the timer starts.
 *
 * @category constants
 */
export const timerService = "beep-orchestrator-sweep.service"

/**
 * The systemd user timer that starts the sweep's service every half hour.
 *
 * @category constants
 */
export const timerUnit = "beep-orchestrator-sweep.timer"

/**
 * The request count from t3 thread show --json
 *
 * @see {@link ThreadShow.Encoded} for the thread fields the CLI prints.
 *
 * @category models
 */
export class ThreadShow extends S.Opaque<ThreadShow, { readonly brand: unique symbol }>()(
  S.Struct({
    thread: S.Struct({
      pendingRequestCount: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
        S.annotateKey({ description: "Requests waiting for the operator" })
      )
    }).pipe(S.annotateKey({ description: "The owner thread" }))
  }).pipe($I.annotate("ThreadShow", { description: "The request count from t3 thread show --json" }))
) {
  static readonly FromJson = S.fromJsonString(ThreadShow).pipe(
    withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
  )
}

export declare namespace ThreadShow {
  /**
   * `ThreadShow` on the wire.
   *
   * @see {@link ThreadShow} for the count it decodes to, a whole number of zero or more.
   *
   * @category models
   */
  export interface Encoded {
    readonly thread: { readonly pendingRequestCount: number }
  }
}

/**
 * One message for a T3 thread: the thread and the text
 *
 * @see {@link ThreadPost.Encoded} for the `threadId` and `message` fields
 * @category models
 */
export class ThreadPost extends S.Opaque<ThreadPost, { readonly brand: unique symbol }>()(
  S.Struct({
    threadId: SessionKey.pipe(S.annotateKey({ description: "The T3 thread the message goes to" })),
    message: S.String.pipe(S.annotateKey({ description: "The text the thread receives, as its next turn" }))
  }).pipe($I.annotate("ThreadPost", { description: "One message for a T3 thread: the thread and the text" }))
) {
  static readonly encodeEffect = S.encodeEffect(ThreadPost)
}

export declare namespace ThreadPost {
  /**
   * The encoded form accepted by the `ThreadPost` schema.
   *
   * @see {@link ThreadPost} for the schema that checks the `threadId` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly threadId: string
    readonly message: string
  }
}

/**
 * The holder a sweep is sent to: its generation, its thread and its machine
 *
 * @see {@link SweepTarget.Encoded} for fields such as `generation` and `threadId`
 * @category models
 */
export class SweepTarget extends S.Opaque<SweepTarget, { readonly brand: unique symbol }>()(
  S.Struct({
    generation: Generation.pipe(S.annotateKey({ description: "The generation the holder holds" })),
    threadId: SessionKey.pipe(S.annotateKey({ description: "The holder's T3 thread" })),
    machine: MachineName.pipe(S.annotateKey({ description: "The machine the holder runs on" }))
  }).pipe(
    $I.annotate("SweepTarget", {
      description: "The holder a sweep is sent to: its generation, its thread and its machine"
    })
  )
) {
  static readonly encodeEffect = S.encodeEffect(SweepTarget)
}

export declare namespace SweepTarget {
  /**
   * The encoded form accepted by the `SweepTarget` schema.
   *
   * @see {@link SweepTarget} for the schema that checks fields such as `generation` and `threadId`
   * @category models
   */
  export interface Encoded {
    readonly generation: number
    readonly threadId: string
    readonly machine: string
  }
}

const generationKey = Generation.pipe(S.annotateKey({ description: "The generation the record holds" }))
const threadKey = SessionKey.pipe(S.annotateKey({ description: "The T3 thread the sweep was sent to" }))
const machineKey = MachineName.pipe(S.annotateKey({ description: "The machine the thread runs on" }))
const saidKey = S.String.pipe(S.annotateKey({ description: "What the T3 CLI or git said, on one line" }))

/**
 * What became of one sweep's delivery to the role's holder
 *
 * **Details**
 *
 * `Sent` when the T3 CLI took the message for the holder's thread; `NoHolder` when the record is empty; `Released`
 * and `Lapsed` when nobody holds the current generation; `NoThread` when the holder's record names no T3 thread;
 * `RecordUnread` when the record could not be read; `SendFailed` when the T3 CLI could not deliver it.
 *
 * @see {@link SweepDelivery.Encoded} for the cases tagged `Sent` and `NoHolder` among others
 * @category models
 */
export const SweepDelivery = S.TaggedUnion({
  Sent: { generation: generationKey, threadId: threadKey, machine: machineKey },
  NoHolder: {},
  Released: { generation: generationKey, holder: RoleHolder },
  Lapsed: {
    generation: generationKey,
    holder: RoleHolder,
    lapsedAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the holder's lease lapsed" }))
  },
  NoThread: { generation: generationKey, holder: RoleHolder },
  RecordUnread: { said: saidKey },
  SendFailed: { generation: generationKey, threadId: threadKey, machine: machineKey, said: saidKey }
}).pipe($I.annotate("SweepDelivery", { description: "What became of one sweep's delivery to the role's holder" }))

export type SweepDelivery = typeof SweepDelivery.Type

export declare namespace SweepDelivery {
  /**
   * What became of one sweep's delivery, written out
   *
   * @see {@link SweepDelivery} for the schema that checks the cases tagged `Sent` and `NoHolder` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Sent"; readonly generation: number; readonly threadId: string; readonly machine: string }
    | { readonly _tag: "NoHolder" }
    | { readonly _tag: "Released"; readonly generation: number; readonly holder: RoleHolder.Encoded }
    | {
        readonly _tag: "Lapsed"
        readonly generation: number
        readonly holder: RoleHolder.Encoded
        readonly lapsedAt: string
      }
    | { readonly _tag: "NoThread"; readonly generation: number; readonly holder: RoleHolder.Encoded }
    | { readonly _tag: "RecordUnread"; readonly said: string }
    | {
        readonly _tag: "SendFailed"
        readonly generation: number
        readonly threadId: string
        readonly machine: string
        readonly said: string
      }
}

/**
 * One sweep and what became of its delivery to the role's holder
 *
 * **Details**
 *
 * `successor` is what became of filling the lease, present only when the delivery found it lapsed.
 *
 * @see {@link OrchestratorDelivery.Encoded} for fields such as `report` and `delivery`
 * @category models
 */
export class OrchestratorDelivery extends S.Opaque<OrchestratorDelivery, { readonly brand: unique symbol }>()(
  S.Struct({
    report: OrchestratorSweep,
    delivery: SweepDelivery,
    successor: S.OptionFromOptionalKey(SuccessorOutcome)
  }).pipe(
    $I.annotate("OrchestratorDelivery", {
      description: "One sweep and what became of its delivery to the role's holder"
    })
  )
) {
  static readonly encodeEffect = S.encodeEffect(OrchestratorDelivery)
}

export declare namespace OrchestratorDelivery {
  /**
   * The encoded form accepted by the `OrchestratorDelivery` schema.
   *
   * @see {@link OrchestratorDelivery} for the schema that checks fields such as `report` and `delivery`
   * @category models
   */
  export interface Encoded {
    readonly report: OrchestratorSweep.Encoded
    readonly delivery: SweepDelivery.Encoded
    readonly successor?: SuccessorOutcome.Encoded
  }
}

/**
 * What the sweep's timer is written from: the clone it runs in and the T3 CLI it sends with
 *
 * **Details**
 *
 * `root` is the clone's root, where `bun run beep` is run; `t3Cli` is `T3CODE_CLI_PATH` as the installing shell had
 * it, carried into the service so the send finds the CLI.
 *
 * @see {@link TimerSetting.Encoded} for the `root` and `t3Cli` fields
 * @category models
 */
export class TimerSetting extends S.Opaque<TimerSetting, { readonly brand: unique symbol }>()(
  S.Struct({
    root: S.NonEmptyString.pipe(S.annotateKey({ description: "The clone's root, where the sweep runs" })),
    t3Cli: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The T3 CLI the send runs, from T3CODE_CLI_PATH" }),
      S.OptionFromOptionalKey
    )
  }).pipe(
    $I.annotate("TimerSetting", {
      description: "What the sweep's timer is written from: the clone it runs in and the T3 CLI it sends with"
    })
  )
) {
  static readonly encodeEffect = S.encodeEffect(TimerSetting)
}

export declare namespace TimerSetting {
  /**
   * The encoded form accepted by the `TimerSetting` schema.
   *
   * @see {@link TimerSetting} for the schema that checks the `root` and `t3Cli` fields
   * @category models
   */
  export interface Encoded {
    readonly root: string
    readonly t3Cli?: string
  }
}

/**
 * One systemd user unit file of the sweep's timer: its name and its text
 *
 * @see {@link TimerUnitFile.Encoded} for the `name` and `text` fields
 * @category models
 */
export class TimerUnitFile extends S.Opaque<TimerUnitFile, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The unit's file name" })),
    text: S.String.pipe(S.annotateKey({ description: "The unit file's whole text" }))
  }).pipe(
    $I.annotate("TimerUnitFile", {
      description: "One systemd user unit file of the sweep's timer: its name and its text"
    })
  )
) {
  static readonly encodeEffect = S.encodeEffect(TimerUnitFile)
}

export declare namespace TimerUnitFile {
  /**
   * The encoded form accepted by the `TimerUnitFile` schema.
   *
   * @see {@link TimerUnitFile} for the schema that checks the `name` and `text` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly text: string
  }
}

/**
 * How a unit file on disk compares with the one install would write
 *
 * **Details**
 *
 * `Missing` when there is no file, `Matches` when its text is the same, `Differs` otherwise.
 *
 * @see {@link TimerFileState.Encoded} for the accepted timer file state values
 * @category models
 */
export const TimerFileState = LiteralKit(["Missing", "Matches", "Differs"]).pipe(
  $I.annotate("TimerFileState", { description: "How a unit file on disk compares with the one install would write" })
)

export type TimerFileState = typeof TimerFileState.Type

export declare namespace TimerFileState {
  /**
   * The encoded form accepted by the `TimerFileState` schema.
   *
   * @see {@link TimerFileState} for the schema that checks the accepted timer file state values
   * @category models
   */
  export type Encoded = TimerFileState
}
