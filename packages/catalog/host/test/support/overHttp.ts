/**
 * The change log as the relay's process has it: every call is an HTTP request, answered in this process by the program
 * the Worker's route runs.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { RemoteChangeLog } from "@inventory/catalog-host/RemoteChangeLog"

type Answer<Env> = Effect.Effect<
  HttpServerResponse.HttpServerResponse,
  never,
  HttpServerRequest.HttpServerRequest | Scope.Scope | Env
>

/** A client whose requests `answer` serves, each in its own scope and with what the layer was given. */
const answeredBy = <Env>(answer: Answer<Env>) =>
  Layer.effect(
    HttpClient.HttpClient,
    Effect.context<Env>().pipe(
      Effect.map((services) =>
        HttpClient.make((request) =>
          answer.pipe(
            Effect.provideService(HttpServerRequest.HttpServerRequest, HttpServerRequest.fromClientRequest(request)),
            Effect.scoped,
            Effect.provideContext(services),
            Effect.map((response) => HttpServerResponse.toClientResponse(response, { request }))
          )
        )
      )
    )
  )

/** The log and its list of organizations without one, asked through `answer`. */
export const overHttp = <Env>(answer: Answer<Env>) =>
  RemoteChangeLog({ url: "http://localhost/change-log", secret: Redacted.make("a relay's secret") }).pipe(
    Layer.provide(answeredBy(answer))
  )
