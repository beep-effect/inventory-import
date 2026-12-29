/**
 * Only the current lock holder serves the membership channel. A waiting worker announces a fresh generation
 * after a takeover. Neither a late request nor a reply addressed to another worker can move the draft.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as SecureRandom from "effect/crypto/SecureRandom"
import type * as HttpClient from "effect/http/HttpClient"

import { Database, DatabaseFailure } from "@beep/pglite/Database"

import type { Start } from "../Draft.schema.ts"
import { Command, Enrollment, Reply, Request } from "../Draft.schema.ts"
import { execute } from "./draftStore.ts"
import { keepCurrent } from "./inventoryFeed.ts"
import { InventoryReplica } from "./inventoryReplica.ts"

type Guard = Effect.Effect<void, DatabaseFailure>

const denied = () => DatabaseFailure.make({ during: "Transaction" })

const answer = Effect.fnUntraced(function* (input: {
  readonly request: Request
  readonly guard: Guard
}): Effect.fn.Return<Reply, DatabaseFailure, Database | InventoryReplica> {
  const { request, guard } = input
  const { enrollment, owner, tab, id, command } = request
  const route = { enrollment, owner, tab, id }
  if (Command.guards.Compare(command)) {
    const replica = yield* InventoryReplica
    const found = yield* replica.compare({ skus: command.skus, guard })
    return Reply.cases.Compared.make({ ...route, ...found })
  }
  const draft = yield* execute({ request, guard })
  return Reply.cases.Saved.make({ ...route, draft })
})

/**
 * Serve one enrollment until the scope closes, and keep its copy of the inventory current when the feed is offered.
 *
 * @category programs
 */
export const serve = Effect.fn("PrivateDraft.owner")(function* (input: {
  readonly start: Extract<Start, { readonly _tag: "Serve" }>
  readonly origin: string
  /** Asks the owning page whether this enrollment may still read, or write. */
  readonly check: (write: boolean) => Guard
  /** Tells the page that started this worker who answers now. */
  readonly announce: (ready: Reply.Encoded) => void
}): Effect.fn.Return<
  never,
  S.SchemaError | DatabaseFailure,
  Database | InventoryReplica | HttpClient.HttpClient | Scope.Scope
> {
  const { check, origin, start } = input
  const { enrollment, feed } = start
  yield* check(false)
  const db = yield* Database
  const owner = SecureRandom.uuidV4Unsafe()
  const channel = yield* Effect.acquireRelease(
    Effect.sync(() => new BroadcastChannel(Enrollment.channel(enrollment))),
    (open) => Effect.sync(() => open.close())
  )
  const inbox = yield* Queue.unbounded<Request>()
  const hello = Reply.cases.Owner.make({ enrollment, owner, applied: db.applied })
  const ready = yield* Reply.encodeEffect(hello)
  channel.onmessage = (event: MessageEvent<unknown>) => {
    if (event.data === "Discover") channel.postMessage(ready)
    else
      O.map(Request.decodeUnknownOption(event.data), (value) => {
        if (
          value.owner === owner &&
          value.enrollment.scope === enrollment.scope &&
          value.enrollment.grant === enrollment.grant
        )
          Queue.offerUnsafe(inbox, value)
      })
  }
  channel.postMessage(ready)
  input.announce(ready)
  if (feed) yield* keepCurrent({ origin, scope: enrollment.scope, guard: check(false) }).pipe(Effect.forkScoped)
  for (;;) {
    const request = yield* Queue.take(inbox)
    const { command, id, tab } = request
    const guard = Effect.suspend(() =>
      request.owner === owner && request.enrollment.grant === enrollment.grant
        ? check(!Command.guards.Read(command) && !Command.guards.Compare(command))
        : Effect.fail(denied())
    )
    const result = yield* answer({ request, guard }).pipe(
      Effect.catchCause(() => Effect.succeed(Reply.cases.Failed.make({ enrollment, owner, id, tab })))
    )
    const wire = yield* Reply.encodeEffect(result)
    channel.postMessage(wire)
  }
})
