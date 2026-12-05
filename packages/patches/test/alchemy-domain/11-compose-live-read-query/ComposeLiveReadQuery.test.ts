/**
 * Without this patch, the live-read transport appends a second question mark and the server cannot read its request.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as RpcClient from "effect/rpc/RpcClient"
import type * as RpcMessage from "effect/rpc/RpcMessage"
import * as Socket from "effect/socket/Socket"

import * as Domain from "@alchemy.run/domain"

import { UnknownValue } from "@beep/schema/Wire"

const { Request } = Data.taggedEnum<RpcMessage.RequestEncoded>()

it.effect.each([
  { address: "https://test.invalid/model/member?member=mem_ana" },
  { address: "/model/member?member=mem_ana&read=older&read=duplicate#tab" }
])(
  "adds a single live read beside existing query options in $address",
  Effect.fnUntraced(function* ({ address }): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
    const opened = yield* Deferred.make<string>()
    const socket: Socket.WebSocketLike = {
      readyState: 1,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      close: () => undefined,
      send: () => undefined
    }
    const transport = yield* Layer.build(
      Domain.protocolWebSocket(address).pipe(
        Layer.provide(
          Layer.mergeAll(
            Layer.succeed(
              HttpClient.HttpClient,
              HttpClient.make((request) => Effect.succeed(HttpClientResponse.fromWeb(request, new Response())))
            ),
            Layer.succeed(Socket.WebSocketConstructor, (url) => {
              Deferred.doneUnsafe(opened, Effect.succeed(url))
              return socket
            })
          )
        )
      )
    )
    const protocol = Context.get(transport, RpcClient.Protocol)
    yield* Effect.forkScoped(
      protocol.send(0, Request({ id: "request", tag: "Entry.watch", payload: { key: "key" }, headers: [] }))
    )
    const raw = yield* Deferred.await(opened)
    const upgrade = new URL(raw, "wss://test.invalid")
    expect([upgrade.pathname, upgrade.searchParams.getAll("member")]).toEqual(["/model/member", ["mem_ana"]])
    expect(raw).not.toContain("#")
    const readFrames = upgrade.searchParams.getAll("read")
    expect(readFrames).toHaveLength(1)
    const decoded = yield* UnknownValue.FromJson.decodeUnknownEffect(readFrames[0])
    expect(decoded).toEqual({ id: "request", tag: "Entry.watch", payload: { key: "key" } })
  })
)
