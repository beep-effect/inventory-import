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
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as NetAddress from "effect/net/NetAddress"
import type * as Socket from "effect/socket/Socket"

import { $RepoCliId } from "@beep/identity/packages"

import { RepoError } from "../../Cli.errors.ts"
import type { ProxyVerdict } from "./Alchemy.schema.ts"
import { ProxyAsked } from "./Alchemy.schema.ts"
import { registryHost } from "./AlchemyPin.rules.ts"

const $I = $RepoCliId.create("commands/Alchemy/RefusingProxy.service")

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

/** Whether a host is the registry or under it. */
const isRegistry = (host: string): boolean => host === registryHost || Str.endsWith(`.${registryHost}`)(host)

/**
 * The proxy that refuses the library's registry.
 *
 * @category services
 */
export class RefusingProxy extends Context.Service<RefusingProxy, RefusingProxyShape>()($I`RefusingProxy`) {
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
          const words = Str.split(
            O.getOrElse(A.head(Str.split(request.value.head, "\r\n")), () => ""),
            " "
          )
          const target = O.getOrElse(A.get(words, 1), () => "")
          if (!O.contains(A.head(words), "CONNECT")) {
            yield* remember("refused, plain HTTP", target)
            return yield* writer.write(refusal)
          }
          const colon = O.getOrElse(Str.lastIndexOf(":")(target), () => -1)
          const host = colon === -1 ? "" : Str.slice(0, colon)(target)
          if (isRegistry(host)) {
            yield* remember("refused", host)
            return yield* writer.write(refusal)
          }
          yield* remember("reached", host)
          const port = Str.slice(colon + 1)(target)
          if (!/^\s*[+-]?\d+\s*$/.test(port)) return
          const upstream = yield* BunSocket.makeNet({
            host,
            port: Number.parseInt(port, 10),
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
