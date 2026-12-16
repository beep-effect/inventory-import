import { assert, describe, it } from "@effect/vitest"
import { assertDefined, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ComponentInput, CopyrightYears, SbomMetadataOptions, SbomMetadataSource } from "@beep/sbom/SbomMetadataSource"

import { defaultRuns, roundTrips } from "./support/fcRuns.ts"

describe("SbomMetadataSource property floor", () => {
  roundTrips("SbomMetadataOptions", SbomMetadataOptions)
  roundTrips("ComponentInput", ComponentInput)
  roundTrips("CopyrightYears", CopyrightYears)
})

class PackageCoordinate extends S.Opaque<PackageCoordinate, { readonly brand: unique symbol }>()(
  S.Struct({ name: S.String, version: S.optionalKey(S.String) })
) {}

const wellFormedCoordinate = Arbitrary.schema(PackageCoordinate).pipe(
  Arbitrary.filter((input) => input.name.isWellFormed())
)

it.effect.prop(
  "npm purl rendering preserves namespace/name and version and is stable after parsing",
  [wellFormedCoordinate],
  Effect.fnUntraced(function* ([input]): Effect.fn.Return<void> {
    const rendered = SbomMetadataSource.npmPurl(input.name, input.version)
    const match = /^pkg:npm\/([^@]*)(?:@([\s\S]*))?$/u.exec(rendered)
    assertTrue(P.isNotNull(match))
    const path = match[1]
    assertDefined(path)
    const parsedName = pipe(Str.split("/")(path), A.map(decodeURIComponent), A.join("/"))
    const parsedVersion = match[2]
    assert.strictEqual(parsedName, input.name)
    assert.strictEqual(parsedVersion, input.version)
    assert.strictEqual(SbomMetadataSource.npmPurl(parsedName, parsedVersion), rendered)
  }),
  defaultRuns
)

class CopyrightInCalendarYears extends S.Opaque<CopyrightInCalendarYears, { readonly brand: unique symbol }>()(
  S.Struct({
    holder: S.String,
    year: S.Int.check(S.isBetween({ minimum: 0, maximum: 9999 })),
    startYear: S.optionalKey(S.Int.check(S.isBetween({ minimum: 0, maximum: 9999 })))
  })
) {}

it.effect.prop(
  "copyright rendering is faithful and idempotent after parsing",
  [Arbitrary.schema(CopyrightInCalendarYears)],
  Effect.fnUntraced(function* ([input]): Effect.fn.Return<void, S.SchemaError> {
    const rendered = SbomMetadataSource.formatCopyright(input.holder, input)
    const match = /^Copyright (\d+)(?:-(\d+))? ([\s\S]*)$/u.exec(rendered)
    assertTrue(P.isNotNull(match))
    const first = match[1]
    const second = match[2]
    const holder = match[3]
    assertDefined(first)
    assertDefined(holder)
    const year = yield* S.decodeEffect(S.FiniteFromString)(P.isNotUndefined(second) ? second : first)
    const startYear = P.isUndefined(second) ? undefined : yield* S.decodeEffect(S.FiniteFromString)(first)
    assert.strictEqual(holder, input.holder)
    assert.strictEqual(year, input.year)
    assert.strictEqual(startYear, input.startYear === input.year ? undefined : input.startYear)
    const parsed = { year, ...(P.isNotUndefined(startYear) ? { startYear } : {}) }
    assert.strictEqual(
      SbomMetadataSource.formatCopyright(holder, parsed),
      rendered,
      "copyright text inverts for nonnegative calendar years; the CopyrightYears codec covers its whole domain"
    )
    assert.strictEqual(SbomMetadataSource.formatCopyright(input.holder, input), rendered)
  }),
  defaultRuns
)
