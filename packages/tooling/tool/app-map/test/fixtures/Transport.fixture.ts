/**
 * Count connections and datagrams independently of browser events and HTTP handlers.
 * @packageDocumentation
 */

import * as Datagram from "node:dgram"
import * as Net from "node:net"

import * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"

const host = "127.0.0.1"
const unavailable = "Could not bind the transport probe."

/** Share one numeric port between TCP and UDP, then prove both counters before handing them to Chrome. */
export const transportProbe = Effect.fn("Fixture.transportProbe")(function* (): Effect.fn.Return<
  {
    readonly port: number
    readonly arrivals: ReadonlyArray<string>
  },
  string,
  Scope.Scope
> {
  const arrivals: string[] = []
  const tcp = Net.createServer((socket) => {
    arrivals.push("tcp")
    socket.destroy()
  })
  yield* Effect.acquireRelease(
    Effect.callback<void, string>((resume) => {
      const failed = () => resume(Effect.fail(unavailable))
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
  if (address === null || typeof address === "string") return yield* Effect.fail(unavailable)
  const { port } = address
  const udp = Datagram.createSocket("udp4")
  udp.on("message", () => arrivals.push("udp"))
  yield* Effect.acquireRelease(
    Effect.callback<void, string>((resume) => {
      const failed = () => resume(Effect.fail(unavailable))
      udp.once("error", failed)
      udp.bind(port, host, () => {
        udp.off("error", failed)
        resume(Effect.void)
      })
    }),
    () =>
      Effect.callback<void>((resume) => {
        udp.close(() => resume(Effect.void))
      })
  )
  yield* Effect.callback<void, string>((resume) => {
    const client = Net.connect({ host, port })
    client.once("error", () => resume(Effect.fail(unavailable)))
    client.once("close", () => resume(Effect.void))
    return Effect.sync(() => {
      client.destroy()
    })
  })
  yield* Effect.callback<void, string>((resume) => {
    udp.once("message", () => resume(Effect.void))
    udp.send("control", port, host, (error) => {
      if (error !== null) resume(Effect.fail(unavailable))
    })
  })
  return { port, arrivals }
})
