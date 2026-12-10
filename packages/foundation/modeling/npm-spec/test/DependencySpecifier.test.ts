import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type {
  ClassifiedSpecifier,
  DependencyProtocol,
  DependencySpecifierBrand
} from "@beep/npm-spec/DependencySpecifier"
import {
  CatalogSpecifier,
  DependencySpecifier,
  DistTagSpecifier,
  InvalidDependencySpecifierError,
  RangeSpecifier,
  RawSpecifier,
  WorkspaceSpecifier
} from "@beep/npm-spec/DependencySpecifier"

describe("DependencySpecifier schema", () => {
  const valid = [
    "^1.0.0",
    "~2.3.4",
    ">=1.0.0 <2.0.0",
    "1.2.3",
    "*",
    "1.x",
    "latest",
    "next",
    "https://example.com/pkg.tgz",
    "git+https://github.com/user/repo.git",
    "git+ssh://git@github.com/user/repo.git",
    "github:u/r",
    "gist:abc",
    "bitbucket:u/r",
    "gitlab:u/r",
    "user/repo",
    "user/repo#branch",
    "file:../local-pkg",
    "npm:lodash@^4.0.0",
    "catalog:silk",
    "workspace:*"
  ]

  it.effect(
    "accepts every recognized specifier",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      for (const specifier of valid) {
        const value = yield* DependencySpecifier.decodeEffect(specifier)
        assert.strictEqual(value, specifier)
      }
    })
  )

  it.effect(
    "rejects garbage, unknown protocols and empty string",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, DependencySpecifierBrand> {
      for (const specifier of ["!!garbage", "patch:lodash", ""]) {
        const error = yield* Effect.flip(DependencySpecifier.decodeEffect(specifier))
        assert.instanceOf(error, S.SchemaError, specifier)
      }
    })
  )
})

describe("DependencySpecifier.protocolOf", () => {
  const cases: ReadonlyArray<readonly [string, DependencyProtocol]> = [
    ["^1.0.0", "range"],
    ["1.x", "range"],
    ["*", "range"],
    [">=1.0.0 <2.0.0", "range"],
    ["latest", "tag"],
    ["git+https://github.com/u/r.git", "git"],
    ["github:u/r", "git"],
    ["user/repo", "git"],
    ["file:../x", "file"],
    ["./local", "file"],
    ["/absolute/path", "file"],
    ["link:../x", "link"],
    ["portal:../x", "portal"],
    ["catalog:silk", "catalog"],
    ["workspace:*", "workspace"],
    ["https://x.com/a.tgz", "url"],
    ["npm:lodash@^4", "npm"],
    ["!!garbage", "unknown"]
  ]

  it("classifies each specifier", () => {
    for (const [specifier, protocol] of cases) {
      assert.strictEqual(DependencySpecifier.protocolOf(specifier), protocol, specifier)
    }
  })

  it("isValid agrees with protocolOf, including bare paths", () => {
    assert.isTrue(DependencySpecifier.isValid("/absolute/path"))
    assert.strictEqual(DependencySpecifier.protocolOf("/absolute/path"), "file")
    assert.isTrue(DependencySpecifier.isValid("./local"))
    assert.strictEqual(DependencySpecifier.protocolOf("./local"), "file")
    assert.isFalse(DependencySpecifier.isValid("!!garbage"))
  })

  it("isRange decodes ranges purely (no tag, no protocol)", () => {
    assert.isTrue(DependencySpecifier.isRange("^1.0.0"))
    assert.isTrue(DependencySpecifier.isRange(">=1.0.0 <2.0.0"))
    assert.isFalse(DependencySpecifier.isRange("latest"))
    assert.isFalse(DependencySpecifier.isRange("workspace:*"))
    assertSome(DependencySpecifier.parseRange("^1.0.0"), O.getOrThrow(DependencySpecifier.parseRange("^1.0.0")))
    assertNone(DependencySpecifier.parseRange("latest"))
  })
})

describe("DependencySpecifier.catalogNameOf", () => {
  it("is Some(name) for a named catalog", () => {
    assertSome(DependencySpecifier.catalogNameOf("catalog:react18"), "react18")
    assertSome(DependencySpecifier.catalogNameOf("catalog:build"), "build")
  })

  it("is None for the default catalog — bare and whitespace-only", () => {
    assertNone(DependencySpecifier.catalogNameOf("catalog:"))
    assertNone(DependencySpecifier.catalogNameOf("catalog:  "))
  })

  it("is None for non-catalog input (only meaningful when isCatalog is true)", () => {
    assertNone(DependencySpecifier.catalogNameOf("workspace:*"))
    assertNone(DependencySpecifier.catalogNameOf("^1.0.0"))
    assertNone(DependencySpecifier.catalogNameOf(""))
  })

  it.effect(
    "agrees with FromString's CatalogSpecifier classification (one extraction, not two)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      for (const specifier of ["catalog:", "catalog:react18"]) {
        const classified = yield* DependencySpecifier.FromString.decodeUnknownEffect(specifier)
        if (!CatalogSpecifier.is(classified)) return assert.fail(`expected a CatalogSpecifier for ${specifier}`)
        assert.deepStrictEqual(classified.name, DependencySpecifier.catalogNameOf(specifier), specifier)
      }
    })
  )
})

describe("DependencySpecifier.resolveWorkspace", () => {
  it("projects the range modifiers against a concrete version", () => {
    assert.strictEqual(DependencySpecifier.resolveWorkspace("workspace:*", "1.2.3"), "1.2.3")
    assert.strictEqual(DependencySpecifier.resolveWorkspace("workspace:", "1.2.3"), "1.2.3")
    assert.strictEqual(DependencySpecifier.resolveWorkspace("workspace:^", "1.2.3"), "^1.2.3")
    assert.strictEqual(DependencySpecifier.resolveWorkspace("workspace:~", "1.2.3"), "~1.2.3")
  })

  it("passes a pinned range through unchanged", () => {
    assert.strictEqual(DependencySpecifier.resolveWorkspace("workspace:1.0.0", "1.2.3"), "1.0.0")
    assert.strictEqual(DependencySpecifier.resolveWorkspace("workspace:^2.0.0", "1.2.3"), "^2.0.0")
  })

  it("projects an alias form (workspace:pkg@…) to pnpm's npm: publish alias", () => {
    assert.strictEqual(DependencySpecifier.resolveWorkspace("workspace:foo@*", "1.2.3"), "npm:foo@1.2.3")
    assert.strictEqual(DependencySpecifier.resolveWorkspace("workspace:foo@^", "1.2.3"), "npm:foo@^1.2.3")
    assert.strictEqual(DependencySpecifier.resolveWorkspace("workspace:foo@~", "1.2.3"), "npm:foo@~1.2.3")
    assert.strictEqual(DependencySpecifier.resolveWorkspace("workspace:foo@2.0.0", "1.2.3"), "npm:foo@2.0.0")
  })

  it("splits a scoped alias at the LAST @, keeping the scope's leading @", () => {
    assert.strictEqual(DependencySpecifier.resolveWorkspace("workspace:@scope/foo@*", "1.2.3"), "npm:@scope/foo@1.2.3")
    assert.strictEqual(DependencySpecifier.resolveWorkspace("workspace:@scope/foo@^", "1.2.3"), "npm:@scope/foo@^1.2.3")
    assert.strictEqual(
      DependencySpecifier.resolveWorkspace("workspace:@scope/foo@^1.0.0", "1.2.3"),
      "npm:@scope/foo@^1.0.0"
    )
  })

  it("returns non-workspace input unchanged", () => {
    assert.strictEqual(DependencySpecifier.resolveWorkspace("^1.0.0", "1.2.3"), "^1.0.0")
    assert.strictEqual(DependencySpecifier.resolveWorkspace("catalog:", "1.2.3"), "catalog:")
  })
})

describe("DependencySpecifier.workspaceTargetOf", () => {
  it("extracts the target package name of an alias form", () => {
    assertSome(DependencySpecifier.workspaceTargetOf("workspace:foo@*"), "foo")
    assertSome(DependencySpecifier.workspaceTargetOf("workspace:foo@^1.0.0"), "foo")
    assertSome(DependencySpecifier.workspaceTargetOf("workspace:@scope/foo@~"), "@scope/foo")
  })

  it("is None for the plain form and for non-workspace input", () => {
    assertNone(DependencySpecifier.workspaceTargetOf("workspace:*"))
    assertNone(DependencySpecifier.workspaceTargetOf("workspace:^1.0.0"))
    const loneScopedNameHasItsOnlyAtAtIndexZero = "workspace:@scope/foo"
    assertNone(DependencySpecifier.workspaceTargetOf(loneScopedNameHasItsOnlyAtAtIndexZero))
    assertNone(DependencySpecifier.workspaceTargetOf("^1.0.0"))
    assertNone(DependencySpecifier.workspaceTargetOf("catalog:"))
  })
})

describe("WorkspaceSpecifier#resolve", () => {
  it.effect(
    "applies the same projection to the decoded range",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const cases: ReadonlyArray<readonly [string, string]> = [
        ["workspace:*", "1.2.3"],
        ["workspace:^", "^1.2.3"],
        ["workspace:~", "~1.2.3"],
        ["workspace:2.0.0", "2.0.0"],
        ["workspace:foo@*", "npm:foo@1.2.3"],
        ["workspace:@scope/foo@^", "npm:@scope/foo@^1.2.3"]
      ]
      for (const [specifier, expected] of cases) {
        const classified = yield* DependencySpecifier.FromString.decodeUnknownEffect(specifier)
        assert.instanceOf(classified, WorkspaceSpecifier, specifier)
        assert.isTrue(WorkspaceSpecifier.is(classified))
        assert.strictEqual(classified.resolve("1.2.3"), expected, specifier)
        assert.strictEqual(
          DependencySpecifier.resolveWorkspace(specifier, "1.2.3"),
          expected,
          `the static and the instance method share one projection: ${specifier}`
        )
      }
    })
  )
})

describe("DependencySpecifier.decode", () => {
  it.effect(
    "returns the branded value for a valid specifier",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, InvalidDependencySpecifierError> {
      const decoded = yield* DependencySpecifier.decode("^1.0.0")
      assert.strictEqual(decoded, "^1.0.0")
    })
  )

  it.effect(
    "fails with InvalidDependencySpecifierError for an empty string",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, DependencySpecifierBrand> {
      const error = yield* Effect.flip(DependencySpecifier.decode(""))
      assert.instanceOf(error, InvalidDependencySpecifierError)
      assert.strictEqual(error.input, "")
    })
  )
})

describe("DependencySpecifier.FromString", () => {
  it.effect(
    "classifies each case and preserves the raw string",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const defaultCatalog = yield* DependencySpecifier.FromString.decodeUnknownEffect("catalog:")
      if (!CatalogSpecifier.is(defaultCatalog)) return assert.fail("expected a CatalogSpecifier")
      assertNone(defaultCatalog.name)
      assert.strictEqual(defaultCatalog.raw, "catalog:")

      const namedCatalog = yield* DependencySpecifier.FromString.decodeUnknownEffect("catalog:react18")
      assert.isTrue(CatalogSpecifier.is(namedCatalog))
      if (!CatalogSpecifier.is(namedCatalog)) assert.fail("expected a CatalogSpecifier")
      assertSome(namedCatalog.name, "react18")

      const ws = yield* DependencySpecifier.FromString.decodeUnknownEffect("workspace:^1.2.3")
      assert.instanceOf(ws, WorkspaceSpecifier)
      assert.isTrue(WorkspaceSpecifier.is(ws))
      assert.strictEqual(ws.range, "^1.2.3")

      const range = yield* DependencySpecifier.FromString.decodeUnknownEffect("^1.0.0")
      assert.isTrue(RangeSpecifier.is(range))

      const bareVersion = yield* DependencySpecifier.FromString.decodeUnknownEffect("1.2.3")
      assert.isTrue(RangeSpecifier.is(bareVersion))

      const tag = yield* DependencySpecifier.FromString.decodeUnknownEffect("latest")
      assert.isTrue(DistTagSpecifier.is(tag))

      for (const rawForm of [
        "file:../x",
        "link:../x",
        "portal:../pkg",
        "npm:lodash@^4",
        "git+https://github.com/u/r.git",
        "https://x.com/a.tgz"
      ]) {
        const raw = yield* DependencySpecifier.FromString.decodeUnknownEffect(rawForm)
        assert.isTrue(RawSpecifier.is(raw), rawForm)
        assert.strictEqual(raw.raw, rawForm)
      }
    })
  )

  it.effect(
    "fails decoding an invalid specifier",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ClassifiedSpecifier> {
      for (const bad of ["", "!!garbage", "patch:lodash"]) {
        const error = yield* Effect.flip(DependencySpecifier.FromString.decodeEffect(bad))
        assert.instanceOf(error, S.SchemaError, bad)
      }
    })
  )

  // literal-case: dependency specifier grammar fixtures for round-trip property testing
  const RecognizedFixtures = S.Literals([
    "catalog:",
    "catalog:react18",
    "workspace:*",
    "workspace:^1.2.3",
    "workspace:foo@*",
    "^1.0.0",
    "1.2.3",
    ">=1.0.0 <2.0.0",
    "1.x",
    "latest",
    "next",
    "file:../local-pkg",
    "link:../x",
    "portal:../x",
    "npm:lodash@^4.0.0",
    "git+https://github.com/user/repo.git",
    "github:u/r",
    "https://example.com/pkg.tgz"
  ])

  it.effect.prop(
    "encode(decode(s)) === s for every recognized specifier (byte-for-byte round-trip)",
    [RecognizedFixtures],
    Effect.fnUntraced(function* ([specifier]): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* DependencySpecifier.FromString.decodeEffect(specifier)
      const encoded = yield* DependencySpecifier.FromString.encodeUnknownEffect(decoded)
      assert.strictEqual(encoded, specifier)
    })
  )
})
