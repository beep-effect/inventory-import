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
 * `steer` gives a busy thread the message inside its running turn, so an owner whose turn does not end still reads it;
 * a CLI whose `thread send --help` does not offer `--steer`, or whose help cannot be read in time, queues it as `send`
 * does.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { sendSteers } from "./T3Cli.rules.ts"
import { runT3 } from "./T3Cli.task.ts"
import { tellLookup } from "./TellLookup.task.ts"
import { ThreadGone, ThreadSendFailed } from "./Wake.errors.ts"
import type { ThreadPost } from "./Wake.schema.ts"
import { ThreadShow } from "./Wake.schema.ts"

/**
 * The send's contract.
 *
 * @category services
 */
export interface ThreadSendShape {
  /** Gives the message to the thread as its next turn; a busy thread gets it when its turn ends. */
  readonly send: (post: ThreadPost) => Effect.Effect<void, ThreadSendFailed>
  /** Fails with `ThreadGone` if the T3 CLI refuses the thread or it is archived, and otherwise if it cannot be read. */
  readonly find: (threadId: string) => Effect.Effect<void, ThreadSendFailed | ThreadGone>
  /** Fails if the thread is waiting for the operator or its pending request count cannot be read. */
  readonly checkReady: (threadId: string) => Effect.Effect<void, ThreadSendFailed>
  /** Gives the message to a busy thread inside its running turn when the CLI can, and as its next turn when not. */
  readonly steer: (post: ThreadPost) => Effect.Effect<void, ThreadSendFailed>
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
    const sendWith = ({ post, flags }: { readonly post: ThreadPost; readonly flags: ReadonlyArray<string> }) =>
      runT3({
        args: ["thread", "send", post.threadId, "-", ...flags],
        stdin: post.message,
        failed: (said) => ThreadSendFailed.make({ said })
      }).pipe(Effect.asVoid, Effect.provideService(Repo, repo))
    const send: ThreadSendShape["send"] = (post) => sendWith({ post, flags: [] })
    const canSteer = tellLookup({
      read: runT3({
        args: ["thread", "send", "--help"],
        stdin: "",
        failed: (said) => ThreadSendFailed.make({ said })
      }).pipe(Effect.provideService(Repo, repo)),
      timedOut: (seconds) =>
        ThreadSendFailed.make({ said: `t3 thread send --help did not answer within ${seconds} seconds` })
    }).pipe(
      Effect.map(sendSteers),
      Effect.orElseSucceed(() => false)
    )
    const show = Effect.fn("ThreadSend.show")(function* (
      threadId: string
    ): Effect.fn.Return<ThreadShow["thread"], ThreadSendFailed | ThreadGone, never> {
      const answer = yield* tellLookup<string, ThreadSendFailed | ThreadGone>({
        read: runT3<ThreadSendFailed | ThreadGone>({
          args: ["thread", "show", threadId, "--messages", "0", "--json"],
          stdin: "",
          failed: (said) => ThreadSendFailed.make({ said }),
          refused: (said) => ThreadGone.make({ said })
        }).pipe(Effect.provideService(Repo, repo)),
        timedOut: (seconds) =>
          ThreadSendFailed.make({
            said: `t3 thread show could not read the pending request count within ${seconds} seconds`
          })
      })
      const { thread } = yield* ThreadShow.FromJson.decodeEffect(answer).pipe(
        Effect.mapError(() => ThreadSendFailed.make({ said: "t3 thread show returned no valid pending request count" }))
      )
      return thread
    })
    const find: ThreadSendShape["find"] = Effect.fn("ThreadSend.find")(function* (
      threadId: string
    ): Effect.fn.Return<void, ThreadSendFailed | ThreadGone, never> {
      const thread = yield* show(threadId)
      if (thread.archived) return yield* ThreadGone.make({ said: "the thread is archived" })
    })
    const checkReady: ThreadSendShape["checkReady"] = Effect.fn("ThreadSend.checkReady")(function* (
      threadId: string
    ): Effect.fn.Return<void, ThreadSendFailed, never> {
      const thread = yield* show(threadId).pipe(
        Effect.catchTag("ThreadGone", (gone) => Effect.fail(ThreadSendFailed.make({ said: gone.said })))
      )
      if (thread.pendingRequestCount > 0) {
        return yield* ThreadSendFailed.make({ said: "the thread is waiting for the operator" })
      }
    })
    const steer: ThreadSendShape["steer"] = Effect.fn("ThreadSend.steer")(function* (
      post: ThreadPost
    ): Effect.fn.Return<void, ThreadSendFailed, never> {
      const steers = yield* canSteer
      yield* checkReady(post.threadId)
      return yield* sendWith({ post, flags: steers ? ["--steer"] : [] })
    })
    return ThreadSend.of({ send, find, checkReady, steer })
  }).pipe(Layer.effect(ThreadSend))
}
