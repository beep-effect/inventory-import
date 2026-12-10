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

import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { LookupFailed } from "../Pr/Sources.schema.ts"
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
    const send: ThreadSendShape["send"] = Effect.fn("ThreadSend.send")(function* (
      post: ThreadPost
    ): Effect.fn.Return<void, ThreadSendFailed> {
      const cli = yield* Config.schema(S.NonEmptyString, "T3CODE_CLI_PATH").pipe(
        Effect.mapError(() =>
          ThreadSendFailed.make({ said: "T3CODE_CLI_PATH is not set, so the T3 CLI could not be found" })
        )
      )
      const answer = yield* repo
        .run(cli, ["thread", "send", post.threadId, "-"], { stdin: post.message })
        .pipe(Effect.mapError((failure) => ThreadSendFailed.make({ said: LookupFailed.reasonLine(failure.message) })))
      if (answer.code === 0) return
      const said = Str.isEmpty(Str.trim(answer.stderr)) ? answer.stdout : answer.stderr
      return yield* ThreadSendFailed.make({
        said: `t3 thread send exited ${answer.code}: ${LookupFailed.reasonLine(said)}`
      })
    })
    return ThreadSend.of({ send })
  }).pipe(Layer.effect(ThreadSend))
}
