/**
 * Posts one JSON body to a knowledge route mounted on a web handler of its own, as a browser or an agent posts to the
 * site, and reads back the status and the text it answered; and the model's commands such a test gives the routes, each
 * one it does not call a defect.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as HttpRouter from "effect/http/HttpRouter"

import { Invariant } from "@inventory/kernel/Invariant"
import type { KnowledgeCommandsShape } from "@inventory/knowledge-domain/WorkItem/KnowledgeCommands.port"
import { KnowledgeCommands } from "@inventory/knowledge-domain/WorkItem/KnowledgeCommands.port"

/**
 * A step of the call that the platform refused: handing the request over, or reading the answer.
 *
 * @see {@link RouteCallFailed.Encoded} for the form it is encoded as.
 * @category errors
 */
export class RouteCallFailed extends S.TaggedError<RouteCallFailed, { readonly brand: unique symbol }>()(
  "RouteCallFailed",
  {
    step: S.String.annotateKey({ description: "Which step of the call failed." })
  }
) {}
export declare namespace RouteCallFailed {
  /**
   * `RouteCallFailed` as it is encoded.
   *
   * @see {@link RouteCallFailed} for the error it encodes.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RouteCallFailed"
    readonly step: string
  }
}

/**
 * What a route answered: its status and its body as text.
 *
 * @category models
 */
export interface RouteReply {
  readonly status: number
  readonly text: string
}

/**
 * Posts `body` to `path` on the routes `mounted` serves, with `headers` beside its JSON content type.
 *
 * @category programs
 */
export const routeCalled = Effect.fn("KnowledgeRouteTest.called")(function* (call: {
  readonly mounted: Layer.Layer<never, never, HttpRouter.HttpRouter>
  readonly path: string
  readonly headers: Readonly<Record<string, string>>
  readonly body: string
}): Effect.fn.Return<RouteReply, RouteCallFailed> {
  return yield* Effect.acquireUseRelease(
    Effect.sync(() => HttpRouter.toWebHandler(call.mounted, { disableLogger: true })),
    Effect.fnUntraced(function* ({ handler }): Effect.fn.Return<RouteReply, RouteCallFailed> {
      const response = yield* Effect.tryPromise({
        try: () =>
          handler(
            new Request(`http://localhost${call.path}`, {
              method: "POST",
              headers: { ...call.headers, "content-type": "application/json" },
              body: call.body
            })
          ),
        catch: () => RouteCallFailed.make({ step: "handle" })
      })
      const text = yield* Effect.tryPromise({
        try: () => response.text(),
        catch: () => RouteCallFailed.make({ step: "read" })
      })
      return { status: response.status, text }
    }),
    ({ dispose }) => Effect.promise(() => dispose())
  )
})

/**
 * The model's commands a route test gives the routes: `members` replaces the commands the test calls in a set whose
 * every command is a defect that says only `only` is called.
 *
 * @category layers
 */
export const commandsCalling = (called: {
  readonly only: string
  readonly members: (unused: KnowledgeCommandsShape) => KnowledgeCommandsShape
}): Layer.Layer<KnowledgeCommands> =>
  Layer.sync(KnowledgeCommands, () => {
    const notCalled = () => Effect.die(Invariant.make({ message: `Only ${called.only} is called in this test` }))
    const unused: KnowledgeCommandsShape = {
      submit: notCalled,
      accept: notCalled,
      reject: notCalled,
      withdraw: notCalled,
      workItem: notCalled,
      myProposals: notCalled,
      pendingProposal: notCalled
    }
    const given = called.members(unused)
    const submit: KnowledgeCommandsShape["submit"] = given.submit
    const accept: KnowledgeCommandsShape["accept"] = given.accept
    const reject: KnowledgeCommandsShape["reject"] = given.reject
    const withdraw: KnowledgeCommandsShape["withdraw"] = given.withdraw
    const workItem: KnowledgeCommandsShape["workItem"] = given.workItem
    const myProposals: KnowledgeCommandsShape["myProposals"] = given.myProposals
    const pendingProposal: KnowledgeCommandsShape["pendingProposal"] = given.pendingProposal
    return KnowledgeCommands.of({ submit, accept, reject, withdraw, workItem, myProposals, pendingProposal })
  })
