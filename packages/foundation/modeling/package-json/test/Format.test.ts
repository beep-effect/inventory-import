import { assert, describe, it } from "@effect/vitest"
import { assertDefined, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { StringRecordField } from "@beep/package-json/ManifestFields"
import type { PackageDecodeError } from "@beep/package-json/Package"
import { Package } from "@beep/package-json/Package"
import type { InvalidVersionError } from "@beep/semver/SemVer"

import { renderJson, resolveFormatOptions, resolveIndent } from "../src/internal/format.ts"
import { fcRuns } from "./support/fcRuns.ts"
import { JsonRecord, fixtureText } from "./support/fixtureText.ts"

const minimal = { name: "my-pkg", version: "1.0.0" }

const decodeAndRender = (params: {
  readonly raw: Readonly<Record<string, unknown>>
  readonly options?: Parameters<Package["toJsonString"]>[0]
}) => Effect.map(Package.decode(params.raw), (pkg) => pkg.toJsonString(params.options))

const indexOfKey = (params: { readonly keys: ReadonlyArray<string>; readonly key: string }): number =>
  O.getOrThrow(A.findFirstIndex(params.keys, (entry) => entry === params.key))

describe("pipeable formatting helpers", () => {
  it("resolves indent identically in direct and pipeable forms", () => {
    const source = '{\n\t"name": "my-pkg"\n}'
    assert.strictEqual(resolveIndent("preserve", source), "\t")
    assert.strictEqual(pipe("preserve", resolveIndent(source)), "\t")
    assert.strictEqual(pipe("preserve", resolveIndent(undefined)), 2)
    assert.strictEqual(pipe("preserve", resolveIndent("{}")), 2)
    assert.strictEqual(pipe("tab", resolveIndent(undefined)), "\t")
    assert.strictEqual(pipe(4, resolveIndent(undefined)), 4)
    assert.strictEqual(pipe(undefined, resolveIndent(undefined)), 2)
  })

  it("renders identical bytes in direct and pipeable forms", () => {
    const raw = { version: "1.0.0", dependencies: {}, name: "my-pkg" }
    const canonical = resolveFormatOptions()
    const unsorted = resolveFormatOptions({ indent: 0, sort: false, stripEmpty: false, newline: false })
    assert.strictEqual(renderJson(raw, canonical), '{\n  "name": "my-pkg",\n  "version": "1.0.0"\n}\n')
    assert.strictEqual(pipe(raw, renderJson(canonical)), renderJson(raw, canonical))
    assert.strictEqual(pipe(raw, renderJson(unsorted)), '{"version":"1.0.0","dependencies":{},"name":"my-pkg"}')
    assert.strictEqual(pipe(raw, renderJson(unsorted)), renderJson(raw, unsorted))
  })
})

describe("PackageFormatOptions.indent", () => {
  it.effect(
    "a number indents with that many spaces",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError> {
      const json = yield* decodeAndRender({ raw: minimal, options: { indent: 4 } })
      assert.isTrue(Str.includes('\n    "name"')(json))
    })
  )

  it.effect(
    '"tab" indents with real tabs',
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError> {
      const json = yield* decodeAndRender({ raw: minimal, options: { indent: "tab" } })
      assert.isTrue(Str.includes('\n\t"name"')(json))
      assert.isFalse(Str.includes("  ")(json))
    })
  )

  it.effect(
    '"preserve" reuses tab indentation detected from sourceText',
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError> {
      const source = '{\n\t"name": "my-pkg",\n\t"version": "1.0.0"\n}\n'
      const json = yield* decodeAndRender({ raw: minimal, options: { indent: "preserve", sourceText: source } })
      assert.isTrue(Str.includes('\n\t"name"')(json))
    })
  )

  it.effect(
    '"preserve" reuses a space-count indentation detected from sourceText',
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError> {
      const source = '{\n    "name": "my-pkg",\n    "version": "1.0.0"\n}\n'
      const json = yield* decodeAndRender({ raw: minimal, options: { indent: "preserve", sourceText: source } })
      assert.isTrue(Str.includes('\n    "name"')(json))
      assert.isFalse(Str.includes("\t")(json))
    })
  )

  it.effect(
    '"preserve" without sourceText falls back to the two-space default',
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError> {
      const json = yield* decodeAndRender({ raw: minimal, options: { indent: "preserve" } })
      assert.isTrue(Str.includes('\n  "name"')(json))
    })
  )

  it.effect(
    '"preserve" with an unindented source falls back to the two-space default',
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError> {
      const json = yield* decodeAndRender({
        raw: minimal,
        options: {
          indent: "preserve",
          sourceText: '{"name":"my-pkg","version":"1.0.0"}'
        }
      })
      assert.isTrue(Str.includes('\n  "name"')(json))
    })
  )

  it.effect(
    "sourceText is ignored when indent is explicit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError> {
      const source = '{\n\t"name": "my-pkg",\n\t"version": "1.0.0"\n}\n'
      const json = yield* decodeAndRender({ raw: minimal, options: { indent: 2, sourceText: source } })
      assert.isTrue(Str.includes('\n  "name"')(json))
      assert.isFalse(Str.includes("\t")(json))
    })
  )
})

describe("canonical top-level key order (sort-package-json@4.0.0)", () => {
  it.effect(
    "places packageManager before engines and devEngines",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | S.SchemaError> {
      const json = yield* decodeAndRender({
        raw: {
          ...minimal,
          devEngines: { packageManager: { name: "pnpm" } },
          engines: { node: ">=24" },
          packageManager: "pnpm@10.0.0"
        }
      })
      const parsed = yield* JsonRecord.FromJson.decodeEffect(json)
      const keys = R.keys(parsed)
      assert.isBelow(indexOfKey({ keys, key: "packageManager" }), indexOfKey({ keys, key: "engines" }))
      assert.isBelow(indexOfKey({ keys, key: "engines" }), indexOfKey({ keys, key: "devEngines" }))
    })
  )

  it.effect(
    "places sideEffects after author/contributors and before type",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | S.SchemaError> {
      const json = yield* decodeAndRender({
        raw: {
          ...minimal,
          type: "module",
          sideEffects: false,
          author: "C. Spencer Beggs"
        }
      })
      const parsed = yield* JsonRecord.FromJson.decodeEffect(json)
      const keys = R.keys(parsed)
      assert.isBelow(indexOfKey({ keys, key: "author" }), indexOfKey({ keys, key: "sideEffects" }))
      assert.isBelow(indexOfKey({ keys, key: "sideEffects" }), indexOfKey({ keys, key: "type" }))
    })
  )

  it.effect(
    "places publishConfig after os/cpu, near the end of the known keys",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | S.SchemaError> {
      const json = yield* decodeAndRender({
        raw: {
          ...minimal,
          publishConfig: { access: "public" },
          cpu: ["arm64"],
          os: ["darwin"]
        }
      })
      const parsed = yield* JsonRecord.FromJson.decodeEffect(json)
      const keys = R.keys(parsed)
      assert.isBelow(indexOfKey({ keys, key: "os" }), indexOfKey({ keys, key: "cpu" }))
      assert.isBelow(indexOfKey({ keys, key: "cpu" }), indexOfKey({ keys, key: "publishConfig" }))
    })
  )

  it.effect(
    "appends unknown public keys alphabetically, then _-prefixed keys",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | S.SchemaError> {
      const json = yield* decodeAndRender({
        raw: {
          ...minimal,
          zebra: 1,
          aardvark: 2,
          _meta: 3,
          pnpm: { overrides: {} }
        }
      })
      const parsed = yield* JsonRecord.FromJson.decodeEffect(json)
      const keys = R.keys(parsed)
      assert.isBelow(
        indexOfKey({ keys, key: "pnpm" }),
        indexOfKey({ keys, key: "aardvark" }),
        "pnpm is a known key; the unknowns follow it"
      )
      assert.isBelow(
        indexOfKey({ keys, key: "aardvark" }),
        indexOfKey({ keys, key: "zebra" }),
        "unknown public keys sort alphabetically"
      )
      assert.isBelow(
        indexOfKey({ keys, key: "zebra" }),
        indexOfKey({ keys, key: "_meta" }),
        "private unknown keys follow the public ones"
      )
    })
  )

  it.effect(
    "alphabetizes scripts, engines and object-form bin entries",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | S.SchemaError> {
      const json = yield* decodeAndRender({
        raw: {
          ...minimal,
          scripts: { test: "vitest", build: "tsc", lint: "biome check" },
          engines: { pnpm: ">=10", node: ">=24" },
          bin: { zzz: "./z.js", aaa: "./a.js" }
        }
      })
      const parsed = yield* JsonRecord.FromJson.decodeEffect(json)
      assertTrue(StringRecordField.is(parsed.scripts))
      assertTrue(StringRecordField.is(parsed.engines))
      assertTrue(StringRecordField.is(parsed.bin))
      assert.deepStrictEqual(R.keys(parsed.scripts), ["build", "lint", "test"])
      assert.deepStrictEqual(R.keys(parsed.engines), ["node", "pnpm"])
      assert.deepStrictEqual(R.keys(parsed.bin), ["aaa", "zzz"])
    })
  )

  it.effect(
    "keeps an own __proto__ entry in a sorted nested map",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | S.SchemaError> {
      const raw = yield* JsonRecord.FromJson.decodeEffect(
        '{"name":"my-pkg","version":"1.0.0","scripts":{"z":"last","__proto__":"kept","a":"first"}}'
      )
      const json = yield* decodeAndRender({ raw })
      const parsed = yield* JsonRecord.FromJson.decodeEffect(json)
      assertTrue(StringRecordField.is(parsed.scripts))
      assert.deepStrictEqual(R.keys(parsed.scripts), ["__proto__", "a", "z"])
      const descriptor = Object.getOwnPropertyDescriptor(parsed.scripts, "__proto__")
      assertDefined(descriptor)
      assert.strictEqual(descriptor.value, "kept")
      assert.strictEqual(
        json,
        '{\n  "name": "my-pkg",\n  "version": "1.0.0",\n  "scripts": {\n    "__proto__": "kept",\n    "a": "first",\n    "z": "last"\n  }\n}\n'
      )
    })
  )

  it.effect(
    "strips a defaulted empty scripts map like the dependency maps",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | S.SchemaError> {
      const json = yield* decodeAndRender({ raw: minimal })
      const parsed = yield* JsonRecord.FromJson.decodeEffect(json)
      assert.isFalse("scripts" in parsed)
      assert.isFalse("dependencies" in parsed)
    })
  )
})

describe("people-field wire form survives the strict format path", () => {
  it.effect(
    "string-form author is not rewritten to object form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError> {
      const json = yield* decodeAndRender({
        raw: { ...minimal, author: "Ann Lee <ann@x.dev> (https://x.dev)" },
        options: { newline: false }
      })
      assert.strictEqual(
        json,
        '{\n  "name": "my-pkg",\n  "version": "1.0.0",\n  "author": "Ann Lee <ann@x.dev> (https://x.dev)"\n}'
      )
    })
  )

  it.effect(
    "mixed-form contributors each keep their own encoding",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | S.SchemaError> {
      const json = yield* decodeAndRender({
        raw: { ...minimal, contributors: ["Bo <bo@x.dev>", { name: "Cy", role: "reviewer" }] },
        options: { newline: false }
      })
      const parsed = yield* JsonRecord.FromJson.decodeEffect(json)
      assert.deepStrictEqual(parsed.contributors, ["Bo <bo@x.dev>", { name: "Cy", role: "reviewer" }])
    })
  )

  it.effect(
    "unknown keys on an object-form author are not dropped",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | S.SchemaError> {
      const json = yield* decodeAndRender({
        raw: { ...minimal, author: { name: "Dee", twitter: "@dee" } },
        options: { newline: false }
      })
      const parsed = yield* JsonRecord.FromJson.decodeEffect(json)
      assert.deepStrictEqual(parsed.author, { name: "Dee", twitter: "@dee" })
    })
  )

  it.effect(
    "editing another field leaves the string author encoding alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | InvalidVersionError | S.SchemaError> {
      const pkg = yield* Package.decode({ ...minimal, author: "Ann Lee <ann@x.dev>" })
      const bumped = yield* Package.setVersion(pkg, "1.1.0")
      const parsed = yield* JsonRecord.FromJson.decodeEffect(bumped.toJsonString())
      assert.strictEqual(parsed.version, "1.1.0")
      assert.strictEqual(parsed.author, "Ann Lee <ann@x.dev>")
    })
  )

  it.effect(
    "a manifest with a string author round-trips byte-identically",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | S.SchemaError> {
      const source = '{\n\t"name": "my-pkg",\n\t"version": "1.0.0",\n\t"author": "Ann Lee <ann@x.dev>"\n}\n'
      const raw = yield* JsonRecord.FromJson.decodeEffect(source)
      const output = yield* decodeAndRender({ raw, options: { indent: "preserve", sourceText: source } })
      assert.strictEqual(output, source)
    })
  )
})

describe("byte parity with frozen sort-package-json@4.0.0 output on real manifests", () => {
  const fixtures = ["root", "package-json", "semver", "toml", "workspaces"] as const

  for (const name of fixtures) {
    it.effect(
      `${name}.input.json round-trips byte-identically with indent: "preserve"`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | S.SchemaError> {
        const input = fixtureText(`${name}.input.json`)
        const expected = fixtureText(`${name}.expected.json`)
        const raw = yield* JsonRecord.FromJson.decodeEffect(input)
        const output = yield* decodeAndRender({ raw, options: { indent: "preserve", sourceText: input } })
        assert.strictEqual(output, expected)
      })
    )
  }

  it.effect(
    'tab-indented sources produce identical output via indent: "tab"',
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | S.SchemaError> {
      const input = fixtureText("root.input.json")
      const raw = yield* JsonRecord.FromJson.decodeEffect(input)
      const viaPreserve = yield* decodeAndRender({ raw, options: { indent: "preserve", sourceText: input } })
      const viaTab = yield* decodeAndRender({ raw, options: { indent: "tab" } })
      assert.strictEqual(viaTab, viaPreserve)
    })
  )
})

describe("renderJson property", () => {
  it.effect.prop(
    "unsorted, unstripped output parses back to the generated record",
    [S.Record(S.String, S.String)],
    Effect.fnUntraced(function* ([raw]): Effect.fn.Return<void, S.SchemaError> {
      const text = renderJson(raw, resolveFormatOptions({ sort: false, stripEmpty: false, newline: false }))
      const parsed = yield* JsonRecord.FromJson.decodeEffect(text)
      assert.deepStrictEqual(parsed, raw)
    }),
    { arbitrary: fcRuns(50) }
  )
})
