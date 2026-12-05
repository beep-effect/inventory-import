/**
 * A forward proxy for one install, as the Python script this command replaced had one: it listens on a free port of
 * 127.0.0.1, tunnels a `CONNECT` to every host but the library's registry (and its subdomains), refuses the registry
 * and any plain HTTP request with a 403, and remembers every host asked for. A tunnel ends when either side closes, or
 * when neither has sent anything for 300 seconds.
 *
 * Built on Effect's sockets (`@effect/platform-bun`'s socket server and TCP client), as `journey` probes a port.
 *
 * @packageDocumentation
 */

import * as BunSocket from "@effect/platform-bun/BunSocket"
import * as BunSocketServer from "@effect/platform-bun/BunSocketServer"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as NetAddress from "effect/net/NetAddress"
import type * as Socket from "effect/socket/Socket"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { $I } from "../../internal/identity.ts"
import type { ProxyVerdict } from "./Alchemy.schema.ts"
import { ProxyAsked } from "./Alchemy.schema.ts"
import { registryHost } from "./AlchemyPin.rules.ts"

/** A proxy that is listening: its port, and every request it was sent so far. */
export interface OpenProxy {
  readonly port: number
  readonly asked: Effect.Effect<ReadonlyArray<ProxyAsked>>
}

/** What the proxy does. */
export interface RefusingProxyShape {
  /** A proxy listening until the scope closes. */
  readonly open: Effect.Effect<OpenProxy, RepoError, Scope.Scope>
}

const refusal = new TextEncoder().encode("HTTP/1.1 403 Forbidden\r\ncontent-length: 0\r\n\r\n")
const established = new TextEncoder().encode("HTTP/1.1 200 Connection Established\r\n\r\n")
const latin1 = new TextDecoder("latin1")
const idle = Duration.seconds(300)

/** Chunks of a socket as bytes, one array. */
const joined = (chunks: ReadonlyArray<Uint8Array | string>): Uint8Array => {
  const bytes = A.map(chunks, (chunk) => (typeof chunk === "string" ? new TextEncoder().encode(chunk) : chunk))
  const whole = new Uint8Array(A.reduce(bytes, 0, (size, chunk) => size + chunk.length))
  A.reduce(bytes, 0, (at, chunk) => {
    whole.set(chunk, at)
    return at + chunk.length
  })
  return whole
}

/** A request's head read whole (up to its blank line), with what came after it; nothing when the client went away. */
const headOf = Effect.fnUntraced(function* ({
  reader,
  read
}: {
  readonly reader: Socket.Reader
  readonly read: Uint8Array
}): Effect.fn.Return<O.Option<{ readonly head: string; readonly rest: Uint8Array }>> {
  const text = latin1.decode(read)
  const end = Str.indexOf("\r\n\r\n")(text)
  if (O.isSome(end)) return O.some({ head: Str.slice(0, end.value)(text), rest: read.subarray(end.value + 4) })
  const piece = yield* reader.pull.pipe(Effect.option)
  if (O.isNone(piece)) return O.none()
  return yield* headOf({ reader, read: joined([read, ...piece.value]) })
})

/** Everything one side sends, written to the other, until it closes or is idle for 300 seconds. */
const pumped = ({ from, to }: { readonly from: Socket.Reader; readonly to: Socket.Writer }) =>
  Effect.forever(
    from.pull.pipe(
      Effect.timeoutOrElse({ duration: idle, orElse: () => Effect.fail("idle") }),
      Effect.flatMap((chunks) => to.writeAll(chunks))
    )
  )

/** A host the proxy refuses: the registry, or a host under it. */
const RegistryHost = S.String.check(
  S.makeFilter((host: string) => host === registryHost || Str.endsWith(`.${registryHost}`)(host), {
    expected: `${registryHost} or a host under it`
  })
).pipe(
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** A port as a request writes it: digits with an optional sign, spaces around them allowed, read as a whole number. */
const PortText = S.String.check(S.isPattern(/^\s*[+-]?\d+\s*$/)).pipe(
  S.decodeTo(
    S.Int,
    SchemaTransformation.transform({
      decode: (text: string) => Number.parseInt(text, 10),
      encode: (port: number) => `${port}`
    })
  ),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * What a client asked for, read from its request's first line: a tunnel to a host and port (`CONNECT host:port`), or
 * any other request, by its target. A port that is not a whole number is none: the tunnel is not opened.
 */
const Request = S.TaggedUnion({
  Connect: { host: S.String, port: S.Option(S.Int) },
  Plain: { target: S.String }
})

/** The request a head's first line asks for; a `CONNECT` target without a colon has no host. */
const requestOf = (head: string) => {
  const words = Str.split(A.headNonEmpty(Str.split(head, "\r\n")), " ")
  const target = O.getOrElse(A.get(words, 1), () => "")
  if (A.headNonEmpty(words) !== "CONNECT") return Request.cases.Plain.make({ target })
  const colon = Str.lastIndexOf(":")(target)
  return Request.cases.Connect.make({
    host: O.match(colon, { onNone: () => "", onSome: (at) => Str.slice(0, at)(target) }),
    port: PortText.decodeOption(Str.slice(O.match(colon, { onNone: () => 0, onSome: (at) => at + 1 }))(target))
  })
}

/**
 * The proxy that refuses the library's registry.
 *
 * @category services
 */
export class RefusingProxy extends Context.Service<RefusingProxy, RefusingProxyShape>()($I.id("RefusingProxy")) {
  /** Over Bun's sockets. */
  static readonly layer = Layer.sync(RefusingProxy, () => {
    const open: RefusingProxyShape["open"] = Effect.gen(function* () {
      const server = yield* BunSocketServer.make({ port: 0, host: "127.0.0.1" }).pipe(
        Effect.mapError((cause) =>
          RepoError.make({ path: "127.0.0.1", message: `the proxy could not listen: ${Formatter.format(cause)}` })
        )
      )
      if (!NetAddress.isInetAddress(server.address))
        return yield* RepoError.make({ path: "127.0.0.1", message: "the proxy was given no port" })
      const asked = yield* Ref.make<ReadonlyArray<ProxyAsked>>([])
      const remember: {
        (host: string): (verdict: ProxyVerdict) => Effect.Effect<void>
        (verdict: ProxyVerdict, host: string): Effect.Effect<void>
      } = dual(2, (verdict: ProxyVerdict, host: string) =>
        Ref.update(asked, A.append(ProxyAsked.make({ verdict, host })))
      )

      const serve = Effect.fn("RefusingProxy.serve")(
        function* (client: Socket.Socket): Effect.fn.Return<void, Socket.SocketError | string, Scope.Scope> {
          const reader = yield* client.reader
          const writer = yield* client.writer
          const request = yield* headOf({ reader, read: new Uint8Array(0) })
          if (O.isNone(request)) return
          const asks = requestOf(request.value.head)
          if (Request.guards.Plain(asks)) {
            yield* remember("RefusedPlainHttp", asks.target)
            return yield* writer.write(refusal)
          }
          const { host } = asks
          if (RegistryHost.is(host)) {
            yield* remember("Refused", host)
            return yield* writer.write(refusal)
          }
          yield* remember("Reached", host)
          if (O.isNone(asks.port)) return
          const upstream = yield* BunSocket.makeNet({
            host,
            port: asks.port.value,
            openTimeout: Duration.seconds(60)
          })
          const upstreamReader = yield* upstream.reader
          const upstreamWriter = yield* upstream.writer
          yield* writer.write(established)
          if (request.value.rest.byteLength > 0) yield* upstreamWriter.write(request.value.rest)
          return yield* Effect.raceFirst(
            pumped({ from: reader, to: upstreamWriter }),
            pumped({ from: upstreamReader, to: writer })
          )
        },
        Effect.scoped,
        Effect.ignore({ log: "Debug", message: "a request to the proxy ended in a failure" })
      )

      yield* Effect.forkScoped(server.run(serve))
      return { port: server.address.port, asked: Ref.get(asked) }
    })
    return RefusingProxy.of({ open })
  })
}
