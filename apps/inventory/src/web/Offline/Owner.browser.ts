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

import type { Draft } from "@inventory/catalog-local/Draft"
import { Command, Enrollment, Reply, Request, Start } from "@inventory/catalog-local/Draft"
import { candidate } from "@inventory/catalog-local/Workspace"

import { authorize, availableStorage } from "./Permission.browser.ts"
import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"

const unavailable = OfflineRefusal.because("Upgrade")
const lost = OfflineRefusal.because("Busy")
const save = OfflineRefusal.because("Save")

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

/**
 * Close the writer, open another worker and verify the exact nonce recorded during preparation.
 *
 * @category programs
 */
export const proveStorage = (input: {
  readonly enrollment: Enrollment
  readonly permission: Effect.Effect<void, OfflineRefusal>
}) => {
  const run = (start: Start) =>
    Effect.callback<void, OfflineRefusal>((resume) => {
      const opened = O.liftThrowable(() => candidate(start))()
      if (O.isNone(opened)) return resume(Effect.fail(unavailable()))
      const worker = opened.value
      const refuse = () => {
        worker.terminate()
        resume(Effect.fail(unavailable()))
      }
      worker.onerror = refuse
      worker.onmessage = (event: MessageEvent<unknown>) => {
        if (event.data === "Verified") {
          worker.terminate()
          return resume(Effect.void)
        }
        if (event.data === "Unavailable") return refuse()
        answer({ event, allow: (write) => (write ? Effect.fail(unavailable()) : input.permission) })
      }
      return Effect.sync(() => worker.terminate())
    }).pipe(Effect.timeout("40 seconds"), Effect.mapError(unavailable))
  const { enrollment } = input
  return run(Start.cases.WriteProbe.make({ enrollment })).pipe(
    Effect.andThen(run(Start.cases.ReadProbe.make({ enrollment })))
  )
}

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
 * A tab's live connection. Closing it destroys both the worker and any chance of showing a late answer.
 *
 * @category models
 */
export interface Owner {
  readonly send: (input: Operation) => Effect.Effect<O.Option<Draft>, OfflineRefusal>
  readonly close: () => void
}

/**
 * A second tab can ask the current owner for work immediately. Its own candidate waits for the same lock.
 *
 * @category programs
 */
export const connect = Effect.fn("Offline.connect")(function* (input: {
  readonly enrollment: Enrollment
  readonly changed: (draft: O.Option<Draft>) => void
  readonly takeover: () => void
  readonly denied: (error: OfflineRefusal) => void
}): Effect.fn.Return<Owner, OfflineRefusal> {
  const { enrollment } = input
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
  const worker = yield* Effect.try({
    try: () => candidate(Start.cases.Serve.make({ enrollment })),
    catch: unavailable
  }).pipe(Effect.tapError(() => Effect.sync(() => channel.close())))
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
  const announce = (event: MessageEvent<unknown>) => {
    const result = receive(event)
    if (O.isNone(result)) return
    const reply = result.value
    if (Reply.guards.Owner(reply)) {
      trackOwner(reply.owner)
    } else if (Reply.guards.Saved(reply) && reply.tab !== tab && O.contains(generation, reply.owner)) {
      input.changed(reply.draft)
    }
  }
  channel.onmessage = announce
  worker.onerror = () => input.denied(unavailable())
  worker.onmessage = (event: MessageEvent<unknown>) => {
    if (event.data === "Unavailable") return input.denied(unavailable())
    answer({ event, allow: check })
    announce(event)
  }
  const discover = Effect.callback<string, OfflineRefusal>((resume) => {
    const listen = (event: MessageEvent<unknown>) => {
      const received = receive(event)
      if (O.isSome(received) && Reply.guards.Owner(received.value)) {
        channel.removeEventListener("message", listen)
        resume(Effect.succeed(received.value.owner))
      }
    }
    channel.addEventListener("message", listen)
    channel.postMessage("Discover")
    return Effect.sync(() => channel.removeEventListener("message", listen))
  })
  const send = Effect.fn("Offline.send")(function* ({
    command,
    id
  }: Operation): Effect.fn.Return<O.Option<Draft>, OfflineRefusal> {
    const write = !Command.guards.Read(command)
    yield* check(write)
    if (write) yield* availableStorage.pipe(Effect.mapError(save))
    const owner = yield* discover.pipe(Effect.timeout("40 seconds"), Effect.mapError(lost))
    const request = Request.make({ command, enrollment, id, tab, owner })
    const wire = yield* Request.encodeEffect(request).pipe(Effect.mapError(save))
    if (closed || !O.contains(generation, owner)) return yield* lost()
    const matchesRequest = (value: Reply) =>
      !Reply.guards.Owner(value) && value.tab === tab && value.id === id && value.owner === owner
    const draft = yield* Effect.callback<O.Option<Draft>, OfflineRefusal>((resume) => {
      const listen = (event: MessageEvent<unknown>) => {
        const received = receive(event)
        if (O.isNone(received)) return
        const value = received.value
        if (!O.contains(generation, owner)) {
          channel.removeEventListener("message", listen)
          return resume(Effect.fail(lost()))
        }
        if (!matchesRequest(value)) return
        channel.removeEventListener("message", listen)
        resume(Reply.guards.Saved(value) ? Effect.succeed(value.draft) : Effect.fail(save()))
      }
      channel.addEventListener("message", listen)
      channel.postMessage(wire)
      return Effect.sync(() => channel.removeEventListener("message", listen))
    }).pipe(Effect.timeoutOrElse({ duration: "30 seconds", orElse: () => Effect.fail(lost()) }))
    yield* check(false)
    if (closed || !O.contains(generation, owner)) return yield* lost()
    return draft
  })
  return { send, close }
})
