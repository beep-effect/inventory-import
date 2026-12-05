/**
 * How the site's Better Auth handlers reach their deployment's private username registry.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as Scope from "effect/Scope"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"

import { InMemory } from "@alchemy.run/domain/InMemory"

import { UsernameReads, Usernames } from "@inventory/access-domain/Username/Username.model"
import type { UsernameDirectoryShape } from "@inventory/access-domain/Username/UsernameDirectory.port"
import { UsernameDirectory } from "@inventory/access-domain/Username/UsernameDirectory.port"
import { UsernameServerApi, usernameServerPath } from "@inventory/access-domain/Username/UsernameServer.api"

import type { ModelBinding } from "./Models.service.ts"

/**
 * Keep RPC acquisition inside the request that uses the Worker's private binding.
 *
 * @category layers
 */
export const usernameDirectoryOver = (binding: ModelBinding) =>
  Layer.effect(
    UsernameDirectory,
    Effect.gen(function* () {
      const http = yield* HttpClient.HttpClient
      const fetch: typeof globalThis.fetch = (input, init) => binding.fetch(new Request(input, init))
      const bound = HttpClient.transform(http, (execute) =>
        Effect.provideService(execute, FetchHttpClient.Fetch, fetch)
      )
      const client: UsernameDirectoryShape["client"] = UsernameServerApi.clientHttp(
        "http://model" + usernameServerPath
      ).pipe(Effect.provideService(HttpClient.HttpClient, bound))
      return UsernameDirectory.of({ client })
    })
  ).pipe(Layer.provide(FetchHttpClient.layer))

/**
 * A plain local Vite site or an app test owns one instance of the same model for its lifetime.
 *
 * @category layers
 */
export const UsernameDirectoryMemory = Layer.effect(
  UsernameDirectory,
  Effect.gen(function* () {
    const context =
      yield* Effect.context<Exclude<Effect.Services<typeof UsernameServerApi.clientInProcess>, Scope.Scope>>()
    const client: UsernameDirectoryShape["client"] = UsernameServerApi.clientInProcess.pipe(
      Effect.provideContext(context)
    )
    return UsernameDirectory.of({ client })
  })
).pipe(Layer.provide(Usernames.layer(UsernameReads, { legacyData: false })), Layer.provide(InMemory))
