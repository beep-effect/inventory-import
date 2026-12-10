import { assert, describe, it } from "@effect/vitest"
import { assertDefined, assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { InvalidSpdxLicenseError, SpdxLicense, isValidSpdx, licenseExpressionOf } from "@beep/package-json/License"
import { SpdxExpression as SpdxExpressionOps } from "@beep/spdx/SpdxExpression"

import { $I } from "../src/internal/identity.ts"
import { fcRuns } from "./support/fcRuns.ts"

describe("isValidSpdx", () => {
  it("accepts identifiers, expressions and npm special cases", () => {
    for (const value of ["MIT", "Apache-2.0", "(MIT OR Apache-2.0)", "UNLICENSED", "SEE LICENSE IN LICENSE.txt"]) {
      assert.isTrue(isValidSpdx(value), value)
    }
  })

  it("rejects nonsense and bare SEE LICENSE IN", () => {
    for (const value of ["NOT-A-LICENSE", "totally made up", "SEE LICENSE IN "]) {
      assert.isFalse(isValidSpdx(value), value)
    }
  })
})

describe("SpdxLicense schema", () => {
  it("preserves schema identity and the reusable SPDX check annotations", () => {
    assert.include(S.resolveAnnotations(SpdxLicense), { identifier: $I.id("SpdxLicense") })
    const group = SpdxLicense.ast.checks?.[0]
    assertDefined(group)
    assertTrue("checks" in group && A.isReadonlyArrayNonEmpty(group.checks))
    assert.deepStrictEqual(group.checks[0].annotations, {
      title: "Manifest SPDX License",
      message: "Expected a valid SPDX license expression",
      description:
        "A valid SPDX license identifier or expression, UNLICENSED, or SEE LICENSE IN followed by a filename."
    })
  })

  it.effect(
    "keeps accepted spellings, encoded bytes and the SPDX failure message",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SpdxLicense> {
      for (const value of ["MIT", "(MIT OR Apache-2.0)", "UNLICENSED", "SEE LICENSE IN LICENSE.txt"]) {
        const decoded = yield* SpdxLicense.decodeEffect(value)
        const encoded = yield* SpdxLicense.encodeEffect(decoded)
        assert.strictEqual(encoded, value)
      }
      for (const value of ["NOT-A-LICENSE", "SEE LICENSE IN ", ""]) {
        const error = yield* Effect.flip(SpdxLicense.decodeEffect(value))
        assert.include(error.message, "Expected a valid SPDX license expression")
      }
    })
  )

  it.effect(
    "decodes a valid license and rejects an invalid one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SpdxLicense> {
      const decoded = yield* SpdxLicense.decodeEffect("MIT")
      assert.strictEqual(decoded, "MIT")
      const error = yield* Effect.flip(SpdxLicense.decodeEffect("NOT-A-LICENSE"))
      assert.instanceOf(error, S.SchemaError)
    })
  )
})

describe("InvalidSpdxLicenseError", () => {
  it("renders a message", () => {
    const error = InvalidSpdxLicenseError.make({ input: "NOT-A-LICENSE" })
    assert.instanceOf(error, InvalidSpdxLicenseError)
    assert.include(error.message, "NOT-A-LICENSE")
  })
})

describe("licenseExpressionOf — the brand/grammar seam", () => {
  const brand = (value: string): SpdxLicense => {
    assertTrue(SpdxLicense.is(value))
    return value
  }

  it("parses an ordinary identifier", () => {
    const expr = licenseExpressionOf(brand("MIT"))
    assertSome(O.map(expr, String), "MIT")
  })

  it("parses a compound expression", () => {
    const expr = licenseExpressionOf(brand("MIT OR Apache-2.0"))
    assertSome(O.map(expr, String), "(MIT OR Apache-2.0)")
  })

  it("UNLICENSED is a legal manifest value (the brand admits it) and not an expression (the grammar does not)", () => {
    assertNone(licenseExpressionOf(brand("UNLICENSED")))
  })

  it("SEE LICENSE IN <file> is likewise legal and not an expression", () => {
    assertNone(licenseExpressionOf(brand("SEE LICENSE IN LICENSE.txt")))
    assertNone(licenseExpressionOf(brand("SEE LICENSE IN vendor/terms.md")))
  })

  it("agrees with the brand: everything isValidSpdx admits either parses or is one of the two", () => {
    for (const value of [
      "MIT",
      "Apache-2.0",
      "(MIT OR Apache-2.0)",
      "GPL-2.0-only WITH Bison-exception-2.2",
      "LicenseRef-Acme",
      "UNLICENSED",
      "SEE LICENSE IN LICENSE.txt"
    ]) {
      assert.isTrue(isValidSpdx(value), `isValidSpdx should admit ${value}`)
      const expr = licenseExpressionOf(brand(value))
      const isSpecial = value === "UNLICENSED" || Str.startsWith("SEE LICENSE IN ")(value)
      if (isSpecial) {
        assertNone(expr)
      } else {
        assertSome(
          O.map(expr, () => true),
          true
        )
      }
    }
  })

  it("a LicenseRef parses — it is grammatical, unlike the two npm spellings", () => {
    const expr = licenseExpressionOf(brand("LicenseRef-Acme"))
    assertSome(O.map(expr, String), "LicenseRef-Acme")
  })

  it("an unparseable string is rejected by the brand and yields none from the SPDX parser", () => {
    assert.isFalse(SpdxLicense.is("MIT AND"))
    assertNone(SpdxExpressionOps.parseResult("MIT AND").pipe(Result.getSuccess))
  })
})

describe("SpdxLicense property", () => {
  it.effect.prop(
    "SEE LICENSE IN followed by any non-empty file name decodes unchanged",
    [S.NonEmptyString],
    Effect.fnUntraced(function* ([file]): Effect.fn.Return<void, S.SchemaError> {
      const license = `SEE LICENSE IN ${file}`
      assert.isTrue(isValidSpdx(license))
      const decoded = yield* SpdxLicense.decodeEffect(license)
      assert.strictEqual(decoded, license)
    }),
    { arbitrary: fcRuns(50) }
  )
})
