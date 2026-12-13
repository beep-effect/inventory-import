/**
 * What fills a lapsed lease: the T3 thread the sweep's delivery starts to take the role over, the account it starts
 * on, and what became of the start.
 *
 * **Details**
 *
 * Must not break: one successor at a time. The start is a row in the register written before the thread is started,
 * so of two timers that find the same lapse only the one whose write lands starts a thread. Nothing here holds an
 * environment id, a host address or a token: the row and the message carry thread ids and machine names only.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { SessionKey } from "../Pr/Provenance.schema.ts"
import { Generation, MachineName, RegisterAddress, RegisterUnitId } from "./Role.schema.ts"

/**
 * A T3 Code provider instance's id, as `t3 thread start --provider` takes it
 *
 * @category models
 */
export const ProviderInstance = S.String.check(S.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/)).pipe(
  $I.annotate("ProviderInstance", {
    description: "A T3 Code provider instance's id, as `t3 thread start --provider` takes it"
  })
)

export type ProviderInstance = typeof ProviderInstance.Type

export declare namespace ProviderInstance {
  /**
   * The encoded form accepted by the `ProviderInstance` schema.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * A model's slug, as `t3 thread start --model` takes it
 *
 * @category models
 */
export const ModelSlug = S.String.check(S.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/)).pipe(
  $I.annotate("ModelSlug", { description: "A model's slug, as `t3 thread start --model` takes it" })
)

export type ModelSlug = typeof ModelSlug.Type

export declare namespace ModelSlug {
  /**
   * The encoded form accepted by the `ModelSlug` schema.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * The account a successor starts on when none is named: the first Claude plan, which the account pool prefers first.
 * A spent account is not a reason to name another: T3 Code moves a thread off a spent account by itself.
 *
 * @category constants
 */
export const defaultSuccessorProvider: ProviderInstance = "claude_gmail"

/**
 * The model a successor runs when none is named: the one the account pool names for Claude plans.
 *
 * @category constants
 */
export const defaultSuccessorModel: ModelSlug = "claude-opus-5-5"

/**
 * One T3 thread to start in this clone: its title, its first message, and the account and model it runs on
 *
 * @category models
 */
export class ThreadOpening extends S.Opaque<ThreadOpening, { readonly brand: unique symbol }>()(
  S.Struct({
    title: S.NonEmptyString.pipe(S.annotateKey({ description: "The thread's title" })),
    message: S.NonEmptyString.pipe(S.annotateKey({ description: "The thread's first message" })),
    provider: ProviderInstance.pipe(S.annotateKey({ description: "The provider instance the thread runs on" })),
    model: ModelSlug.pipe(S.annotateKey({ description: "The model the thread runs" }))
  }).pipe(
    $I.annotate("ThreadOpening", {
      description:
        "One T3 thread to start in this clone: its title, its first message, and the account and model it runs on"
    })
  )
) {}

export declare namespace ThreadOpening {
  /**
   * The encoded form accepted by the `ThreadOpening` schema.
   *
   * @category models
   */
  export interface Encoded {
    readonly title: string
    readonly message: string
    readonly provider: string
    readonly model: string
  }
}

/**
 * The account and model a successor thread is started on
 *
 * @category models
 */
export class SuccessorAccount extends S.Opaque<SuccessorAccount, { readonly brand: unique symbol }>()(
  S.Struct({
    provider: ProviderInstance.pipe(S.annotateKey({ description: "The provider instance the successor runs on" })),
    model: ModelSlug.pipe(S.annotateKey({ description: "The model the successor runs" }))
  }).pipe($I.annotate("SuccessorAccount", { description: "The account and model a successor thread is started on" }))
) {}

export declare namespace SuccessorAccount {
  /**
   * The encoded form accepted by the `SuccessorAccount` schema.
   *
   * @category models
   */
  export interface Encoded {
    readonly provider: string
    readonly model: string
  }
}

const generationKey = Generation.pipe(S.annotateKey({ description: "The generation the successor is to claim" }))
const threadKey = SessionKey.pipe(S.annotateKey({ description: "The successor's T3 thread" }))
const unitKey = RegisterUnitId.pipe(S.annotateKey({ description: "The successor's row in the register" }))
const saidKey = S.String.pipe(S.annotateKey({ description: "What the T3 CLI or git said, on one line" }))

/**
 * What became of filling a lapsed lease
 *
 * **Details**
 *
 * `Started` when a thread was started and its row names it; `StartedUnrecorded` when the thread was started but its
 * row still says pending; `Waiting` when a successor started less than one sweep ago; `NoLongerLapsed` when the record
 * was claimed or released before the row was written; `Raced` when another session wrote the record first;
 * `RecordFailed` when the record could not be read or written; `StartFailed` when the T3 CLI could not start it.
 *
 * @category models
 */
export const SuccessorOutcome = S.TaggedUnion({
  Started: { generation: generationKey, threadId: threadKey, machine: MachineName, unit: unitKey },
  StartedUnrecorded: { generation: generationKey, threadId: threadKey, unit: unitKey, said: saidKey },
  Waiting: {
    generation: generationKey,
    unit: unitKey,
    address: RegisterAddress.pipe(S.annotateKey({ description: "Where the successor is reached, or pending" })),
    startedAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the successor's row was last written" }))
  },
  NoLongerLapsed: {},
  Raced: { generation: generationKey },
  RecordFailed: { said: saidKey },
  StartFailed: { generation: generationKey, unit: unitKey, said: saidKey }
}).pipe($I.annotate("SuccessorOutcome", { description: "What became of filling a lapsed lease" }))

export type SuccessorOutcome = typeof SuccessorOutcome.Type

export declare namespace SuccessorOutcome {
  /**
   * What became of filling a lapsed lease, written out
   *
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "Started"
        readonly generation: number
        readonly threadId: string
        readonly machine: string
        readonly unit: string
      }
    | {
        readonly _tag: "StartedUnrecorded"
        readonly generation: number
        readonly threadId: string
        readonly unit: string
        readonly said: string
      }
    | {
        readonly _tag: "Waiting"
        readonly generation: number
        readonly unit: string
        readonly address: string
        readonly startedAt: string
      }
    | { readonly _tag: "NoLongerLapsed" }
    | { readonly _tag: "Raced"; readonly generation: number }
    | { readonly _tag: "RecordFailed"; readonly said: string }
    | { readonly _tag: "StartFailed"; readonly generation: number; readonly unit: string; readonly said: string }
}
