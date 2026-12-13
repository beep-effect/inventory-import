import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Sbom, SbomInput, SbomJsonOptions } from "@beep/sbom/Sbom"
import { Component, Contact, SbomMetadata, Supplier } from "@beep/sbom/SbomDocument"
import { UnknownValue } from "@beep/schema/Wire"

class ComponentDocument extends S.Opaque<ComponentDocument, { readonly brand: unique symbol }>()(
  S.Struct({
    metadata: S.Struct({ component: S.Record(S.String, S.Unknown) })
  })
) {
  static readonly is = S.is(ComponentDocument)
}

class MetadataDocument extends S.Opaque<MetadataDocument, { readonly brand: unique symbol }>()(
  S.Struct({
    metadata: S.Struct({
      supplier: S.Struct({ name: S.String }),
      authors: S.Array(S.Struct({ name: S.String })),
      timestamp: S.String
    })
  })
) {
  static readonly is = S.is(MetadataDocument)
}

const root = Component.make({
  type: "library",
  name: "@effected/sbom",
  version: "0.1.0",
  purl: "pkg:npm/%40effected%2Fsbom@0.1.0",
  bomRef: "@effected/sbom@0.1.0"
})

const dep: {
  (version: string): (name: string) => Component
  (name: string, version: string): Component
} = dual(2, (name: string, version: string): Component =>
  Component.make({
    type: "library",
    name,
    version,
    purl: `pkg:npm/${encodeURIComponent(name)}@${version}`,
    bomRef: `${name}@${version}`
  })
)

describe("Sbom.generate", () => {
  it("takes admitted components, so validation stays with the caller's make and generate cannot throw", () => {
    assert.throws(() => Component.make({ type: "application", name: "x", bomRef: "" }))
    const unadmitted: Parameters<typeof Sbom.generate>[0] = {
      // @ts-expect-error: `root` must be a `Component`, not its encoded shape.
      root: { type: "application", name: "x" },
      components: []
    }
    assert.strictEqual(
      A.length(unadmitted.components),
      0,
      "a plain record is not an admitted component, so it does not type-check"
    )
    const admitted = Component.make({ type: "application", name: "x", bomRef: "x" })
    assert.strictEqual(
      A.length(Sbom.generate({ root: admitted, components: [admitted] }).components),
      1,
      "generate takes an admitted component as is; an empty bom-ref (refType minLength 1) fails at Component.make"
    )
  })

  it("is a plain function — no Effect, no error channel", () => {
    const document = Sbom.generate({ root, components: [] })
    assert.strictEqual(
      document.bomFormat,
      "CycloneDX",
      "an owned model over validated Schema values cannot fail, so generate and toJson have no error channel"
    )
    assert.strictEqual(document.specVersion, "1.6", "needing yield* here would lose the pure-tier claim")
  })

  it("carries the root component as metadata.component", () => {
    const document = Sbom.generate({ root, components: [] })
    assert.strictEqual(document.metadata?.component?.name, "@effected/sbom")
  })

  it("sorts components by name for a stable document", () => {
    const document = Sbom.generate({ root, components: [dep("zulu", "1.0.0"), dep("alpha", "2.0.0")] })
    assert.deepStrictEqual(
      A.map(document.components, (c) => c.name),
      ["alpha", "zulu"],
      "the same inputs must give the same bytes, or the SBOM digest and attestation subject drift"
    )
  })

  it("sorts by code unit, not by locale collation", () => {
    const document = Sbom.generate({
      root,
      components: [dep("a", "1.0.0"), dep("é", "1.0.0"), dep("f", "1.0.0"), dep("B", "1.0.0")]
    })
    assert.deepStrictEqual(
      A.map(document.components, (c) => c.name),
      ["B", "a", "f", "é"],
      "code-unit order is the same on every host; a locale collation puts a before B and é beside e"
    )
  })

  it("is deterministic across calls", () => {
    const once = Sbom.toJson(Sbom.generate({ root, components: [dep("a", "1.0.0")] }))
    const twice = Sbom.toJson(Sbom.generate({ root, components: [dep("a", "1.0.0")] }))
    assert.strictEqual(once, twice)
  })
})

describe("Sbom.toJson", () => {
  it("emits the hyphenated `bom-ref` key, not `bomRef`", () => {
    const json: unknown = Result.getOrThrowWith(
      UnknownValue.FromJson.decodeUnknownResult(Sbom.toJson(Sbom.generate({ root, components: [] }))),
      identity
    )
    assertTrue(ComponentDocument.is(json))
    assert.property(json.metadata.component, "bom-ref")
    assert.notProperty(
      json.metadata.component,
      "bomRef",
      "the one field whose JSON name differs; emitting bomRef looks right and validates wrong"
    )
  })

  it("omits absent optional fields rather than emitting null", () => {
    const bare = Component.make({ type: "library", name: "bare" })
    const json: unknown = Result.getOrThrowWith(
      UnknownValue.FromJson.decodeUnknownResult(Sbom.toJson(Sbom.generate({ root: bare, components: [] }))),
      identity
    )
    assertTrue(ComponentDocument.is(json))
    assert.notProperty(json.metadata.component, "version")
    assert.notProperty(json.metadata.component, "purl")
    assert.notProperty(json.metadata.component, "description")
  })

  it("renders licenses in CycloneDX's wrapper shape", () => {
    const licensed = Component.make({ type: "library", name: "x", licenses: ["MIT"] })
    const json: unknown = Result.getOrThrowWith(
      UnknownValue.FromJson.decodeUnknownResult(Sbom.toJson(Sbom.generate({ root: licensed, components: [] }))),
      identity
    )
    assertTrue(ComponentDocument.is(json))
    assert.deepStrictEqual<unknown>(
      json.metadata.component["licenses"],
      [{ license: { id: "MIT" } }],
      "licenses is an array of single-key wrapper objects, not bare strings"
    )
  })

  it("carries supplier and authors onto metadata", () => {
    const document = Sbom.generate({
      root,
      components: [],
      metadata: SbomMetadata.make({
        timestamp: "2026-07-25T00:00:00.000Z",
        supplier: Supplier.make({ name: "Acme", url: ["https://acme.example"] }),
        authors: [Contact.make({ name: "Dee", email: "dee@example.com" })]
      })
    })
    const json: unknown = Result.getOrThrowWith(
      UnknownValue.FromJson.decodeUnknownResult(Sbom.toJson(document)),
      identity
    )
    assertTrue(MetadataDocument.is(json))
    assert.strictEqual(json.metadata.supplier.name, "Acme")
    assert.strictEqual(json.metadata.authors[0]?.name, "Dee")
    assert.strictEqual(json.metadata.timestamp, "2026-07-25T00:00:00.000Z")
  })

  it("honours an explicit indent", () => {
    const dense = Sbom.toJson(Sbom.generate({ root, components: [] }), { space: 0 })
    assert.isFalse(Str.includes("\n")(dense))
  })

  it("rejects an explicit undefined metadata or indent", () => {
    assert.isFalse(
      SbomInput.is({ root, components: [], metadata: undefined }),
      "a caller with no value omits the exact optional key; a present undefined fails validation"
    )
    assert.isFalse(SbomJsonOptions.is({ space: undefined }))
    assert.isTrue(SbomJsonOptions.is({}))
    const input: { readonly metadata: SbomMetadata | undefined; readonly space: number | undefined } = {
      metadata: undefined,
      space: undefined
    }
    // @ts-expect-error: `metadata` is an exact optional key; `undefined` is not a value for it.
    const generateInput: Parameters<typeof Sbom.generate>[0] = { root, components: [], metadata: input.metadata }
    // @ts-expect-error: `space` is an exact optional key; `undefined` is not a value for it.
    const jsonOptions: SbomJsonOptions.Encoded = { space: input.space }
    assert.isDefined(generateInput, "an explicit undefined does not type-check under exactOptionalPropertyTypes")
    assert.isDefined(jsonOptions)
  })
})
