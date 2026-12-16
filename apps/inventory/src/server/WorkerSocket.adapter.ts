/**
 * The WebSocket workerd gives a live read. It is apart from what serves the read, which a test runs on Node with a
 * socket of its own.
 *
 * @packageDocumentation
 */

import type { SocketEnds } from "./MemberSocket.layer.ts"

/**
 * A socket of workerd's own: the server's end accepted, the client's carried by the 101. It runs on workerd alone.
 *
 * @category constructors
 */
export const socketEnds = (): SocketEnds => {
  const { 0: client, 1: server } = new WebSocketPair()
  server.accept()
  return { server, answer: new Response(null, { status: 101, webSocket: client }) }
}
