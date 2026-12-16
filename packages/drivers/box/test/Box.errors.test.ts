/**
 * A Box error keeps only what passes its checks: of a conflict, the strict projection; of a schema failure, its class
 * without the issue text; of a status, an HTTP status; and no name, login, URL or token Box or the SDK sent reaches any
 * form the error is rendered in. A raw string or a throwable whose properties throw still makes an error.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertNone, assertSome, strictEqual } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { BoxApiFailureConflict, BoxApiFailureContext, BoxError, boxSdkVersion } from "@beep/box/BoxError"
import { throwInTest } from "@beep/test-throw"

import { mentionsAny, renderedForms, roundTrips } from "./support/boxFakes.ts"

/** The context of one conflict with `id` and `type`, as the error keeps it. */
const oneConflict = (conflict: { readonly id: string; readonly type: "file" | "folder" }): BoxApiFailureContext =>
  BoxApiFailureContext.make({ conflictCount: 1, conflicts: [BoxApiFailureConflict.make(conflict)] })

/** A real schema failure, whose issue text quotes `text` as the value it refused. */
const schemaErrorQuoting = (text: string): S.SchemaError =>
  S.decodeUnknownResult(S.Literal("expected"))(text).pipe(Result.flip, Result.getOrThrow)

describe("BoxError sanitization", () => {
  it.effect(
    "keeps only the strict conflict projection from API failure context",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const withContext = BoxError.fromReason("ResponseStatus", { context: oneConflict({ id: "123", type: "file" }) })
      yield* roundTrips({ schema: BoxError, value: withContext })

      const conflict = BoxError.fromUnknown({
        method: "files.getFileById",
        cause: {
          responseInfo: {
            contextInfo: {
              conflicts: [{ etag: "unsafe-etag", id: "456", name: "unsafe-name", sha1: "unsafe-sha1", type: "file" }],
              retry: () => undefined
            },
            statusCode: 409
          }
        }
      })

      assertSome(conflict.context, oneConflict({ id: "456", type: "file" }))
      assertSome(conflict.status, 409)
    })
  )

  it("retains only the schema error class without issue text", () => {
    const error = BoxError.fromUnknown({
      method: "folders.getFolderItems",
      cause: schemaErrorQuoting('["entries"][0]["nextMarker"]')
    })

    assertSome(error.cause, "SchemaError")
    assertFalse(Str.includes("nextMarker")(error.message))
  })

  it.effect(
    "excludes confidential sentinels from encoded and rendered Box errors",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const resourceName = "P1-4 Confidential Matter Alpha"
      const login = "p1-4-login@example.invalid"
      const callbackUrl = "https://callback.invalid/p1-4-secret"
      const bearerToken = "Bearer p1-4-token-abcdef123456"

      const sdkFailure = BoxError.fromUnknown({
        method: "folders.createFolder",
        cause: {
          responseInfo: {
            code: "item_name_in_use",
            contextInfo: {
              callbackUrl,
              conflicts: [
                {
                  etag: login,
                  id: "987654321",
                  name: resourceName,
                  pathCollection: { entries: [{ name: callbackUrl }] },
                  sha1: bearerToken,
                  type: "folder"
                }
              ],
              login,
              token: bearerToken
            },
            helpUrl: callbackUrl,
            requestId: "request-409-safe",
            statusCode: 409
          }
        }
      })
      const schemaFailure = BoxError.fromUnknown({
        method: "folders.getFolderItems",
        cause: schemaErrorQuoting(`Rejected ${resourceName}; ${login}; ${callbackUrl}; ${bearerToken}`)
      })
      const texts = yield* renderedForms([sdkFailure, schemaFailure])

      assertSome(sdkFailure.context, oneConflict({ id: "987654321", type: "folder" }))
      assertSome(sdkFailure.requestId, "request-409-safe")
      assertSome(schemaFailure.cause, "SchemaError")
      strictEqual(BoxError.toDiagnostic(sdkFailure).provider, "box")
      assertFalse(mentionsAny({ texts, sentinels: [resourceName, login, callbackUrl, bearerToken] }))
    })
  )

  it("drops invalid SDK status codes from sanitized errors", () => {
    const notANumber = BoxError.fromUnknown({
      method: "users.getUserMe",
      cause: { responseInfo: { statusCode: Number.NaN } }
    })
    const outOfRange = BoxError.fromUnknown({ method: "users.getUserMe", cause: { responseInfo: { statusCode: 99 } } })

    assertNone(notANumber.status)
    assertNone(outOfRange.status)
    strictEqual(notANumber.sdkVersion, boxSdkVersion)
  })

  it("sanitizes raw string SDK throws", () => {
    const error = BoxError.fromUnknown({ method: "users.getUserMe", cause: "Bearer secret-token" })

    strictEqual(error.reason, "SdkThrown")
    assertSome(error.cause, "String")
    assertFalse(Str.includes("secret-token")(String(error)))
  })

  it("survives SDK throwables whose property access throws", () => {
    const hostile = {
      get name(): string {
        return throwInTest(new Error("property access denied"))
      }
    }

    const error = BoxError.fromUnknown({ method: "users.getUserMe", cause: hostile })

    strictEqual(error.reason, "SdkThrown")
    assertSome(error.cause, "Unknown")
  })
})
