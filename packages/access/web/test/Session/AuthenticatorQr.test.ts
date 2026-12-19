/**
 * Check that {@link authenticatorQr} encodes the full setup URI with a quiet zone and {@link setupKey}
 * extracts the manual key.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"

import { authenticatorQr, setupKey } from "../../src/Session/AuthenticatorQr.rules.ts"

it("turns a private TOTP address into geometry with a four-module quiet zone", () => {
  const uri = Redacted.make("otpauth://totp/Inventory:fixture%40example.test?secret=JBSWY3DPEHPK3PXP&issuer=Inventory")
  expect(setupKey(uri)).toEqual(O.some(Redacted.make("JBSWY3DPEHPK3PXP")))
  const qr = authenticatorQr(uri)
  expect.assert(O.isSome(qr))
  const path = Redacted.value(qr.value.path)
  expect(path).toMatch(/^M4 4h1v1h-1z/)
  expect(path).toMatch(/^(M\d+ \d+h1v1h-1z)+$/)
  for (const match of Str.matchAll(path, /M(\d+) (\d+)/g)) {
    for (const coordinate of [Number(match[1]), Number(match[2])]) {
      expect(coordinate).toBeGreaterThanOrEqual(4)
      expect(coordinate).toBeLessThan(qr.value.size - 4)
    }
  }
  expect(Redacted.isRedacted(qr.value.path)).toBe(true)
})

it("does not make a code from a malformed or non-TOTP address", () => {
  expect(authenticatorQr(Redacted.make("broken"))).toEqual(O.none())
  expect(authenticatorQr(Redacted.make("https://example.test?secret=KEY"))).toEqual(O.none())
  expect(authenticatorQr(Redacted.make("otpauth://totp/Account?secret="))).toEqual(O.none())
})
