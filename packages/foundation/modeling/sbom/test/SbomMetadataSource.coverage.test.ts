import { assert, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { PackageDecodeError } from "@beep/package-json/Package"
import { Package } from "@beep/package-json/Package"
import { Contact, Supplier } from "@beep/sbom/SbomDocument"
import { SbomMetadataSource } from "@beep/sbom/SbomMetadataSource"

import { defaultRuns } from "./support/fcRuns.ts"

it.effect(
  "projects maintainer contact names with and without an email",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError> {
    const pkg = yield* Package.decode({
      name: "example",
      version: "1.0.0",
      maintainers: [{ name: "No email" }, { name: "Email", email: "dev@example.com" }]
    })
    assert.deepStrictEqual(SbomMetadataSource.rootComponent(pkg).authors, [
      Contact.make({ name: "No email" }),
      Contact.make({ name: "Email", email: "dev@example.com" })
    ])
  })
)

it.effect(
  "keeps metadata derivation on the static facade after reflective construction",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const instance: unknown = Reflect.construct(SbomMetadataSource, [])
    assertTrue(instance instanceof SbomMetadataSource, "the private constructor blocks only typed construction")
    assert.notProperty(instance, "fromPackage", "reflective construction acquires no instance derivation methods")
    assert.notProperty(instance, "rootComponent")
    assert.notProperty(instance, "npmPurl")
    assert.strictEqual(SbomMetadataSource.npmPurl("example", "1.0.0"), "pkg:npm/example@1.0.0")
  })
)

it.effect.prop(
  "preserves every supplied supplier URL when deriving document metadata",
  [Arbitrary.schema(S.String.pipe(S.Array))],
  Effect.fnUntraced(function* ([urls]): Effect.fn.Return<void, PackageDecodeError> {
    const pkg = yield* Package.decode({ name: "example", version: "1.0.0" })
    const supplier = Supplier.make({ name: "Example", url: urls })
    const metadata = SbomMetadataSource.fromPackage(pkg, { supplier })
    assertTrue(Supplier.is(metadata.supplier))
    assert.strictEqual(metadata.supplier.name, supplier.name)
    assert.deepStrictEqual(metadata.supplier.url, urls)
    assert.deepStrictEqual(supplier.url, urls)
  }),
  defaultRuns
)
