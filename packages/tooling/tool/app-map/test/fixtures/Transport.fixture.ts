/**
 * Count connections and datagrams independently of browser events and HTTP handlers.
 * @packageDocumentation
 */

import * as Datagram from "node:dgram"
import * as Net from "node:net"

import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as MutableRef from "effect/MutableRef"
import * as P from "effect/Predicate"
import * as Scope from "effect/Scope"

const host = "127.0.0.1"

interface Probe {
  readonly port: number
  readonly arrivals: ReadonlyArray<string>
}

interface Pair extends Probe {
  readonly udp: Datagram.Socket
}

interface Failure {
  readonly step: string
  readonly code: string
}

const failure =
  (step: string) =>
  (error: Error): Failure => ({
    step,
    code: P.hasProperty(error, "code") ? String(error.code) : error.message
  })

const describeFailure = (error: Failure) => "Transport probe " + error.step + " failed (" + error.code + ")."

// Register cleanup before bind. Even a socket whose bind fails still owns a handle.
const bindUdp = Effect.fnUntraced(function* (port: number): Effect.fn.Return<Datagram.Socket, Failure, Scope.Scope> {
  const udp = yield* Effect.acquireRelease(
    Effect.sync(() => Datagram.createSocket("udp4")),
    (socket) =>
      Effect.callback<void>((resume) => {
        socket.close(() => resume(Effect.void))
      })
  )
  yield* Effect.callback<void, Failure>((resume) => {
    const failed = (error: Error) => resume(Effect.fail(failure("UDP bind")(error)))
    udp.once("error", failed)
    udp.bind(port, host, () => {
      udp.off("error", failed)
      resume(Effect.void)
    })
  })
  return udp
})

interface Listener {
  readonly tcp: Net.Server
  readonly port: number
}

type BeforeBind = (listener: Listener) => Effect.Effect<void, Failure>

const bindPair = Effect.fnUntraced(function* (beforeBind: BeforeBind): Effect.fn.Return<Pair, Failure, Scope.Scope> {
  const arrivals: string[] = []
  const tcp = Net.createServer((socket) => {
    arrivals.push("tcp")
    socket.destroy()
  })
  yield* Effect.acquireRelease(
    Effect.callback<void, Failure>((resume) => {
      const failed = (error: Error) => resume(Effect.fail(failure("TCP listen")(error)))
      tcp.once("error", failed)
      tcp.listen({ host, port: 0 }, () => {
        tcp.off("error", failed)
        resume(Effect.void)
      })
    }),
    () =>
      Effect.callback<void>((resume) => {
        tcp.close(() => resume(Effect.void))
      })
  )
  const address = tcp.address()
  if (address === null || typeof address === "string")
    return yield* Effect.fail({ step: "TCP listen", code: "NO_INET_ADDRESS" })
  const { port } = address
  yield* beforeBind({ tcp, port })
  const udp = yield* bindUdp(port)
  udp.on("message", () => arrivals.push("udp"))
  return { port, arrivals, udp }
})

// TCP port zero only finds a free TCP port. Close both handles before asking for another number.
const attempt = Effect.fnUntraced(function* (beforeBind: BeforeBind): Effect.fn.Return<Pair, Failure, Scope.Scope> {
  const parent = yield* Effect.scope
  const scope = yield* Scope.fork(parent)
  return yield* bindPair(beforeBind).pipe(
    Scope.provide(scope),
    Effect.onError((cause) => Scope.close(scope, Exit.failCause(cause)))
  )
})

const probe = Effect.fnUntraced(function* (beforeBind: BeforeBind): Effect.fn.Return<Probe, Failure, Scope.Scope> {
  const { port, arrivals, udp } = yield* attempt(beforeBind).pipe(
    Effect.retry({ times: 4, while: (error: Failure) => error.step === "UDP bind" && error.code === "EADDRINUSE" })
  )
  yield* Effect.callback<void, Failure>((resume) => {
    const client = Net.connect({ host, port })
    client.once("error", (error) => resume(Effect.fail(failure("TCP control")(error))))
    client.once("close", () => resume(Effect.void))
    return Effect.sync(() => {
      client.destroy()
    })
  })
  yield* Effect.callback<void, Failure>((resume) => {
    const failed = (error: Error) => resume(Effect.fail(failure("UDP control")(error)))
    udp.once("error", failed)
    udp.once("message", () => {
      udp.off("error", failed)
      resume(Effect.void)
    })
    udp.send("control", port, host, (error) => {
      if (error !== null) failed(error)
    })
  })
  return { port, arrivals }
})

/** Share one numeric port between TCP and UDP, then prove both counters before handing them to Chrome. */
export const transportProbe = Effect.fn("Fixture.transportProbe")(function* (): Effect.fn.Return<
  Probe,
  string,
  Scope.Scope
> {
  return yield* probe(() => Effect.void).pipe(Effect.mapError(describeFailure))
})

/** Keep UDP on the first TCP choice occupied beyond the failed attempt, through the replacement controls. */
export const occupiedUdpTrial = Effect.fn("Fixture.occupiedUdpTrial")(function* (): Effect.fn.Return<
  Probe & { readonly occupiedPort: number; readonly firstListening: boolean },
  string,
  Scope.Scope
> {
  const owner = yield* Effect.scope
  const held = MutableRef.make<Listener | undefined>(undefined)
  const replacement = yield* probe((listener) => {
    if (MutableRef.get(held) !== undefined) return Effect.void
    return bindUdp(listener.port).pipe(
      Scope.provide(owner),
      Effect.map(() => {
        MutableRef.set(held, listener)
      })
    )
  }).pipe(Effect.mapError(describeFailure))
  const first = MutableRef.get(held)
  if (first === undefined) return yield* Effect.fail("The UDP collision was not exercised.")
  return { ...replacement, occupiedPort: first.port, firstListening: first.tcp.listening }
})
