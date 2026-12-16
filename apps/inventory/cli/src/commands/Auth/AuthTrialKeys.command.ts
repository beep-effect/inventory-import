/**
 * On the deployed integration stage, on its seeded accounts only: the Prairie admin issues an organization key bound
 * to reading items, reads it back without its secret, reads Prairie's items through the API-key route, confirms
 * cross-organization refusal on Northline, rotates and deletes organization keys, and verifies a personal key's
 * scoped read, cross-organization refusal, and removal refusal.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import type * as Cookies from "effect/http/Cookies"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import { ApiKeyRefused } from "@inventory/access-host/ApiKeyItems"
import { apiKeyHeader, apiKeyItemsPathOf } from "@inventory/access-host/KeyItems"
import { organizationKeyConfigId, personalKeyConfigId } from "@inventory/access-host/OrganizationKeys"

import { $I } from "../../../../src/internal/identity.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { decoded, holds, northlineId, prairieId, reviewer, send, signIn, trialOrigin } from "./TrialSite.task.ts"

/** A key as `/api-key/create` answers it: the only time its secret is shown. */
class Issued extends S.Opaque<Issued, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The key's id" })),
    key: S.String.pipe(S.annotateKey({ description: "The key in the clear" })),
    referenceId: S.String.pipe(S.annotateKey({ description: "The organization, or the user, it belongs to" }))
  }).pipe($I.annotate("Issued", { description: "An API key the stage issued" }))
) {}

export declare namespace Issued {
  /**
   * The key as issued.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly key: string
    readonly referenceId: string
  }
}

/** Items read through `KeyItemsRoute`. */
class ItemsAnswer extends S.Opaque<ItemsAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    items: S.Array(S.Json).pipe(S.annotateKey({ description: "The organization's items list" }))
  }).pipe($I.annotate("ItemsAnswer", { description: "An items payload returned by the API-key route" }))
) {}

const createKey = (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly body: unknown
  readonly what: string
}) =>
  send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/api-key/create",
    status: 200,
    cookies: input.cookies,
    body: input.body,
    what: input.what
  }).pipe(Effect.flatMap((response) => decoded({ response, schema: Issued, what: input.what })))

const deleteKey = (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly configId: string
  readonly keyId: string
  readonly what: string
}) =>
  send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/api-key/delete",
    status: 200,
    cookies: input.cookies,
    body: { configId: input.configId, keyId: input.keyId },
    what: input.what
  })

const readItems = (input: {
  readonly origin: string
  readonly organizationId: string
  readonly key: string
  readonly what: string
}) =>
  send({
    origin: input.origin,
    method: "GET",
    path: apiKeyItemsPathOf(input.organizationId),
    status: 200,
    headers: R.singleton(apiKeyHeader, input.key),
    what: input.what
  }).pipe(Effect.flatMap((response) => decoded({ response, schema: ItemsAnswer, what: input.what })))

const refusedItems = Effect.fn("TrialKeys.refusedItems")(function* (input: {
  readonly origin: string
  readonly organizationId: string
  readonly key: string
  readonly status: number
  readonly reason: ApiKeyRefused["reason"]
  readonly what: string
  readonly message: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "GET",
    path: apiKeyItemsPathOf(input.organizationId),
    status: input.status,
    headers: R.singleton(apiKeyHeader, input.key),
    what: input.what
  })
  const refused = yield* decoded({ response, schema: ApiKeyRefused, what: input.what })
  yield* holds({ ok: refused.reason === input.reason, message: input.message })
})

const verify = Effect.gen(function* () {
  const origin = yield* trialOrigin
  const password = yield* Config.Redacted("AUTH_INTEGRATION_REVIEWER_PASSWORD")
  const cookies = yield* signIn({ origin, email: reviewer, password, what: "The Prairie admin's sign-in" })
  const first = yield* createKey({
    origin,
    cookies,
    body: {
      configId: organizationKeyConfigId,
      organizationId: prairieId,
      name: "Integration reader",
      metadata: { ceiling: "viewer" }
    },
    what: "Issuing a Prairie key"
  })
  yield* holds({ ok: first.referenceId === prairieId, message: "The key does not belong to Prairie." })
  const readBack = `/api/auth/api-key/get?id=${encodeURIComponent(first.id)}&configId=${organizationKeyConfigId}`
  const read = yield* send({
    origin,
    method: "GET",
    path: readBack,
    status: 200,
    cookies,
    what: "Reading the key back"
  })
  const text = yield* read.text.pipe(Effect.orElseSucceed(() => first.key))
  yield* holds({ ok: !Str.includes(first.key)(text), message: "Reading the key back showed its secret." })
  yield* Console.log("Issued a Prairie organization key (HTTP 200) and read it back without its secret.")

  yield* readItems({ origin, organizationId: prairieId, key: first.key, what: "Reading Prairie items with org key" })
  yield* refusedItems({
    origin,
    organizationId: northlineId,
    key: first.key,
    status: 403,
    reason: "WrongOrganization",
    what: "Reading Northline items with Prairie key",
    message: "The Prairie key was not refused with WrongOrganization on Northline."
  })

  const rotated = yield* createKey({
    origin,
    cookies,
    body: {
      configId: organizationKeyConfigId,
      organizationId: prairieId,
      name: "Integration reader rotated",
      metadata: { ceiling: "viewer" }
    },
    what: "Issuing a rotated Prairie key"
  })
  yield* holds({ ok: rotated.referenceId === prairieId, message: "The rotated key does not belong to Prairie." })
  yield* deleteKey({ origin, cookies, configId: organizationKeyConfigId, keyId: first.id, what: "Removing first key" })
  yield* send({ origin, method: "GET", path: readBack, status: 404, cookies, what: "Reading the removed key" })
  yield* refusedItems({
    origin,
    organizationId: prairieId,
    key: first.key,
    status: 401,
    reason: "Invalid",
    what: "Calling items route with removed key",
    message: "The rotated-out key was not refused as Invalid."
  })
  yield* readItems({
    origin,
    organizationId: prairieId,
    key: rotated.key,
    what: "Reading Prairie items with rotated key"
  })
  yield* Console.log(
    "Verified organization key read on Prairie (HTTP 200), cross-organization refusal on Northline (HTTP 403), and rotation refusal on the replaced key (HTTP 401)."
  )

  yield* deleteKey({
    origin,
    cookies,
    configId: organizationKeyConfigId,
    keyId: rotated.id,
    what: "Removing rotated key"
  })
  yield* refusedItems({
    origin,
    organizationId: prairieId,
    key: rotated.key,
    status: 401,
    reason: "Invalid",
    what: "Calling items route with deleted rotated key",
    message: "The deleted rotated key was not refused as Invalid."
  })
  yield* Console.log(
    "Removed the rotated organization key (HTTP 200); calling the items route again was refused (HTTP 401)."
  )

  const personal = yield* createKey({
    origin,
    cookies,
    body: { configId: personalKeyConfigId, organizationId: prairieId, name: "Reviewer personal reader" },
    what: "Issuing a personal Prairie key"
  })
  yield* readItems({
    origin,
    organizationId: prairieId,
    key: personal.key,
    what: "Reading Prairie items with personal key"
  })
  yield* refusedItems({
    origin,
    organizationId: northlineId,
    key: personal.key,
    status: 403,
    reason: "WrongOrganization",
    what: "Reading Northline items with Prairie personal key",
    message: "The personal Prairie key was not refused with WrongOrganization on Northline."
  })
  yield* deleteKey({
    origin,
    cookies,
    configId: personalKeyConfigId,
    keyId: personal.id,
    what: "Removing personal key"
  })
  yield* refusedItems({
    origin,
    organizationId: prairieId,
    key: personal.key,
    status: 401,
    reason: "Invalid",
    what: "Calling items route with deleted personal key",
    message: "The deleted personal key was not refused as Invalid."
  })
  yield* Console.log(
    "Verified a personal key on Prairie (HTTP 200), cross-organization refusal on Northline (HTTP 403), and removal refusal (HTTP 401)."
  )
}).pipe(Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }))

/**
 * Issue, read back and remove a Prairie organization key on the deployed stage.
 *
 * @category commands
 */
export const authTrialKeysCommand = Command.make("trial-keys", {}, () => verify).pipe(
  Command.provide(FetchHttpClient.layer),
  Command.withDescription("Check step 17's API key rows that the stage serves over HTTP"),
  example({ does: "Issues, reads back and removes a Prairie organization key" })
)
