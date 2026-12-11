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

import { CommandFailed } from "../src/Cli.errors.ts"
import { previewOriginOf, withPreviewClientDataOrigin } from "../src/commands/Auth/AuthTrialPasskey.command.ts"

const JsonRecordString = S.fromJsonString(S.Record(S.String, S.Unknown))
const ClientDataPayload = S.fromJsonString(
  S.Struct({
    type: S.String,
    challenge: S.String,
    origin: S.String
  })
)

const SampleResponse = S.Struct({
  id: S.String,
  rawId: S.String,
  type: S.String,
  response: S.Struct({
    clientDataJSON: S.NonEmptyString
  })
})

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
      const encodedClientData = yield* S.encodeEffect(JsonRecordString)({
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
      const parsed = yield* S.decodeUnknownEffect(SampleResponse)(rewritten)
      expect(parsed.id).toBe("cred-1")
      expect(parsed.rawId).toBe("cred-1")
      expect(parsed.type).toBe("public-key")
      const decodedText = yield* Base64Url.decodeString(parsed.response.clientDataJSON).pipe(
        Effect.fromResult,
        Effect.mapError(() => CommandFailed.make({ message: "Invalid base64url" }))
      )
      const clientData = yield* S.decodeEffect(ClientDataPayload)(decodedText)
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
