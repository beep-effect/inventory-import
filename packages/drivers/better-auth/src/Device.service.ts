/**
 * Claim a device code for this session and submit the member's decision.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"

import { grantResponse, publicClientName } from "./Consent.service.ts"
import { $I } from "./internal/identity.ts"

class PendingDevice extends S.Opaque<PendingDevice, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: Better Auth writes device status in lower case.
    status: S.Literal("pending").annotateKey({ description: "The code still needs a decision" }),
    client_id: S.NonEmptyString.annotateKey({
      description: "Only the account that claimed the code receives its client ID"
    })
  }).pipe($I.annotate("PendingDevice", { description: "A device this member can approve or deny" }))
) {}

class DeviceSaved extends S.Opaque<DeviceSaved, { readonly brand: unique symbol }>()(
  S.Struct({ success: S.Literal(true).annotateKey({ description: "The server accepted the decision" }) }).pipe(
    $I.annotate("DeviceSaved", { description: "Confirmation of a device decision" })
  )
) {}

/** A device may use an unregistered client. Keep its ID visible when no name is available.
 * @category programs
 */
export const reviewDevice = (code: Redacted.Redacted<string>) =>
  HttpClient.get("/api/auth/device", { urlParams: { user_code: Redacted.value(code) } }).pipe(
    grantResponse(PendingDevice),
    Effect.flatMap(({ client_id }) =>
      publicClientName(client_id).pipe(
        Effect.orElseSucceed(() => O.none<string>()),
        Effect.map((name) => ({ id: client_id, name }))
      )
    )
  )

/** Approve or deny the exact code just reviewed.
 * @category programs
 */
export const answerDevice = ({
  accept,
  code
}: {
  readonly accept: boolean
  readonly code: Redacted.Redacted<string>
}) =>
  HttpClient.post(`/api/auth/device/${accept ? "approve" : "deny"}`, {
    body: HttpBody.jsonUnsafe({ userCode: Redacted.value(code) })
  }).pipe(grantResponse(DeviceSaved), Effect.asVoid)
