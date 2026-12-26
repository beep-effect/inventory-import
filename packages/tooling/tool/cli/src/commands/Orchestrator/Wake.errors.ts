/**
 * Tagged errors of the orchestrator's wake: a sweep the T3 CLI could not deliver, a thread that is gone, and a
 * successor thread it could not start.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * The T3 CLI could not deliver a message to a thread
 *
 * @see {@link ThreadSendFailed.Encoded} for the `_tag` and `said` fields
 * @category errors
 */
export class ThreadSendFailed extends S.TaggedError<ThreadSendFailed, { readonly brand: unique symbol }>(
  $I.id("ThreadSendFailed")
)(
  "ThreadSendFailed",
  {
    said: S.String.annotateKey({ description: "What the T3 CLI said, or why it could not be started, on one line" })
  },
  { description: "The T3 CLI could not deliver a message to a thread" }
) {
  static readonly encodeEffect = S.encodeEffect(ThreadSendFailed)
}

export declare namespace ThreadSendFailed {
  /**
   * The encoded failure.
   *
   * @see {@link ThreadSendFailed} for how the schema checks the `_tag` and `said` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ThreadSendFailed"
    readonly said: string
  }
}

/**
 * A T3 thread is archived, or the T3 CLI says it is missing
 *
 * **Details**
 *
 * Kept apart from `ThreadSendFailed`: a lookup that timed out, could not be started or was refused in any other words
 * says nothing of the thread, and may answer a minute later.
 *
 * @see {@link ThreadGone.Encoded} for the `_tag` and `said` fields
 * @category errors
 */
export class ThreadGone extends S.TaggedError<ThreadGone, { readonly brand: unique symbol }>($I.id("ThreadGone"))(
  "ThreadGone",
  {
    said: S.String.annotateKey({
      description: "What the T3 CLI said of the thread, or that it is archived, on one line"
    })
  },
  { description: "A T3 thread is archived, or the T3 CLI says it is missing" }
) {
  static readonly is = S.is(ThreadGone)
}

export declare namespace ThreadGone {
  /**
   * The encoded failure.
   *
   * @see {@link ThreadGone} for how the schema checks the `_tag` and `said` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ThreadGone"
    readonly said: string
  }
}

/**
 * The T3 CLI could not start a thread, or printed no thread id
 *
 * @see {@link ThreadStartFailed.Encoded} for the `_tag` and `said` fields
 * @category errors
 */
export class ThreadStartFailed extends S.TaggedError<ThreadStartFailed, { readonly brand: unique symbol }>(
  $I.id("ThreadStartFailed")
)(
  "ThreadStartFailed",
  {
    said: S.String.annotateKey({ description: "What the T3 CLI said, or why its answer named no thread, on one line" })
  },
  { description: "The T3 CLI could not start a thread, or printed no thread id" }
) {}

export declare namespace ThreadStartFailed {
  /**
   * The encoded failure.
   *
   * @see {@link ThreadStartFailed} for the schema that checks the `_tag` and `said` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ThreadStartFailed"
    readonly said: string
  }
}
