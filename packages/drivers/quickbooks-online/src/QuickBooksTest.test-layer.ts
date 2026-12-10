/**
 * Test layers and fake HttpClient helpers for exercising QuickBooks Online operations and OAuth flows without network calls.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientError from "effect/http/HttpClientError"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import {
  DEFAULT_MINOR_VERSION,
  QuickBooksEnvironment,
  RealmId,
  ResolvedCredentials,
  SANDBOX_API_BASE_URL,
  TenantId
} from "./QuickBooksConfig.config.ts"
import { QuickBooksCredentials, QuickBooksCredentialsStatic } from "./QuickBooksCredentials.service.ts"
import { QuickBooksProtocol, QuickBooksProtocolLive } from "./QuickBooksProtocol.service.ts"
import { QuickBooksRetry, QuickBooksRetryNone } from "./QuickBooksRetry.service.ts"

/**
 * Handler function invoked by the fake QuickBooks HttpClient layer for each outgoing request.
 *
 * @category models
 */
export type FakeHttpHandler = (
  request: HttpClientRequest.HttpClientRequest
) => Effect.Effect<Response, HttpClientError.HttpClientError>

/**
 * Builds a synthetic sandbox ResolvedCredentials value for unit and wire contract tests.
 *
 * @category constructors
 */
export const makeTestCredentials = (overrides?: {
  readonly environment?: QuickBooksEnvironment
  readonly tenantId?: string
  readonly realmId?: string
  readonly accessToken?: string
  readonly apiBaseUrl?: string
  readonly minorVersion?: number
}): ResolvedCredentials => {
  const opts = O.fromUndefinedOr(overrides)
  const environmentOpt = opts.pipe(O.flatMap((o) => O.fromUndefinedOr(o.environment)))
  const tenantIdOpt = opts.pipe(O.flatMap((o) => O.fromUndefinedOr(o.tenantId)))
  const realmIdOpt = opts.pipe(O.flatMap((o) => O.fromUndefinedOr(o.realmId)))
  const accessTokenOpt = opts.pipe(O.flatMap((o) => O.fromUndefinedOr(o.accessToken)))
  const apiBaseUrlOpt = opts.pipe(O.flatMap((o) => O.fromUndefinedOr(o.apiBaseUrl)))
  const minorVersionOpt = opts.pipe(O.flatMap((o) => O.fromUndefinedOr(o.minorVersion)))
  return ResolvedCredentials.make({
    environment: O.isSome(environmentOpt) ? environmentOpt.value : QuickBooksEnvironment.Enum.Sandbox,
    tenantId: TenantId.make(O.isSome(tenantIdOpt) ? tenantIdOpt.value : "tenant-test"),
    realmId: RealmId.make(O.isSome(realmIdOpt) ? realmIdOpt.value : "9130350000000001"),
    accessToken: Redacted.make(O.isSome(accessTokenOpt) ? accessTokenOpt.value : "synthetic-access-token"),
    apiBaseUrl: O.isSome(apiBaseUrlOpt) ? apiBaseUrlOpt.value : SANDBOX_API_BASE_URL,
    minorVersion: O.isSome(minorVersionOpt) ? minorVersionOpt.value : DEFAULT_MINOR_VERSION
  })
}

/**
 * Builds an HttpClient layer delegating every HTTP request to a deterministic Effect handler.
 *
 * @category layers
 */
export const fakeHttpClientLayer = (handler: FakeHttpHandler): Layer.Layer<HttpClient.HttpClient> =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      handler(request).pipe(Effect.map((webResponse) => HttpClientResponse.fromWeb(request, webResponse)))
    )
  )

/**
 * Composes QuickBooksProtocolLive, static test credentials and no-retry policy over a scripted HttpClient handler.
 *
 * @category layers
 */
export const makeQuickBooksTestLayer = (input: {
  readonly handler: FakeHttpHandler
  readonly credentials?: ResolvedCredentials
  readonly retryLayer?: Layer.Layer<QuickBooksRetry>
}): Layer.Layer<QuickBooksProtocol | QuickBooksCredentials | QuickBooksRetry> => {
  const httpLayer = fakeHttpClientLayer(input.handler)
  const credentialsOpt = O.fromUndefinedOr(input.credentials)
  const credsLayer = QuickBooksCredentialsStatic(
    O.isSome(credentialsOpt) ? credentialsOpt.value : makeTestCredentials()
  )
  const retryOpt = O.fromUndefinedOr(input.retryLayer)
  const retryLayer = O.isSome(retryOpt) ? retryOpt.value : QuickBooksRetryNone
  const protocolLayer = QuickBooksProtocolLive.pipe(Layer.provide(Layer.mergeAll(httpLayer, credsLayer, retryLayer)))
  return Layer.mergeAll(protocolLayer, credsLayer, retryLayer)
}
