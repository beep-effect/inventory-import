/**
 * Only the current lock holder serves the membership channel. A waiting worker announces a fresh generation
 * after a takeover. Neither a late request nor a reply addressed to another worker can move the draft.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FiberHandle from "effect/FiberHandle"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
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
import type { Refusal } from "./refusal.ts"
import { refusedBecause } from "./refusal.ts"
import { withRescue } from "./rescue.ts"
import { shortenLog } from "./shortenLog.ts"

type Guard = Effect.Effect<void, DatabaseFailure>

const denied = () => DatabaseFailure.make({ during: "Transaction" })

const answer = Effect.fnUntraced(function* (input: {
  readonly request: Request
  readonly guard: Guard
}): Effect.fn.Return<Reply, Refusal, Database | InventoryReplica> {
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

interface WorkBeside {
  /** Ends the feed and the sender, and waits until neither can write any more. */
  readonly pause: Effect.Effect<void>
  /** Starts both unless they run, and tells the sender that there may be something to send. */
  readonly resume: Effect.Effect<void>
}

/** The feed when it is offered, and the sender when the page names whose drafts it may send. Neither runs yet. */
const workBeside = Effect.fnUntraced(function* (input: {
  readonly start: Extract<Start, { readonly _tag: "Serve" }>
  readonly origin: string
  readonly check: (write: boolean) => Guard
  readonly tell: (sharing: SharedDraft) => Effect.Effect<void>
}): Effect.fn.Return<WorkBeside, never, Database | InventoryReplica | HttpClient.HttpClient | Scope.Scope> {
  const { check, origin, start, tell } = input
  const wake = yield* Queue.sliding<void>(1)
  const running = yield* FiberHandle.make<void>()
  const reading = keepCurrent({ origin, scope: start.enrollment.scope, guard: check(false) })
  const sending = keepSending({ check, wake, saved: tell })
  const sender = yield* start.sharesAs.pipe(
    O.map((sharesAs) => Layer.build(deliveryLayer({ origin, sharesAs }))),
    Effect.transposeOption,
    Effect.map(O.map((server) => Effect.provideContext(sending, server)))
  )
  const services = yield* Effect.context<Database | InventoryReplica | HttpClient.HttpClient>()
  const both = Effect.all([...(start.feed ? [reading] : []), ...O.toArray(sender)], {
    concurrency: "unbounded",
    discard: true
  }).pipe(Effect.provideContext(services))
  return {
    pause: FiberHandle.clear(running),
    resume: FiberHandle.run(running, both, { onlyIfMissing: true }).pipe(
      Effect.andThen(Queue.offer(wake, undefined)),
      Effect.asVoid
    )
  }
})

/**
 * Serve one enrollment until the scope closes, keep its copy of the inventory current when the feed is offered, and
 * send its shared draft when the page names whose it is.
 *
 * **Details**
 *
 * The feed and the sender write to the same database as the person. They run only while it stores changes: both stop
 * before the engine is replaced, and start again once a press of the person was answered and the database is open for
 * writing. The feed goes on from its last stored place, and the sender from what the saved record says was sent.
 *
 * The reserve is made here when it is missing, and not again until the next start. Straight after a rescue the next
 * change needs its room.
 *
 * Every tab is told when the database opens for reading only, or for writing again, before the answer to the request
 * that changed it. A tab that asked nothing hears it too.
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
  const { enrollment } = start
  yield* check(false)
  const db = yield* Database
  const owner = SecureRandom.uuidV4Unsafe()
  const channel = yield* Effect.acquireRelease(
    Effect.sync(() => new BroadcastChannel(Enrollment.channel(enrollment))),
    (open) => Effect.sync(() => open.close())
  )
  const inbox = yield* Queue.unbounded<Request>()
  const greeting = Effect.gen(function* () {
    const access = yield* db.access
    const hello = { enrollment, owner, applied: db.applied }
    return Reply.cases.Owner.make({ ...hello, access: O.contains(access, "Writing") ? "Writing" : "Reading" })
  })
  const begun = yield* greeting
  const first = yield* Reply.encodeEffect(begun)
  // What the last request found. While a rescue runs, a tab is told how things stood before it.
  const ready = MutableRef.make(first)
  const told = MutableRef.make(begun.access)
  channel.onmessage = (event: MessageEvent<unknown>) => {
    if (event.data === "Discover") channel.postMessage(MutableRef.get(ready))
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
  channel.postMessage(first)
  input.announce(first)
  const tell = Effect.fnUntraced(function* (sharing: SharedDraft): Effect.fn.Return<void> {
    const id = Uuid.make(SecureRandom.uuidV4Unsafe())
    const delivered = Reply.cases.Delivered.make({ enrollment, owner, tab: owner, id, sharing })
    // The step is saved already. A tab that was not told of it reads it with its next request.
    yield* Reply.encodeEffect(delivered).pipe(
      Effect.map((wire) => channel.postMessage(wire)),
      Effect.catchTag("SchemaError", () => Effect.logWarning("The tabs were not told how far the shared draft is"))
    )
  })
  // A tab hears that the database closed for writing, or opened again, before the answer that did it.
  const tellAccess = Effect.gen(function* () {
    const now = yield* greeting
    const wire = yield* Reply.encodeEffect(now)
    MutableRef.set(ready, wire)
    if (MutableRef.getAndSet(told, now.access) !== now.access) channel.postMessage(wire)
  })
  const beside = yield* workBeside({ start, origin, check, tell })
  const access = yield* db.access
  if (O.contains(access, "Writing")) {
    yield* beside.resume
    yield* db.keepReserve.pipe(
      Effect.ignoreCause({ log: "Debug", message: "There was no room for the reserve. The next start tries again" }),
      Effect.forkScoped
    )
  }
  for (;;) {
    const request = yield* Queue.take(inbox)
    const { command, id, tab } = request
    const changes = !onlyAsks(command)
    const guard = Effect.suspend(() =>
      request.owner === owner && request.enrollment.grant === enrollment.grant ? check(changes) : Effect.fail(denied())
    )
    const attempt = answer({ request, guard })
    const result = yield* withRescue({ attempt, changes, guard, pause: beside.pause }).pipe(
      Effect.catchCause((cause) =>
        Effect.succeed(Reply.cases.Failed.make({ enrollment, owner, id, tab, because: refusedBecause(cause) }))
      )
    )
    yield* tellAccess
    const wire = yield* Reply.encodeEffect(result)
    channel.postMessage(wire)
    if (changes && Reply.guards.Saved(result)) {
      yield* shortenLog(db)
      // A press that changed nothing is answered as saved too, also from a database that is open for reading only.
      const after = yield* db.access
      if (O.contains(after, "Writing")) yield* beside.resume
    }
  }
})
