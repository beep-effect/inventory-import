import { assert, describe, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { InvalidSpdxLicenseError, SpdxLicense, licenseExpressionOf } from "@beep/package-json/License"
import type { SpdxExpression } from "@beep/spdx/SpdxExpression"

import { defaultRuns, roundTrips, roundTripsWith } from "./support/fcRuns.ts"

const LicenseSample = SpdxLicense.check(
  S.isPattern(/^(MIT|ISC|Apache-2\.0)( (AND|OR) (MIT|ISC|Apache-2\.0))?$|^UNLICENSED$|^SEE LICENSE IN [a-zA-Z.]{1,16}$/)
)

const verifyParsedExpression = Effect.fnUntraced(function* (
  parsed: SpdxExpression
): Effect.fn.Return<void, S.SchemaError> {
  const text = parsed.toString()
  const decoded = yield* SpdxLicense.decodeEffect(text)
  const reparsed = licenseExpressionOf(decoded)
  assertSome(reparsed, parsed)
  assertSome(O.map(reparsed, String), text)
})

describe("License property floor", () => {
  roundTrips("InvalidSpdxLicenseError", InvalidSpdxLicenseError)
  roundTripsWith({ name: "SpdxLicense", schema: SpdxLicense, generation: LicenseSample })
})

it.effect.prop(
  "license expression extraction retains parse/print fidelity and canonical printing is idempotent",
  [Arbitrary.schema(LicenseSample)],
  Effect.fnUntraced(function* ([license]): Effect.fn.Return<void, S.SchemaError> {
    yield* O.match(licenseExpressionOf(license), {
      onNone: () =>
        Effect.sync(() => {
          assert.isTrue(license === "UNLICENSED" || Str.startsWith("SEE LICENSE IN ")(license))
        }),
      onSome: verifyParsedExpression
    })
  }),
  defaultRuns
)
