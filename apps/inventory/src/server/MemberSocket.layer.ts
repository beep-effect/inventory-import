/**
 * Live reads for models held in the site Worker's memory, as plain Vite runs them in development. The memory host
 * serves a live read inside the request that opened its socket, until the read ends.
 *
 * **Details**
 *
 * Two things of workerd stand between that and a working read. The socket opens only once its request is answered, so
 * the 101 goes out at once and the read runs on after it. And I/O belongs to the request that made it, while a commit
 * wakes the read's fiber inside the request that sent the command: the socket would refuse the push, and a wait on the
 * database would be dropped when that request ends. So every step of the read is handed back to the socket's own
 * request and runs there.
 *
 * A deployed site and the development stack reach the model's Worker instead, whose Durable Objects hold the sockets.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import type * as Fiber from "effect/Fiber"
import { constVoid, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Scheduler from "effect/Scheduler"
import * as Stream from "effect/Stream"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Socket from "effect/socket/Socket"

import { Invariant } from "@inventory/kernel/Invariant"

import type { MemberCall, ModelsShape } from "./Models.service.ts"
import { Models } from "./Models.service.ts"

/**
 * A WebSocket made by the runtime: the end the server keeps, already accepted, and the 101 that carries the other end
 * to the client.
 *
 * @category models
 */
export interface SocketEnds {
  readonly server: Socket.WebSocketLike
  readonly answer: Response
}

/** A step of a fiber, as a scheduler is handed it. */
type Step = () => void

/**
 * `work` with every step of it, and of the fibers it starts, run by the fiber that runs this, whichever request woke
 * them. It ends once `work` has ended and the last step has run, so nothing of it is left waiting.
 *
 * **Details**
 *
 * The steps pass through a native stream because only a native promise returns to the request that waits for it. An
 * Effect queue would wake its reader inside the request that offered.
 *
 * A fiber that `work` leaves running keeps this scheduler. Once `work` has ended, its steps run where they are asked
 * for, as any other fiber's do.
 *
 * @category combinators
 */
export const onOwnTurns = <A, E, R>(work: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
  Effect.suspend(() => {
    const usual = new Scheduler.MixedScheduler()
    let handBack: (step: Step) => void = usual.setImmediate
    let end: Step = constVoid
    let atWork: "Elsewhere" | "OnTurn" | "Ended" = "Elsewhere"
    const steps = new ReadableStream<Step>({
      start: (controller) => {
        handBack = (step) => controller.enqueue(step)
        end = () => {
          handBack = usual.setImmediate
          atWork = "Ended"
          controller.close()
        }
      }
    })
    const own = new Scheduler.MixedScheduler("async", (step) => {
      handBack(step)
      // A run the dispatcher no longer wants finds nothing queued.
      return constVoid
    })
    const scheduler: Scheduler.Scheduler = {
      executionMode: own.executionMode,
      shouldYield: (fiber) => atWork === "Elsewhere" || own.shouldYield(fiber),
      makeDispatcher: () => own.makeDispatcher()
    }
    const turns = Stream.fromReadableStream({
      evaluate: () => steps,
      onError: identity
    }).pipe(
      Stream.runForEach((step) =>
        Effect.sync(() => {
          if (atWork === "Elsewhere") atWork = "OnTurn"
          step()
          if (atWork === "OnTurn") atWork = "Elsewhere"
        })
      ),
      // Nothing here errors the stream.
      Effect.catch(() => Effect.die(Invariant.make({ message: "The steps of a live read could not be read" }))),
      // An interrupted `work` still has its finalizers to run, and they need their turns.
      Effect.uninterruptible
    )
    return Effect.all(
      [
        work.pipe(Effect.provideService(Scheduler.Scheduler, scheduler), Effect.ensuring(Effect.sync(() => end()))),
        turns
      ],
      { concurrency: 2 }
    ).pipe(Effect.map(([done]) => done))
  })

/** One write, its failure logged here: the library closes the read on it and keeps the cause to itself. */
const written = (write: () => void): Effect.Effect<void, Socket.SocketError> =>
  Effect.sync(write).pipe(
    Effect.tapCause((cause) => Effect.logWarning("A live read could not write to its socket", cause)),
    Effect.catchDefect((cause) =>
      Effect.fail(Socket.SocketError.make({ reason: Socket.SocketWriteError.make({ cause }) }))
    )
  )

/** The code the library closes a read with when making or sending a push failed. */
const pushFailed = 1011

const closed = ({
  server,
  event: { code, reason }
}: {
  readonly server: Socket.WebSocketLike
  readonly event: Socket.CloseEvent
}): Effect.Effect<void, Socket.SocketError> =>
  written(() => server.close(code, reason)).pipe(
    Effect.tap(() => (code === pushFailed ? Effect.logError("A live read closed on a failed push") : Effect.void))
  )

/** What a frame is sent as: a socket takes no bytes over shared memory, so bytes go as a copy. */
const frame = (chunk: string | Uint8Array): string | Uint8Array<ArrayBuffer> =>
  P.isString(chunk) ? chunk : Uint8Array.from(chunk)

/**
 * The server's end as the library's socket. The writer sends at once: `Socket.fromWebSocket`'s own waits for a
 * reader, and a refused read writes its refusal without one.
 */
const socketOn = (server: Socket.WebSocketLike): Effect.Effect<Socket.Socket> =>
  Effect.map(Socket.fromWebSocket(Effect.succeed(server), { disableReconnects: true }), ({ reader }) =>
    Socket.make({
      reader,
      writer: Effect.succeed({
        write: (chunk) =>
          Socket.isCloseEvent(chunk) ? closed({ server, event: chunk }) : written(() => server.send(frame(chunk))),
        writeAll: (chunks) => written(() => A.forEach(chunks, (chunk) => server.send(frame(chunk))))
      })
    })
  )

/** `request` whose upgrade is `upgrade`, and stays so on every copy made of it. */
const upgradable = ({
  request,
  upgrade
}: {
  readonly request: HttpServerRequest.HttpServerRequest
  readonly upgrade: Effect.Effect<Socket.Socket>
}): HttpServerRequest.HttpServerRequest =>
  Object.create(request, {
    upgrade: { value: upgrade },
    upgradeWith: { value: () => upgrade },
    modify: {
      value: (changes: Parameters<typeof request.modify>[0]) =>
        upgradable({ request: request.modify(changes), upgrade })
    }
  })

/**
 * Starts one live read on a socket: what its request is answered, as soon as there is an answer, and the fiber that
 * goes on serving the read, which ends when the read or its socket does.
 *
 * **Details**
 *
 * The answer is the 101 once the read asks for its socket, or whatever `member` answered instead of asking.
 *
 * A client that leaves before the 101 reaches it closes nothing the server can see. Its read then runs until the
 * session's verdict is due again, within a minute, and ends there.
 *
 * **Gotchas**
 *
 * A plain function, not an `Effect.fn`: a bundler cannot drop a call made as the module loads, and would keep this
 * one in a deployed Worker that never serves a read here.
 *
 * @category constructors
 */
export const served = ({
  call,
  member,
  ends
}: {
  readonly call: MemberCall
  readonly member: ModelsShape["member"]
  readonly ends: () => SocketEnds
}): Effect.Effect<{
  readonly answer: Effect.Effect<HttpServerResponse.HttpServerResponse>
  readonly serving: Fiber.Fiber<boolean>
}> =>
  Deferred.make<HttpServerResponse.HttpServerResponse>().pipe(
    Effect.flatMap((answered) => {
      const upgrade = Effect.suspend(() => {
        const { server, answer } = ends()
        return Effect.tap(socketOn(server), () =>
          Deferred.succeed(answered, HttpServerResponse.raw(answer, { status: answer.status }))
        )
      })
      return onOwnTurns(member({ ...call, request: upgradable({ request: call.request, upgrade }) })).pipe(
        // After the 101 there is no answer left to carry a fault. A failed push does not reach here: the library
        // closes the socket on it, which the writer logs.
        Effect.tapCause((cause) =>
          Cause.hasDies(cause) ? Effect.logError("A live read ended on a fault", cause) : Effect.void
        ),
        Deferred.into(answered),
        // The request is over once it is answered, and the read is not: its fiber lives on in the detached scope.
        Effect.forkDetach,
        Effect.map((serving) => ({ answer: Deferred.await(answered), serving }))
      )
    })
  )

/**
 * The models with every live read served on a socket made by `ends`. Calls pass as they are.
 *
 * @category layers
 */
export const liveReadsOn = (ends: () => SocketEnds) =>
  Layer.effect(
    Models,
    Effect.gen(function* () {
      const models = yield* Models
      const usageServer: ModelsShape["usageServer"] = models.usageServer
      const catalogServer: ModelsShape["catalogServer"] = models.catalogServer
      const catalogMember: ModelsShape["catalogMember"] = models.catalogMember
      const member: ModelsShape["member"] = (call) =>
        O.isNone(call.addressedMember)
          ? models.member(call)
          : Effect.flatMap(served({ call, member: models.member, ends }), ({ answer }) => answer)
      return Models.of({ usageServer, catalogServer, catalogMember, member })
    })
  )
