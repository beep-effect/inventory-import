/**
 * When Agent Auth is active, {@link AgentConfigurationRoute} forwards public discovery requests from
 * `/.well-known/agent-configuration` to the `/api/auth` mount of {@link BetterAuth}.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import type { BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuth } from "@beep/better-auth/BetterAuth"

import { Invariant } from "@inventory/kernel/Invariant"

import { agentConfigurationAuthPath, agentConfigurationPath } from "./AgentAuth.config.ts"

const answerConfiguration = (auth: BetterAuthShape) =>
  Effect.fn("AgentConfiguration.call")(function* (
    request: HttpServerRequest.HttpServerRequest
  ): Effect.fn.Return<HttpServerResponse.HttpServerResponse> {
    const web = yield* HttpServerRequest.toWeb(request).pipe(
      Effect.catch(() =>
        Effect.die(Invariant.make({ message: "An Agent Auth configuration request was not a web request" }))
      )
    )
    const forwarded = new Request(new URL(agentConfigurationAuthPath, web.url), {
      method: "GET",
      headers: web.headers
    })
    return yield* auth.handle(forwarded).pipe(
      Effect.map(HttpServerResponse.fromWeb),
      Effect.catchTag("BetterAuthError", () => Effect.succeed(HttpServerResponse.empty({ status: 503 })))
    )
  })

/**
 * `GET /.well-known/agent-configuration`: serves Agent Auth's discovery document when configured by forwarding
 * {@link agentConfigurationPath} to {@link agentConfigurationAuthPath} through {@link BetterAuth}.
 *
 * @category layers
 */
export const AgentConfigurationRoute = HttpRouter.use(
  Effect.fn("AgentConfiguration.mount")(function* (
    router: HttpRouter.HttpRouter
  ): Effect.fn.Return<void, never, BetterAuth> {
    const auth = yield* BetterAuth
    yield* router.add("GET", agentConfigurationPath, answerConfiguration(auth))
  })
)
