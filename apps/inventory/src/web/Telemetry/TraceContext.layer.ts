/**
 * Enables browser request spans and their `traceparent` headers once telemetry exporters are active.
 * Sending the header earlier leaves a Worker span pointing to a browser span the collector never receives.
 * A Tempo sample showed 38 of 96 traces with a missing parent. Development sessions with DevTools enabled
 * keep spans from the first request so the panel can display them, even before an exporter connects.
 *
 * **Details**
 *
 * It is read from the runtime by every client the page runs there, the API client's own included, so no client needs
 * to be built differently. A model's client is the exception: its protocol (Effect RPC) puts the caller's span in
 * every call it sends and in a live read's address, past the HTTP client's switch, so its protocol is given the same
 * switch (`traceContextHeld`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as Struct from "effect/Struct"
import * as HttpClient from "effect/http/HttpClient"
import * as RpcClient from "effect/rpc/RpcClient"
import type * as RpcClientError from "effect/rpc/RpcClientError"
import type * as RpcMessage from "effect/rpc/RpcMessage"

import { BrowserSettings, publicSettings } from "@/Runtime/Settings.config"

let sending = false

/**
 * From now on the page's requests get spans and send their trace context. Called when exporters are plugged in.
 *
 * @category programs
 */
export const sendTraceContext = () => {
  sending = true
}

/** Whether the page holds its trace context back now: until `sendTraceContext`, unless DevTools is on. */
const heldBack = (settings: BrowserSettings["Service"]) => (): boolean =>
  !sending && !(import.meta.env.DEV && settings.effectDevTools)

/**
 * Until `sendTraceContext`, the page's requests make no span and send no trace context (unless DevTools is on).
 *
 * @category layers
 */
export const traceContextGate = BrowserSettings.pipe(
  Effect.map(heldBack),
  Layer.effect(HttpClient.TracerDisabledWhen),
  Layer.provide(publicSettings)
)

/** A model's call as it is sent, without the caller's span: the server's span for it then starts a trace of its own. */
const withoutTrace = Match.type<RpcMessage.FromClientEncoded>().pipe(
  Match.withReturnType<RpcMessage.FromClientEncoded>(),
  Match.tag("Request", (request) => Struct.omit(request, ["traceId", "spanId", "sampled"])),
  Match.orElse((other) => other)
)

/**
 * A model's protocol (`Domain.protocolWebSocket`, or in process in a test) with the page's switch on its trace
 * context: until `sendTraceContext` every call and live read it sends leaves without the caller's span, so the model's
 * Worker names no parent that no collector received (its `Domain.send` and `Domain.read` spans start their own trace);
 * from then on each carries the page's span, and the Worker's spans continue the page's trace. The span the page makes
 * for a call before then is the switching tracer's, which sends nothing until exporters are plugged
 * in. With DevTools on in development the trace context is sent from the start, as the HTTP client's is.
 *
 * @category combinators
 */
export const traceContextHeld = <E, R>(
  protocol: Layer.Layer<RpcClient.Protocol, E, R>
): Layer.Layer<RpcClient.Protocol, E, R> =>
  Layer.effect(
    RpcClient.Protocol,
    Effect.gen(function* () {
      const inner = yield* RpcClient.Protocol
      const settings = yield* BrowserSettings
      const held = heldBack(settings)
      return RpcClient.Protocol.of({
        ...inner,
        send: Effect.fnUntraced(function* (clientId, message, transferables): Effect.fn.Return<
          void,
          RpcClientError.RpcClientError
        > {
          return yield* inner.send(clientId, held() ? withoutTrace(message) : message, transferables)
        })
      })
    })
  ).pipe(Layer.provide(Layer.merge(protocol, publicSettings)))
