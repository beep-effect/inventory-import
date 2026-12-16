/**
 * A live read of the models held in the site Worker's memory, on a socket and a member Api that stand in for
 * workerd's and the library's. A step another request wakes runs on the read's own turns. The answer comes before
 * the read ends. A refusal is written with no reader on the socket. Once the socket closes, the read, its turns and
 * the wait between them have ended.
 *
 * **Details**
 *
 * Node keeps no I/O to a request, so the stand-in shows where a step runs, not that workerd accepts it. The slow test
 * of the same name reads real sockets on the development server.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Socket from "effect/socket/Socket"
import * as TestConsole from "effect/testing/TestConsole"

import { throwInTest } from "@beep/test-throw"

import { MemberId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"

import { onOwnTurns, served } from "../../src/server/MemberSocket.layer.ts"
import type { ModelsShape } from "../../src/server/Models.service.ts"
import { testOrigin } from "./support/app.ts"

/** A runtime's socket: what the server sent and closed with, and a way for the client to go. */
const runtimeSocket = () => {
  const events = new EventTarget()
  const said: Array<string | number | undefined> = []
  const server: Socket.WebSocketLike = {
    readyState: 1,
    addEventListener: (type, listener, options) => events.addEventListener(type, listener, options),
    removeEventListener: (type, listener) => events.removeEventListener(type, listener),
    send: (data) => void said.push(String(data)),
    close: (code) => void said.push(code)
  }
  return {
    said,
    clientGoes: () => events.dispatchEvent(Object.assign(new Event("close"), { code: 1000, reason: "" })),
    ends: () => ({ server, answer: new Response(null, { status: 204 }) })
  }
}

const call = {
  model: "catalog" as const,
  request: HttpServerRequest.fromWeb(new Request(`${testOrigin}/api/model/catalog/member?member=mem_dana`)),
  addressedMember: O.some(MemberId.make("mem_dana"))
}

describe("onOwnTurns", () => {
  it.effect(
    "runs a step another request wakes on the fiber that holds the work, never inside the waker",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const woken = yield* Deferred.make<string>()
      const waiting = yield* Deferred.make<void>()
      const ran: Array<string> = []
      const held = yield* Deferred.succeed(waiting, undefined).pipe(
        Effect.andThen(Deferred.await(woken)),
        Effect.map((word) => ran.push(word)),
        onOwnTurns,
        Effect.forkChild
      )
      yield* Deferred.await(waiting)
      yield* Effect.yieldNow
      // The waker resumes whoever waits inside its own call.
      Deferred.doneUnsafe(woken, Exit.succeed("pushed"))
      expect(ran).toEqual([])
      yield* Fiber.join(held)
      expect(ran).toEqual(["pushed"])
    })
  )

  it.effect(
    "ends with its work, whether the work answers, fails or is interrupted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const answered = yield* Effect.succeed("answered").pipe(onOwnTurns)
      expect(answered).toBe("answered")
      const refused = yield* Effect.fail("refused").pipe(onOwnTurns, Effect.flip)
      expect(refused).toBe("refused")
      const finalized = yield* Deferred.make<boolean>()
      const started = yield* Deferred.make<void>()
      const held = yield* Deferred.succeed(started, undefined).pipe(
        Effect.andThen(Effect.never),
        Effect.ensuring(Effect.andThen(Effect.yieldNow, Deferred.succeed(finalized, true))),
        onOwnTurns,
        Effect.forkChild
      )
      yield* Deferred.await(started)
      yield* Fiber.interrupt(held)
      const cleaned = yield* Deferred.isDone(finalized)
      expect(cleaned).toBe(true)
    })
  )

  it.effect(
    "leaves a fiber the work started running after the work has ended",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const go = yield* Deferred.make<void>()
      const delivering = yield* Deferred.await(go).pipe(
        Effect.andThen(Effect.yieldNow),
        Effect.as("delivered"),
        Effect.forkDetach,
        onOwnTurns
      )
      yield* Deferred.succeed(go, undefined)
      const delivered = yield* Fiber.join(delivering)
      expect(delivered).toBe("delivered")
    })
  )
})

describe("a live read served on a socket", () => {
  it.effect(
    "answers at once, delivers what is pushed later, and has ended once the client goes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const socket = runtimeSocket()
      const pushes = yield* Queue.unbounded<string>()
      const left = yield* Deferred.make<void>()
      // As the library serves one: it pushes until the read ends or the client goes, and only then answers.
      const member: ModelsShape["member"] = Effect.fnUntraced(function* ({
        request
      }): Effect.fn.Return<HttpServerResponse.HttpServerResponse> {
        const { reader, writer } = yield* request.modify({ url: "/catalog/member" }).upgrade.pipe(Effect.orDie)
        yield* Effect.gen(function* () {
          const { write } = yield* writer
          const { pull } = yield* reader
          const pushing = Queue.take(pushes).pipe(Effect.flatMap(write), Effect.forever)
          return yield* pull.pipe(Effect.forever, Effect.raceFirst(pushing))
        }).pipe(Effect.scoped, Effect.ignore, Effect.ensuring(Deferred.succeed(left, undefined)))
        return HttpServerResponse.empty({ status: 101 })
      })
      const { answer, serving } = yield* served({ call, member, ends: socket.ends })
      const answered = yield* answer
      expect(answered.status).toBe(204)
      const leftEarly = yield* Deferred.isDone(left)
      expect(leftEarly).toBe(false)

      yield* Queue.offerAll(pushes, ["first", "second"])
      yield* Effect.yieldNow.pipe(Effect.repeat({ until: () => A.length(socket.said) === 2 }))
      expect(socket.said).toEqual(["first", "second"])

      socket.clientGoes()
      yield* Fiber.join(serving)
      const leftAtEnd = yield* Deferred.isDone(left)
      expect(leftAtEnd).toBe(true)
    })
  )

  it.effect(
    "writes a refusal and its close with no reader on the socket",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const socket = runtimeSocket()
      const member: ModelsShape["member"] = ({ request }) =>
        request.upgrade.pipe(
          Effect.flatMap(({ writer }) => writer),
          Effect.flatMap(({ write }) => Effect.andThen(write("refused"), write(new Socket.CloseEvent(1000, "")))),
          Effect.orDie,
          Effect.as(HttpServerResponse.empty({ status: 101 })),
          Effect.scoped
        )
      const { answer, serving } = yield* served({ call, member, ends: socket.ends })
      yield* answer
      yield* Fiber.join(serving)
      expect(socket.said).toEqual(["refused", 1000])
    })
  )

  it.effect(
    "logs the fault of a read that ends on one after its answer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const member: ModelsShape["member"] = ({ request }) =>
        request.upgrade.pipe(Effect.orDie, Effect.andThen(Effect.die(Invariant.make({ message: "the store is gone" }))))
      const { answer, serving } = yield* served({ call, member, ends: runtimeSocket().ends })
      const answered = yield* answer
      expect(answered.status).toBe(204)
      yield* Fiber.join(serving)
      const lines = yield* TestConsole.logLines
      expect(A.join(A.map(lines, String), "\n")).toContain("the store is gone")
    })
  )

  it.effect(
    "logs a push that could not be sent, and the close it ends in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const socket = runtimeSocket()
      const ends = () => {
        const { server, answer } = socket.ends()
        const send = () => throwInTest(new TypeError("the socket belongs to another request"))
        return { server: { ...server, send }, answer }
      }
      // As the library ends one: it drops the cause and closes with 1011.
      const member: ModelsShape["member"] = ({ request }) =>
        request.upgrade.pipe(
          Effect.flatMap(({ writer }) => writer),
          Effect.flatMap(({ write }) =>
            write("pushed").pipe(Effect.catchCause(() => write(new Socket.CloseEvent(1011, "could not push"))))
          ),
          Effect.ignore,
          Effect.as(HttpServerResponse.empty({ status: 101 })),
          Effect.scoped
        )
      const { serving } = yield* served({ call, member, ends })
      yield* Fiber.join(serving)
      expect(socket.said).toEqual([1011])
      const logged = yield* TestConsole.logLines
      const lines = A.join(A.map(logged, String), "\n")
      expect(lines).toContain("the socket belongs to another request")
      expect(lines).toContain("A live read closed on a failed push")
    })
  )

  it.effect(
    "answers what the member Api answered when it asks for no socket",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const member: ModelsShape["member"] = () => Effect.succeed(HttpServerResponse.empty({ status: 400 }))
      const { answer } = yield* served({ call, member, ends: runtimeSocket().ends })
      const answered = yield* answer
      expect(answered.status).toBe(400)
    })
  )
})
