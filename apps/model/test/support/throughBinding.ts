/**
 * An in-process client for a model Worker service binding.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Scope from "effect/Scope"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import type { HttpEffect } from "alchemy/Http"

/**
 * A client whose requests the Worker's `fetch` answers in process, in its own child of `scope`. The
 * test owns those child scopes so a response body can be read after its request returns.
 *
 * @category constructors
 */
export const throughBinding = ({ fetch, scope }: { readonly fetch: HttpEffect; readonly scope: Scope.Scope }) =>
  HttpClient.make((request) =>
    fetch.pipe(
      Effect.provideService(HttpServerRequest.HttpServerRequest, HttpServerRequest.fromClientRequest(request)),
      Effect.provideServiceEffect(Scope.Scope, Scope.fork(scope)),
      Effect.map((response) => HttpServerResponse.toClientResponse(response, { request })),
      Effect.orDie
    )
  )
