/**
 * One contender per tab. A Web Lock in the worker decides who owns the engine. A new owner always gets a
 * new id, and a new grant gets a different channel. A lost reply never causes an automatic write.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { pageRuntime } from "@beep/browser/PageRuntime"

import type { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import type { Draft, OwnerAccess, SharingCommand, UnopenedBecause } from "@inventory/catalog-local/Draft"
import { Command, Compare, Enrollment, Reply, Request, Start, Unopened } from "@inventory/catalog-local/Draft"
import { candidate } from "@inventory/catalog-local/Workspace"
import type { MemberKey } from "@inventory/kernel/Member"

import { authorize } from "./Permission.browser.ts"
import { whyFailed, whyUnopened } from "./Recovery.rules.ts"
import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"

const unavailable = OfflineRefusal.because("Unopened")
const unproven = OfflineRefusal.because("Storage")
const lost = OfflineRefusal.because("Busy")
const unanswered = OfflineRefusal.because("Unanswered")
const save = OfflineRefusal.because("Save")

/**
 * How long the page waits for one answer. The largest file a browser was seen to save, 50,000 rows of 145 columns,
 * kept the page waiting for 52 seconds. Whoever waits is told at once when another worker takes over.
 */
const patience = "3 minutes"

const answer = (input: {
  readonly event: MessageEvent<unknown>
  readonly allow: (write: boolean) => Effect.Effect<void, OfflineRefusal>
}) => {
  const { event, allow } = input
  if (event.data !== "CheckRead" && event.data !== "CheckWrite") return
  O.map(A.head(event.ports), (port) => {
    pageRuntime().runFork(
      allow(event.data === "CheckWrite").pipe(
        Effect.matchCause({ onFailure: () => false, onSuccess: () => true }),
        Effect.tap((ok) =>
          Effect.sync(() => {
            port.postMessage(ok)
            port.close()
          })
        )
      )
    )
  })
}

/** The worker says why it stops just before it does. */
const reasonIn = (event: MessageEvent<unknown>) =>
  O.map(Unopened.decodeUnknownOption(event.data), ({ because }) => because)

/**
 * Close the writer, open another worker and verify the exact nonce recorded during preparation.
 *
 * **Details**
 *
 * A browser that was prepared before may have no room to write another nonce. With `acceptsLastSave`, a write that the
 * storage refused is followed by one proof that only reads: the work opens, and holds the nonce of an earlier proof.
 * The permission is asked before that second proof, so that somebody who lost it is told at once. The answer names the
 * proof that passed: "Writing" where the browser keeps new work, "Reading" where it only shows the last save.
 *
 * **Gotchas**
 *
 * A preparation without work from an earlier one has nothing to show, so it never accepts the last save.
 *
 * @category programs
 */
export const proveStorage = Effect.fn("Offline.proveStorage")(function* (input: {
  readonly enrollment: Enrollment
  readonly permission: Effect.Effect<void, OfflineRefusal>
  readonly acceptsLastSave: boolean
}): Effect.fn.Return<OwnerAccess, OfflineRefusal> {
  const run = (start: Start) =>
    Effect.callback<void, OfflineRefusal>((resume) => {
      const opened = candidate(start)
      if (O.isNone(opened)) return resume(Effect.fail(unproven()))
      const worker = opened.value
      let because = O.none<UnopenedBecause>()
      const refuse = () => {
        worker.terminate()
        // Of the reasons only these two ask the person for something else than a free disk.
        const told = because.pipe(
          O.filter((reason) => reason !== "NotOpened"),
          O.match({ onNone: unproven, onSome: whyUnopened })
        )
        resume(Effect.fail(told))
      }
      worker.onerror = refuse
      worker.onmessage = (event: MessageEvent<unknown>) => {
        if (event.data === "Verified") {
          worker.terminate()
          return resume(Effect.void)
        }
        because = O.orElse(reasonIn(event), () => because)
        if (event.data === "Unavailable") return refuse()
        answer({ event, allow: (write) => (write ? Effect.fail(unproven()) : input.permission) })
      }
      return Effect.sync(() => worker.terminate())
    }).pipe(Effect.timeoutOrElse({ duration: "40 seconds", orElse: () => Effect.fail(unproven()) }))
  const { acceptsLastSave, enrollment, permission } = input
  const saves = yield* run(Start.cases.WriteProbe.make({ enrollment })).pipe(
    Effect.as<OwnerAccess>("Writing"),
    Effect.catchIf(
      ({ reason }) => acceptsLastSave && reason === "Storage",
      () => permission.pipe(Effect.as<OwnerAccess>("Reading"))
    )
  )
  const probe = saves === "Writing" ? Start.cases.ReadProbe : Start.cases.LastSaveProbe
  yield* run(probe.make({ enrollment }))
  return saves
})

/**
 * A scoped request id is kept by the page until the save or refusal is reconciled.
 *
 * @category models
 */
export interface Operation {
  readonly id: string
  readonly command: Command
}

/**
 * Request a durable read through the same path as a change.
 *
 * @category constructors
 */
export const operation = (command: Command): Operation => ({ id: SecureRandom.uuidV4Unsafe(), command })

/**
 * The stored items found under the keys of one question, and how far the copy they came from can be trusted.
 *
 * @category models
 */
export type Compared = Extract<Reply, { readonly _tag: "Compared" }>

/**
 * What the worker has saved: the draft, how it is shared, and why a press changed nothing.
 *
 * @category models
 */
export type Saved = Extract<Reply, { readonly _tag: "Saved" }>

/**
 * A tab's live connection. Closing it destroys both the worker and any chance of showing a late answer.
 *
 * @category models
 */
export interface Owner {
  readonly send: (input: Operation) => Effect.Effect<Saved, OfflineRefusal>
  /** Saves what the person decides about sharing the draft. It is never repeated without a new press. */
  readonly share: (command: SharingCommand) => Effect.Effect<Saved, OfflineRefusal>
  /** Asks the copy of the inventory. A worker from an older release never replies, so the caller sets the limit. */
  readonly compare: (skus: ReadonlyArray<string>) => Effect.Effect<Compared, OfflineRefusal>
  readonly close: () => void
}

/**
 * A second tab can ask the current owner for work immediately. Its own candidate waits for the same lock.
 *
 * **Details**
 *
 * The worker sends a shared draft only where `sharesAs` names the member. `sharing` hears how the draft is shared from
 * every reply and every delivery, in the order the worker saved them. `access` hears from every greeting whether edits
 * are saved, or only the last save could be opened.
 *
 * @category programs
 */
export const connect = Effect.fn("Offline.connect")(function* (input: {
  readonly enrollment: Enrollment
  readonly feed: boolean
  readonly sharesAs: O.Option<MemberKey>
  readonly access: (access: OwnerAccess) => void
  readonly sharing: (shared: O.Option<SharedDraft>) => void
  readonly changed: (draft: O.Option<Draft>) => void
  readonly takeover: () => void
  readonly denied: (error: OfflineRefusal) => void
}): Effect.fn.Return<Owner, OfflineRefusal> {
  const { enrollment, feed, sharesAs } = input
  const tab = SecureRandom.uuidV4Unsafe()
  const expected = O.some(enrollment)
  let closed = false
  const check = (write: boolean) =>
    Effect.suspend(() => (closed ? Effect.fail(lost()) : authorize({ expected, write }).pipe(Effect.asVoid)))
  yield* check(false)
  const channel = yield* Effect.try({
    try: () => new BroadcastChannel(Enrollment.channel(enrollment)),
    catch: unavailable
  })
  const worker = yield* Effect.suspend(() =>
    Effect.fromOption(candidate(Start.cases.Serve.make({ enrollment, feed, sharesAs })))
  ).pipe(
    Effect.mapError(unavailable),
    Effect.tapError(() => Effect.sync(() => channel.close()))
  )
  const close = () => {
    closed = true
    channel.close()
    worker.terminate()
  }
  let generation = O.none<string>()
  const retired = MutableHashSet.empty<string>()
  const receive = (event: MessageEvent<unknown>) =>
    O.filter(
      Reply.decodeUnknownOption(event.data),
      (reply) =>
        !closed &&
        reply.enrollment.scope === enrollment.scope &&
        reply.enrollment.grant === enrollment.grant &&
        !MutableHashSet.has(retired, reply.owner)
    )
  const trackOwner = (owner: string) => {
    if (O.contains(generation, owner)) return
    const previous = generation
    generation = O.some(owner)
    if (O.isSome(previous)) {
      MutableHashSet.add(retired, previous.value)
      input.takeover()
    }
  }
  const announce = (result: O.Option<Reply>) => {
    if (O.isNone(result)) return
    const reply = result.value
    if (Reply.guards.Owner(reply)) {
      input.access(reply.access)
      return trackOwner(reply.owner)
    }
    if (!O.contains(generation, reply.owner)) return
    if (Reply.guards.Delivered(reply)) input.sharing(O.some(reply.sharing))
    if (!Reply.guards.Saved(reply)) return
    input.sharing(reply.sharing)
    if (reply.tab !== tab) input.changed(reply.draft)
  }
  // A reply can hold a whole file, so it is read once for all who wait for one.
  let listening = A.empty<(received: O.Option<Reply>) => void>()
  const hear = (listen: (received: O.Option<Reply>) => void) => {
    listening = A.append(listening, listen)
    return () => {
      listening = A.filter(listening, (one) => one !== listen)
    }
  }
  channel.onmessage = (event: MessageEvent<unknown>) => {
    const received = receive(event)
    announce(received)
    if (!closed) A.forEach(listening, (listen) => listen(received))
  }
  let because: UnopenedBecause = "NotOpened"
  worker.onerror = () => input.denied(unavailable())
  worker.onmessage = (event: MessageEvent<unknown>) => {
    O.map(reasonIn(event), (told) => {
      because = told
    })
    if (event.data === "Unavailable") return input.denied(whyUnopened(because))
    answer({ event, allow: check })
    announce(receive(event))
  }
  const discover = Effect.callback<string, OfflineRefusal>((resume) => {
    const stop = hear((received) => {
      if (O.isNone(received) || !Reply.guards.Owner(received.value)) return
      stop()
      resume(Effect.succeed(received.value.owner))
    })
    channel.postMessage("Discover")
    return Effect.sync(stop)
  })
  // The page may have closed this connection during the wait. What comes of its request is no longer this one's to say.
  const late = () => Effect.fail(closed ? lost() : unanswered())
  // One request and the one reply that names it. The reply is judged before access is checked again.
  const exchange = Effect.fnUntraced(function* <A>(asked: {
    readonly id: string
    readonly command: Request["command"]
    readonly write: boolean
    readonly accept: (reply: Reply) => Effect.Effect<A, OfflineRefusal>
  }): Effect.fn.Return<A, OfflineRefusal> {
    const { accept, command, id, write } = asked
    yield* check(write)
    const owner = yield* discover.pipe(Effect.timeoutOrElse({ duration: "40 seconds", orElse: late }))
    const request = Request.make({ command, enrollment, id, tab, owner })
    const wire = yield* Request.encodeEffect(request).pipe(Effect.mapError(save))
    if (closed || !O.contains(generation, owner)) return yield* lost()
    const matchesRequest = (value: Reply) =>
      !Reply.guards.Owner(value) && value.tab === tab && value.id === id && value.owner === owner
    const accepted = yield* Effect.callback<A, OfflineRefusal>((resume) => {
      const stop = hear((received) => {
        if (O.isNone(received)) return
        const value = received.value
        if (!O.contains(generation, owner)) {
          stop()
          return resume(Effect.fail(lost()))
        }
        if (!matchesRequest(value)) return
        stop()
        resume(accept(value))
      })
      channel.postMessage(wire)
      return Effect.sync(stop)
    }).pipe(Effect.timeoutOrElse({ duration: patience, orElse: late }))
    yield* check(false)
    if (closed || !O.contains(generation, owner)) return yield* lost()
    return accepted
  })
  const saved = (command: Request["command"]) => (reply: Reply) => {
    if (Reply.guards.Saved(reply)) return Effect.succeed(reply)
    return Effect.fail(Reply.guards.Failed(reply) ? whyFailed({ because: reply.because, command }) : save())
  }
  const send = Effect.fn("Offline.send")(function* ({
    command,
    id
  }: Operation): Effect.fn.Return<Saved, OfflineRefusal> {
    return yield* exchange({ id, command, write: !Command.guards.Read(command), accept: saved(command) })
  })
  const share = Effect.fn("Offline.share")(function* (
    command: SharingCommand
  ): Effect.fn.Return<Saved, OfflineRefusal> {
    return yield* exchange({ id: SecureRandom.uuidV4Unsafe(), command, write: true, accept: saved(command) })
  })
  const compare = Effect.fn("Offline.compare")(function* (
    skus: ReadonlyArray<string>
  ): Effect.fn.Return<Compared, OfflineRefusal> {
    return yield* exchange({
      id: SecureRandom.uuidV4Unsafe(),
      command: Compare.make({ skus }),
      write: false,
      accept: (reply) => (Reply.guards.Compared(reply) ? Effect.succeed(reply) : Effect.fail(lost()))
    })
  })
  return { send, share, compare, close }
})
