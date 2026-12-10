/**
 * How a message reaches a T3 thread: `t3 thread send <thread> -`, the text on its standard input, through the T3 CLI
 * that `T3CODE_CLI_PATH` names.
 *
 * **Details**
 *
 * Must not break: a send that the CLI refuses, or a CLI that cannot be found or started, is a `ThreadSendFailed`
 * naming what it said; it is never taken as delivered. The text goes on standard input, never as an argument, so a
 * long report fits and no shell reads it.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { runT3 } from "./T3Cli.task.ts"
import { ThreadSendFailed } from "./Wake.errors.ts"
import type { ThreadPost } from "./Wake.schema.ts"

/**
 * The send's contract.
 *
 * @category services
 */
export interface ThreadSendShape {
  /** Gives the message to the thread as its next turn; a busy thread gets it when its turn ends. */
  readonly send: (post: ThreadPost) => Effect.Effect<void, ThreadSendFailed>
}

/**
 * Sends a message to a T3 thread.
 *
 * @category services
 */
export class ThreadSend extends Context.Service<ThreadSend, ThreadSendShape>()($I.id("ThreadSend")) {
  /**
   * The real send: the T3 CLI from `T3CODE_CLI_PATH`, started from the repository's root.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<ThreadSend, never, Repo> = Effect.gen(function* () {
    const repo = yield* Repo
    const send: ThreadSendShape["send"] = (post) =>
      runT3({
        args: ["thread", "send", post.threadId, "-"],
        stdin: post.message,
        failed: (said) => ThreadSendFailed.make({ said })
      }).pipe(Effect.asVoid, Effect.provideService(Repo, repo))
    return ThreadSend.of({ send })
  }).pipe(Layer.effect(ThreadSend))
}
