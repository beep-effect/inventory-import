/**
 * A Worker that serves one live read as the development site does: a word posted by one request is pushed to the
 * socket another request opened. Between the two the read asks the Worker's cache, as the library's asks the database
 * to judge its member again. workerd drops such a wait with the request that started it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { MemberId } from "@inventory/kernel/Ids"

import { served } from "../../../src/server/MemberSocket.layer.ts"
import type { ModelsShape } from "../../../src/server/Models.service.ts"

const words = Effect.runSync(Queue.unbounded<string>())

/** A wait on I/O of the Worker's own; nothing is ever kept there. */
const looksUp = Effect.promise(() => caches.default.match("https://member.test/session"))

const member: ModelsShape["member"] = ({ request }) =>
  request.upgrade.pipe(
    Effect.flatMap(({ writer }) => writer),
    Effect.flatMap(({ write }) => Queue.take(words).pipe(Effect.tap(looksUp), Effect.flatMap(write), Effect.forever)),
    Effect.orDie,
    Effect.scoped
  )

const ends = () => {
  const { 0: client, 1: server } = new WebSocketPair()
  server.accept()
  return { server, answer: new Response(null, { status: 101, webSocket: client }) }
}

export default {
  fetch(request: Request): Promise<Response> {
    return Effect.runPromise(
      request.headers.get("upgrade") === "websocket"
        ? served({
            call: {
              model: "catalog",
              request: HttpServerRequest.fromWeb(request),
              addressedMember: O.some(MemberId.make("mem_dana"))
            },
            member,
            ends
          }).pipe(
            Effect.flatMap(({ answer }) => answer),
            Effect.map((answer) => HttpServerResponse.toWeb(answer))
          )
        : Effect.promise(() => request.text()).pipe(
            Effect.flatMap((word) => Queue.offer(words, word)),
            Effect.as(new Response(null, { status: 204 }))
          )
    )
  }
}
