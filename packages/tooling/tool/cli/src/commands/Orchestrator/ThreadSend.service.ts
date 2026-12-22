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
 * a CLI whose `thread send --help` does not offer `--steer`, or whose help cannot be read, queues it as `send` does.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { sendSteers } from "./T3Cli.rules.ts"
import { runT3 } from "./T3Cli.task.ts"
import { ThreadSendFailed } from "./Wake.errors.ts"
import type { ThreadPost } from "./Wake.schema.ts"

/** A pending request can turn a tell into the operator's answer. Read no messages. */
const ThreadShowFromJson = S.Struct({
  thread: S.Struct({
    pendingRequestCount: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "Requests waiting for the operator" })
    )
  }).pipe(S.annotateKey({ description: "The owner thread" }))
}).pipe(
  S.fromJsonString,
  $I.annotate("ThreadShowFromJson", { description: "The request count from t3 thread show --json" }),
  withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
)

/**
 * The send's contract.
 *
 * @category services
 */
export interface ThreadSendShape {
  /** Gives the message to the thread as its next turn; a busy thread gets it when its turn ends. */
  readonly send: (post: ThreadPost) => Effect.Effect<void, ThreadSendFailed>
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
    const canSteer = runT3({
      args: ["thread", "send", "--help"],
      stdin: "",
      failed: (said) => ThreadSendFailed.make({ said })
    }).pipe(
      Effect.map(sendSteers),
      Effect.orElseSucceed(() => false),
      Effect.provideService(Repo, repo)
    )
    const steer: ThreadSendShape["steer"] = Effect.fn("ThreadSend.steer")(function* (post: ThreadPost) {
      const steers = yield* canSteer
      const answer = yield* runT3({
        args: ["thread", "show", post.threadId, "--messages", "0", "--json"],
        stdin: "",
        failed: (said) => ThreadSendFailed.make({ said })
      }).pipe(Effect.provideService(Repo, repo))
      const { thread } = yield* ThreadShowFromJson.decodeEffect(answer).pipe(
        Effect.mapError(() => ThreadSendFailed.make({ said: "t3 thread show returned no valid pending request count" }))
      )
      if (thread.pendingRequestCount > 0) {
        return yield* Effect.fail(ThreadSendFailed.make({ said: "the thread is waiting for the operator" }))
      }
      return yield* sendWith({ post, flags: steers ? ["--steer"] : [] })
    })
    return ThreadSend.of({ send, steer })
  }).pipe(Layer.effect(ThreadSend))
}
