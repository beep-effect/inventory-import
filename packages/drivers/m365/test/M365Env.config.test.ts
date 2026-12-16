/**
 * The app-only lane's settings load from five environment variables under one prefix, and every refusal names only the
 * setting and its problem: an unresolved `op://` reference, a missing or blank value, an unsafe mailbox, a thumbprint
 * that is not 64 hex digits, and a prefix that is not an upper-case variable stem. The values come from a config
 * provider over a record, never the process environment.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertInstanceOf, assertSome, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { M365AppOnlyCredential } from "@beep/m365/M365Config"
import type { M365AppOnlyEnvSettings } from "@beep/m365/M365Env"
import { M365AppOnlyEnvNames, loadM365AppOnlyEnv, m365AppOnlyEnvNames } from "@beep/m365/M365Env"
import { M365EnvError } from "@beep/m365/M365Error"

const complete = {
  LANE_TEST_TENANT_ID: "00000000-0000-0000-0000-000000000001",
  LANE_TEST_CLIENT_ID: "00000000-0000-0000-0000-000000000002",
  LANE_TEST_CERT_THUMBPRINT_SHA256: Str.repeat(8)("AB12CD34"),
  LANE_TEST_CERT_PRIVATE_KEY: "synthetic-private-key-text",
  LANE_TEST_MAILBOX: "drawings@example.test"
}

/** The lane loaded under a prefix from the given variables. */
const loadWith = (input: {
  readonly env: Readonly<Record<string, string>>
  readonly prefix: string
}): Effect.Effect<M365AppOnlyEnvSettings, M365EnvError> =>
  loadM365AppOnlyEnv(input.prefix).pipe(
    Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromEnv({ env: { ...input.env } }))
  )

/** Why the lane under the test prefix refuses the given variables. */
const refusalOf = (env: Readonly<Record<string, string>>): Effect.Effect<M365EnvError, M365AppOnlyEnvSettings> =>
  Effect.flip(loadWith({ env, prefix: "LANE_TEST" }))

describe("loadM365AppOnlyEnv", () => {
  it("names the five variables of a prefix", () => {
    deepStrictEqual(
      m365AppOnlyEnvNames("CLOUD_M365_DOCKET"),
      M365AppOnlyEnvNames.make({
        tenantId: "CLOUD_M365_DOCKET_TENANT_ID",
        clientId: "CLOUD_M365_DOCKET_CLIENT_ID",
        certThumbprintSha256: "CLOUD_M365_DOCKET_CERT_THUMBPRINT_SHA256",
        certPrivateKeyVariable: "CLOUD_M365_DOCKET_CERT_PRIVATE_KEY",
        mailbox: "CLOUD_M365_DOCKET_MAILBOX"
      })
    )
  })

  it.effect(
    "loads a complete lane into the app-only certificate settings",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, M365EnvError> {
      const settings = yield* loadWith({ env: complete, prefix: "LANE_TEST" })
      const credential = settings.appOnly.credential
      const privateKey = M365AppOnlyCredential.guards.M365CertificateCredential(credential)
        ? credential.privateKey.pipe(Redacted.value, O.some)
        : O.none()

      strictEqual(settings.mailbox, "drawings@example.test")
      strictEqual(settings.appOnly.tenantId, complete.LANE_TEST_TENANT_ID)
      strictEqual(settings.appOnly.clientId, complete.LANE_TEST_CLIENT_ID)
      assertSome(privateKey, complete.LANE_TEST_CERT_PRIVATE_KEY)
    })
  )

  it.effect(
    "refuses an unresolved op:// value and names only the setting",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, M365AppOnlyEnvSettings> {
      const error = yield* refusalOf({ ...complete, LANE_TEST_CERT_PRIVATE_KEY: "op://Vault/Item/private key" })

      assertInstanceOf(error, M365EnvError)
      strictEqual(error.problem, "UnresolvedReference")
      strictEqual(error.setting, "LANE_TEST_CERT_PRIVATE_KEY")
      assertFalse(Str.includes("Vault")(error.message))
    })
  )

  it.effect(
    "refuses a missing or blank setting",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, M365AppOnlyEnvSettings> {
      const missing = yield* refusalOf(pipe(complete, Struct.omit(["LANE_TEST_TENANT_ID"])))
      const blank = yield* refusalOf({ ...complete, LANE_TEST_CLIENT_ID: "   " })

      strictEqual(missing.setting, "LANE_TEST_TENANT_ID")
      strictEqual(missing.problem, "Missing")
      strictEqual(blank.setting, "LANE_TEST_CLIENT_ID")
      strictEqual(blank.problem, "Missing")
    })
  )

  it.effect(
    "refuses a mailbox that is not a safe Graph path segment",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, M365AppOnlyEnvSettings> {
      const error = yield* refusalOf({ ...complete, LANE_TEST_MAILBOX: "../users" })

      strictEqual(error.setting, "LANE_TEST_MAILBOX")
      strictEqual(error.problem, "Invalid")
    })
  )

  it.effect(
    "refuses a thumbprint that is not 64 hex digits and names only the setting",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, M365AppOnlyEnvSettings> {
      const short = yield* refusalOf({ ...complete, LANE_TEST_CERT_THUMBPRINT_SHA256: "AB12CD34" })
      const colons = yield* refusalOf({
        ...complete,
        LANE_TEST_CERT_THUMBPRINT_SHA256: `${Str.repeat(31)("AB:")}CD`
      })

      strictEqual(short.setting, "LANE_TEST_CERT_THUMBPRINT_SHA256")
      strictEqual(short.problem, "Invalid")
      strictEqual(colons.problem, "Invalid")
      assertFalse(Str.includes("AB:")(colons.message))
    })
  )

  it.effect(
    "refuses a prefix that is not an upper-case variable stem",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, M365AppOnlyEnvSettings> {
      const error = yield* Effect.flip(loadWith({ env: complete, prefix: "lane-test" }))

      strictEqual(error.problem, "Invalid")
    })
  )
})
