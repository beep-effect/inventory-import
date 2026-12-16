import { assert, describe, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import type * as R from "effect/Record"
import type * as S from "effect/Schema"

import { Package } from "@beep/package-json/Package"

const base = { name: "@scope/pkg", version: "1.0.0" }

const decode = (extra: R.ReadonlyRecord<string, unknown>) => Package.schema.decodeEffect({ ...base, ...extra })
const encode = (pkg: Package) => Package.schema.encodeUnknownEffect(pkg)

describe("maintainers (CycloneDX 1.6 component.authors and metadata.supplier.contact, NTIA elements 1 and 6)", () => {
  it.effect(
    "decodes the object form into People",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const pkg = yield* decode({
        maintainers: [{ name: "Dee", email: "dee@example.com" }, { name: "Ray" }]
      })
      assertDefined(pkg.maintainers)
      assert.lengthOf(pkg.maintainers, 2)
      assert.strictEqual(pkg.maintainers[0]?.name, "Dee")
      assert.strictEqual(pkg.maintainers[0]?.email, "dee@example.com")
      assert.strictEqual(pkg.maintainers[1]?.name, "Ray")
    })
  )

  it.effect(
    "decodes the shorthand string form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const pkg = yield* decode({ maintainers: ["Dee <dee@example.com> (https://dee.example)"] })
      assertDefined(pkg.maintainers)
      assert.strictEqual(pkg.maintainers[0]?.name, "Dee")
      assert.strictEqual(pkg.maintainers[0]?.email, "dee@example.com")
      assert.strictEqual(pkg.maintainers[0]?.url, "https://dee.example")
    })
  )

  it.effect(
    "round-trips each encoding, per maintainer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const wire = [{ name: "Dee", email: "dee@example.com" }, "Ray <ray@example.com>"]
      const decoded = yield* decode({ maintainers: wire })
      const encoded = yield* encode(decoded)
      assert.deepStrictEqual<unknown>(
        encoded.maintainers,
        wire,
        "a mixed array must not be normalized into one shape; guards fidelity, not modeling, as rest round-trips too"
      )
    })
  )

  it.effect(
    "keeps unknown keys on a maintainer object",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const wire = [{ name: "Dee", github: "@dee" }]
      const decoded = yield* decode({ maintainers: wire })
      const encoded = yield* encode(decoded)
      assert.deepStrictEqual<unknown>(encoded.maintainers, wire)
    })
  )

  it.effect(
    "is absent when the manifest omits it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const pkg = yield* decode({})
      assert.isUndefined(pkg.maintainers)
      const encoded = yield* encode(pkg)
      assert.isFalse("maintainers" in encoded, "absence must not materialize an empty array on the way out")
    })
  )
})

describe("keywords (CycloneDX 1.6 component.tags)", () => {
  it.effect(
    "decodes a string array",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const pkg = yield* decode({ keywords: ["effect", "sbom", "cyclonedx"] })
      assert.deepStrictEqual(pkg.keywords, ["effect", "sbom", "cyclonedx"])
    })
  )

  it.effect(
    "round-trips order verbatim",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const wire = ["zebra", "alpha", "middle"]
      const decoded = yield* decode({ keywords: wire })
      const encoded = yield* encode(decoded)
      assert.deepStrictEqual<unknown>(
        encoded.keywords,
        wire,
        "keyword order is authored: sorting would rewrite legal input"
      )
    })
  )

  it.effect(
    "an empty array stays an empty array, not an absent key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* decode({ keywords: [] })
      const encoded = yield* encode(decoded)
      assert.deepStrictEqual<unknown>(encoded.keywords, [])
    })
  )

  it.effect(
    "is absent when the manifest omits it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const pkg = yield* decode({})
      assert.isUndefined(pkg.keywords)
    })
  )
})

describe("the compliance field set is complete against the mapping (funding has no CycloneDX 1.6 externalReference type)", () => {
  it.effect(
    "every field the CycloneDX 1.6 + NTIA mapping reads is modeled",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const pkg = yield* decode({
        description: "a package",
        license: "MIT",
        author: "Dee <dee@example.com>",
        contributors: ["Ray"],
        maintainers: ["Sam"],
        keywords: ["k"],
        repository: "effected/kit",
        bugs: "https://github.com/effected/kit/issues",
        homepage: "https://effected.dev"
      })
      for (const field of [
        "name",
        "version",
        "description",
        "license",
        "author",
        "contributors",
        "maintainers",
        "keywords",
        "repository",
        "bugs",
        "homepage"
      ] as const) {
        assert.isDefined(
          pkg[field],
          `${field} should be modeled and populated: SbomMetadataSource.fromPackage reads it`
        )
      }
    })
  )
})
