import { assert, describe, it } from "@effect/vitest"
import { assertDefined, assertNone, assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import {
  InvalidPackageNameError,
  PackageName,
  ScopedPackageName,
  UnscopedPackageName
} from "@beep/package-json/PackageName"

import { $I } from "../src/internal/identity.ts"

describe("PackageName.isValid", () => {
  it("accepts simple, scoped, and punctuated names", () => {
    for (const name of ["my-package", "lodash", "a", "@scope/name", "@my-org/my-pkg", "my.package", "my_package"]) {
      assert.isTrue(PackageName.isValid(name), name)
    }
  })

  it("rejects leading dot/underscore, uppercase, spaces, specials, over-length and empty", () => {
    for (const name of [
      ".hidden",
      "_private",
      "MyPackage",
      "my package",
      "my~package",
      "my!package",
      Str.repeat(215)("a"),
      ""
    ]) {
      assert.isFalse(PackageName.isValid(name), name)
    }
  })
})

describe("PackageName follows npm's validForOldPackages", () => {
  it("rejects a leading hyphen and the two reserved names it accepted before promotion", () => {
    for (const name of ["-leading-hyphen", "-", "node_modules", "favicon.ico"]) {
      assert.isFalse(PackageName.isValid(name), name)
      assert.isFalse(UnscopedPackageName.is(name), name)
    }
  })

  it("still accepts a hyphen after the first character and inside a scope", () => {
    for (const name of ["a-", "a-b", "@-scope/pkg", "@scope/-pkg", "@scope/node_modules", "node_modules-x"]) {
      assert.isTrue(PackageName.isValid(name), name)
    }
  })
})

describe("PackageName classification statics", () => {
  it("scope/unscoped/isScoped", () => {
    assertSome(PackageName.scope("@scope/pkg"), "scope")
    assertNone(PackageName.scope("lodash"))
    assert.strictEqual(PackageName.unscoped("@scope/pkg"), "pkg")
    assert.strictEqual(PackageName.unscoped("lodash"), "lodash")
    assert.isTrue(PackageName.isScoped("@scope/pkg"))
    assert.isFalse(PackageName.isScoped("lodash"))
  })
})

describe("PackageName schema", () => {
  it("preserves owning identity metadata and class statics", () => {
    assert.isFunction(PackageName)
    for (const [identifier, schema] of [
      [$I.id("ScopedPackageName"), ScopedPackageName],
      [$I.id("UnscopedPackageName"), UnscopedPackageName],
      [$I.id("PackageName"), PackageName]
    ] as const) {
      assert.include(S.resolveAnnotations(schema), { identifier })
    }
  })

  it.effect(
    "encodes decoded scoped and unscoped names without changing bytes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      for (const name of ["lodash", "@scope/pkg"]) {
        const decoded = yield* PackageName.decodeEffect(name)
        const value = yield* PackageName.encodeEffect(decoded)
        assert.strictEqual(value, name)
      }
    })
  )

  it.effect(
    "decodes valid scoped and unscoped names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const unscopedValue = yield* PackageName.decodeEffect("lodash")
      assert.strictEqual(unscopedValue, "lodash")
      const scopedValue = yield* PackageName.decodeEffect("@scope/pkg")
      assert.strictEqual(scopedValue, "@scope/pkg")
    })
  )

  it.effect(
    "rejects an invalid name with a SchemaError",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageName> {
      const error = yield* Effect.flip(PackageName.decodeEffect("BAD"))
      assert.instanceOf(error, S.SchemaError)
    })
  )

  it.effect(
    "ScopedPackageName rejects unscoped, UnscopedPackageName rejects scoped",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | PackageName> {
      const scopedValue = yield* ScopedPackageName.decodeEffect("@scope/pkg")
      assert.strictEqual(scopedValue, "@scope/pkg")
      const scopedError = yield* Effect.flip(ScopedPackageName.decodeEffect("lodash"))
      assert.instanceOf(scopedError, S.SchemaError)
      const unscopedValue = yield* UnscopedPackageName.decodeEffect("lodash")
      assert.strictEqual(unscopedValue, "lodash")
      const unscopedError = yield* Effect.flip(UnscopedPackageName.decodeEffect("@scope/pkg"))
      assert.instanceOf(unscopedError, S.SchemaError)
    })
  )

  it.effect.prop(
    "every generated unscoped name passes isValid",
    [UnscopedPackageName],
    Effect.fnUntraced(function* ([name]): Effect.fn.Return<void> {
      assert.isTrue(PackageName.isValid(name))
    })
  )

  it.effect.prop(
    "every generated scoped name passes isValid and is scoped",
    [ScopedPackageName],
    Effect.fnUntraced(function* ([name]): Effect.fn.Return<void> {
      assert.isTrue(PackageName.isValid(name))
      assert.isTrue(PackageName.isScoped(name))
    })
  )
})

describe("InvalidPackageNameError", () => {
  it("renders a message", () => {
    const error = InvalidPackageNameError.make({ input: "BAD" })
    assert.instanceOf(error, InvalidPackageNameError)
    assert.include(error.message, "BAD")
  })
})

describe("PackageName JSON Schema export", () => {
  it("scoped and unscoped names export their patterns", () => {
    const scopedId = $I.id("ScopedPackageName")
    const unscopedId = $I.id("UnscopedPackageName")
    const unionId = $I.id("PackageName")
    const scoped = String.raw`^@[a-z0-9-][a-z0-9._-]*\/[a-z0-9-][a-z0-9._-]*$`
    const unscopedNoLeadingHyphen = "^[a-z0-9][a-z0-9._-]*$"
    const scopedDef = S.toJsonSchemaDocument(ScopedPackageName).definitions[scopedId]
    assertDefined(scopedDef)
    assert.propertyVal(scopedDef, "pattern", scoped)
    const unscopedDef = S.toJsonSchemaDocument(UnscopedPackageName).definitions[unscopedId]
    assertDefined(unscopedDef)
    assert.propertyVal(unscopedDef, "pattern", unscopedNoLeadingHyphen)
    const union = S.toJsonSchemaDocument(PackageName)
    const unionScopedDef = union.definitions[scopedId]
    const unionUnscopedDef = union.definitions[unscopedId]
    const unionRootDef = union.definitions[unionId]
    assertDefined(unionScopedDef)
    assertDefined(unionUnscopedDef)
    assertDefined(unionRootDef)
    assert.propertyVal(unionScopedDef, "pattern", scoped)
    assert.propertyVal(unionUnscopedDef, "pattern", unscopedNoLeadingHyphen)
    assert.deepPropertyVal(unionRootDef, "anyOf", [
      { $ref: "#/$defs/@beep~1package-json~1ScopedPackageName" },
      { $ref: "#/$defs/@beep~1package-json~1UnscopedPackageName" }
    ])
  })
})
