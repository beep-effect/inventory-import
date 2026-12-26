/**
 * What wakes the orchestrator: the sweep sent to the thread the role's record names, and the systemd user timer that
 * runs that send every half hour on the machine it is installed on.
 *
 * **Details**
 *
 * Must not break: a delivery goes only to the thread the record names for a generation that is held, neither released
 * nor lapsed, and it renews nothing; only the holder renews. A sweep that says what the last one said is not sent
 * while the holder's lease outlasts the next sweep. A lapsed lease is filled by a successor thread instead. The timer's files are built from the clone and the T3 CLI
 * alone, so the same clone always writes the same files.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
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
 * What t3 thread show --json says of a thread: its request count, and whether it is archived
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
      ),
      archived: S.Boolean.pipe(
        S.annotateKey({ description: "Whether the thread is archived; a CLI that does not say has it live" }),
        S.withDecodingDefaultKey(Effect.succeed(false)),
        S.withConstructorDefault(Effect.succeed(false))
      )
    }).pipe(S.annotateKey({ description: "The owner thread" }))
  }).pipe(
    $I.annotate("ThreadShow", {
      description: "What t3 thread show --json says of a thread: its request count, and whether it is archived"
    })
  )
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
    readonly thread: { readonly pendingRequestCount: number; readonly archived?: boolean }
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

/**
 * The last sweep sent to the role's holder: which generation and thread it went to, when, and what it said
 *
 * **Details**
 *
 * `said` is the sweep's lines without the instant it was read at, so two sweeps that found the same are equal.
 *
 * @see {@link SweptEntry.Encoded} for fields such as `generation` and `said`
 * @category models
 */
export class SweptEntry extends S.Opaque<SweptEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    generation: Generation.pipe(S.annotateKey({ description: "The generation it was sent to" })),
    threadId: SessionKey.pipe(S.annotateKey({ description: "The holder's T3 thread it was sent to" })),
    sentAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When it was sent" })),
    said: S.String.pipe(S.annotateKey({ description: "The sweep's lines, without the instant it was read at" }))
  }).pipe(
    $I.annotate("SweptEntry", {
      description:
        "The last sweep sent to the role's holder: which generation and thread it went to, when, and what it said"
    })
  )
) {
  static readonly FromJson = S.fromJsonString(SweptEntry).pipe(
    withStatics((codec) => ({ decodeOption: S.decodeOption(codec), encodeEffect: S.encodeEffect(codec) }))
  )
}

export declare namespace SweptEntry {
  /**
   * The encoded form accepted by the `SweptEntry` schema.
   *
   * @see {@link SweptEntry} for the schema that checks fields such as `generation` and `said`
   * @category models
   */
  export interface Encoded {
    readonly generation: number
    readonly threadId: string
    readonly sentAt: string
    readonly said: string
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
 * `Sent` when the T3 CLI took the message for the holder's thread; `Unchanged` when the sweep says what the last one
 * sent said and the lease outlasts the next sweep, so the holder is not woken; `NoHolder` when the record is empty; `Released`
 * and `Lapsed` when nobody holds the current generation; `NoThread` when the holder's record names no T3 thread;
 * `RecordUnread` when the record could not be read; `SendFailed` when the T3 CLI could not deliver it.
 *
 * @see {@link SweepDelivery.Encoded} for the cases tagged `Sent` and `NoHolder` among others
 * @category models
 */
export const SweepDelivery = S.TaggedUnion({
  Sent: { generation: generationKey, threadId: threadKey, machine: machineKey },
  Unchanged: {
    generation: generationKey,
    threadId: SessionKey.pipe(S.annotateKey({ description: "The T3 thread the last sweep was sent to" })),
    machine: machineKey,
    sentAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the last sweep was sent" }))
  },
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
    | {
        readonly _tag: "Unchanged"
        readonly generation: number
        readonly threadId: string
        readonly machine: string
        readonly sentAt: string
      }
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
 * `unrecorded` is why the sweep could not be recorded, present only when it was sent without a record; the delivery is
 * `Sent` all the same. `successor` is what became of filling the lease, present only when the delivery found it lapsed.
 *
 * @see {@link OrchestratorDelivery.Encoded} for fields such as `report` and `delivery`
 * @category models
 */
export class OrchestratorDelivery extends S.Opaque<OrchestratorDelivery, { readonly brand: unique symbol }>()(
  S.Struct({
    report: OrchestratorSweep,
    delivery: SweepDelivery,
    unrecorded: S.String.pipe(
      S.annotateKey({ description: "Why the record of a sweep that was sent could not be written" }),
      S.OptionFromOptionalKey
    ),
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
    readonly unrecorded?: string
    readonly successor?: SuccessorOutcome.Encoded
  }
}

/**
 * One of the orchestrator's two timers
 *
 * **Details**
 *
 * `sweep` sends the report to the role's holder every half hour, and `tell` sends the owners of open pull requests
 * their red jobs every minute.
 *
 * @see {@link TimerName.Encoded} for the accepted timer names
 * @category models
 */
// literal-case: the words of `orchestrator timer install --only`, which are the commands the timers run
export const TimerName = LiteralKit(["sweep", "tell"]).pipe(
  $I.annotate("TimerName", { description: "One of the orchestrator's two timers" })
)

export type TimerName = typeof TimerName.Type

export declare namespace TimerName {
  /**
   * The encoded form accepted by the `TimerName` schema.
   *
   * @see {@link TimerName} for the schema that checks the accepted timer names
   * @category models
   */
  export type Encoded = TimerName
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
