/**
 * Pure unit tests for passkey preview-origin derivation and clientDataJSON origin rewriting.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Base64Url from "effect/encoding/Base64Url"

import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { $I } from "../../src/internal/identity.ts"
import { CommandFailed } from "../src/Cli.errors.ts"
import { previewOriginOf, withPreviewClientDataOrigin } from "../src/commands/Auth/AuthTrialPasskey.command.ts"

const ClientDataPayload = S.fromJsonString(
  S.Struct({
    type: S.String,
    challenge: S.String,
    origin: S.String
  })
).pipe(withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) })))

class SampleResponse extends S.Opaque<SampleResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "Credential identifier" })),
    rawId: S.String.pipe(S.annotateKey({ description: "Raw credential identifier" })),
    type: S.String.pipe(S.annotateKey({ description: "Credential type" })),
    response: S.Struct({
      clientDataJSON: S.NonEmptyString.pipe(S.annotateKey({ description: "Encoded clientDataJSON" }))
    }).pipe(S.annotateKey({ description: "Authenticator response payload" }))
  }).pipe($I.annotate("SampleResponse", { description: "Rewritten WebAuthn credential sample in unit tests" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(SampleResponse)
}

describe("AuthTrialPasskey preview origin helpers", () => {
  it("derives distinct preview origins across workers.dev and fallback hosts", () => {
    expect(previewOriginOf("https://inventory-website-auth-integration.elpresidank.workers.dev")).toBe(
      "https://inventory-website-pr-999.elpresidank.workers.dev"
    )
    expect(previewOriginOf("https://inventory-website-pr-999.elpresidank.workers.dev")).toBe(
      "https://inventory-website-pr-998.elpresidank.workers.dev"
    )
    expect(previewOriginOf("https://localhost:8787")).toBe("https://pr-999.localhost:8787")
  })

  it.effect(
    "rewrites clientDataJSON.origin while preserving the rest of the credential",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | CommandFailed> {
      const encodedClientData = yield* UnknownValue.FromJson.encodeEffect({
        type: "webauthn.get",
        challenge: "abc_123",
        origin: "https://inventory-website-auth-integration.elpresidank.workers.dev",
        crossOrigin: false
      }).pipe(Effect.map(Base64Url.encode))
      const credential = {
        id: "cred-1",
        rawId: "cred-1",
        type: "public-key",
        response: {
          clientDataJSON: encodedClientData,
          authenticatorData: "auth-data",
          signature: "sig-bytes"
        }
      }
      const rewritten = yield* withPreviewClientDataOrigin({
        credential,
        previewOrigin: "https://inventory-website-pr-999.elpresidank.workers.dev"
      })
      const parsed = yield* SampleResponse.decodeUnknownEffect(rewritten)
      expect(parsed.id).toBe("cred-1")
      expect(parsed.rawId).toBe("cred-1")
      expect(parsed.type).toBe("public-key")
      const decodedText = yield* Base64Url.decodeString(parsed.response.clientDataJSON).pipe(
        Effect.fromResult,
        Effect.mapError(() => CommandFailed.make({ message: "Invalid base64url" }))
      )
      const clientData = yield* ClientDataPayload.decodeEffect(decodedText)
      expect(clientData).toEqual({
        type: "webauthn.get",
        challenge: "abc_123",
        origin: "https://inventory-website-pr-999.elpresidank.workers.dev"
      })
    })
  )

  it.effect(
    "fails with CommandFailed when credential or clientDataJSON is malformed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const missingResponse = yield* withPreviewClientDataOrigin({
        credential: { id: "cred-1" },
        previewOrigin: "https://inventory-website-pr-999.elpresidank.workers.dev"
      }).pipe(Effect.result)
      assertFailure(
        missingResponse,
        CommandFailed.make({ message: "The WebAuthn credential carried no response object." })
      )

      const invalidJson = yield* withPreviewClientDataOrigin({
        credential: { response: { clientDataJSON: Base64Url.encode("not-json") } },
        previewOrigin: "https://inventory-website-pr-999.elpresidank.workers.dev"
      }).pipe(Effect.result)
      assertFailure(
        invalidJson,
        CommandFailed.make({ message: "The WebAuthn clientDataJSON did not decode as a JSON object." })
      )

      const valid = yield* withPreviewClientDataOrigin({
        credential: { response: { clientDataJSON: Base64Url.encode('{"origin":"https://a.test"}') } },
        previewOrigin: "https://b.test"
      }).pipe(Effect.result)
      assertSuccess(valid, {
        response: {
          clientDataJSON: Base64Url.encode('{"origin":"https://b.test"}')
        }
      })
    })
  )
})
