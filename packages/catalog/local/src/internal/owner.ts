/**
 * Only the current lock holder serves the membership channel. A waiting worker announces a fresh generation
 * after a takeover. Neither a late request nor a reply addressed to another worker can move the draft.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as SecureRandom from "effect/crypto/SecureRandom"
import type * as HttpClient from "effect/http/HttpClient"

import { Database, DatabaseFailure } from "@beep/pglite/Database"

import { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import type { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"

import type { Start } from "../Draft.schema.ts"
import { Command, Compare, Enrollment, Reply, Request } from "../Draft.schema.ts"
import { layer as deliveryLayer } from "./draftDeliveryHttp.ts"
import { keepSending } from "./draftSender.ts"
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
  if (Compare.is(command)) {
    const replica = yield* InventoryReplica
    const found = yield* replica.compare({ skus: command.skus, guard })
    return Reply.cases.Compared.make({ ...route, ...found })
  }
  const saved = yield* execute({ request, guard })
  return Reply.cases.Saved.make({ ...route, ...saved })
})

/** Whether a command only asks. Every other one may give the delivery something to send. */
const onlyAsks = (command: Request["command"]): boolean => Command.guards.Read(command) || Compare.is(command)

/**
 * Serve one enrollment until the scope closes, keep its copy of the inventory current when the feed is offered, and
 * send its shared draft when the page names whose it is.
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
  const wake = yield* Queue.sliding<void>(1)
  if (O.isSome(start.sharesAs)) {
    const server = yield* Layer.build(deliveryLayer({ origin, sharesAs: start.sharesAs.value }))
    const saved = Effect.fnUntraced(function* (sharing: SharedDraft): Effect.fn.Return<void> {
      const id = Uuid.make(SecureRandom.uuidV4Unsafe())
      const delivered = Reply.cases.Delivered.make({ enrollment, owner, tab: owner, id, sharing })
      // The step is saved already. A tab that was not told of it reads it with its next request.
      yield* Reply.encodeEffect(delivered).pipe(
        Effect.map((wire) => channel.postMessage(wire)),
        Effect.catchTag("SchemaError", () => Effect.logWarning("The tabs were not told how far the shared draft is"))
      )
    })
    yield* keepSending({ check, wake, saved }).pipe(Effect.provideContext(server), Effect.forkScoped)
  }
  for (;;) {
    const request = yield* Queue.take(inbox)
    const { command, id, tab } = request
    const guard = Effect.suspend(() =>
      request.owner === owner && request.enrollment.grant === enrollment.grant
        ? check(!onlyAsks(command))
        : Effect.fail(denied())
    )
    const result = yield* answer({ request, guard }).pipe(
      Effect.catchCause(() => Effect.succeed(Reply.cases.Failed.make({ enrollment, owner, id, tab })))
    )
    const wire = yield* Reply.encodeEffect(result)
    channel.postMessage(wire)
    if (Reply.guards.Saved(result) && !onlyAsks(command)) yield* Queue.offer(wake, undefined)
  }
})
