/**
 * On the deployed integration stage, on its seeded accounts only: the Prairie admin issues an organization
 * key bound to reading items, reads it back without its secret, removes it, and the removed key is refused.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { organizationKeyConfigId } from "@inventory/access-host/OrganizationKeys"

import { $I } from "../../../../src/internal/identity.ts"
import { example } from "../../Door.data.ts"
import { decoded, holds, reviewer, send, signIn, trialOrigin } from "./TrialSite.task.ts"

/** A key as `/api-key/create` answers it: the only time its secret is shown. */
class Issued extends S.Opaque<Issued, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The key's id" })),
    key: S.String.pipe(S.annotateKey({ description: "The key in the clear" })),
    referenceId: S.String.pipe(S.annotateKey({ description: "The organization it belongs to" }))
  }).pipe($I.annotate("Issued", { description: "An organization key the stage issued" }))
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

const verify = Effect.gen(function* () {
  const origin = yield* trialOrigin
  const password = yield* Config.Redacted("AUTH_INTEGRATION_REVIEWER_PASSWORD")
  const cookies = yield* signIn({ origin, email: reviewer, password, what: "The Prairie admin's sign-in" })
  const issued = yield* send({
    origin,
    method: "POST",
    path: "/api/auth/api-key/create",
    status: 200,
    cookies,
    body: {
      configId: organizationKeyConfigId,
      organizationId: "org_prairie",
      name: "Integration reader",
      metadata: { ceiling: "viewer" }
    },
    what: "Issuing a Prairie key"
  }).pipe(Effect.flatMap((response) => decoded({ response, schema: Issued, what: "Issuing a Prairie key" })))
  yield* holds({ ok: issued.referenceId === "org_prairie", message: "The key does not belong to Prairie." })
  const readBack = `/api/auth/api-key/get?id=${encodeURIComponent(issued.id)}&configId=${organizationKeyConfigId}`
  const read = yield* send({
    origin,
    method: "GET",
    path: readBack,
    status: 200,
    cookies,
    what: "Reading the key back"
  })
  const text = yield* read.text.pipe(Effect.orElseSucceed(() => issued.key))
  yield* holds({ ok: !Str.includes(issued.key)(text), message: "Reading the key back showed its secret." })
  yield* Console.log("Issued a Prairie organization key (HTTP 200) and read it back without its secret.")
  yield* send({
    origin,
    method: "POST",
    path: "/api/auth/api-key/delete",
    status: 200,
    cookies,
    body: { configId: organizationKeyConfigId, keyId: issued.id },
    what: "Removing the key"
  })
  yield* send({ origin, method: "GET", path: readBack, status: 404, cookies, what: "Reading the removed key" })
  yield* Console.log("Removed the key (HTTP 200); reading it again was refused (HTTP 404).")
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
