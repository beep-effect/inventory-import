import { assert, describe, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { InvalidPackageManagerPinError, PackageManagerPin } from "@beep/npm-spec/PackageManagerPin"
import { UnknownValue } from "@beep/schema/Wire"
import { SemVer } from "@beep/semver/SemVer"

const quoteInput = flow(UnknownValue.FromJson.encodeResult, Result.getOrThrow)

const flipParse = (input: string) => Effect.flip(PackageManagerPin.parse(input))

describe("PackageManagerPin.parse", () => {
  it.effect(
    "parses the bare <name>@<version> form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, InvalidPackageManagerPinError> {
      const pin = yield* PackageManagerPin.parse("pnpm@11.17.0")
      assert.strictEqual(pin.name, "pnpm")
      assert.strictEqual(pin.version.toString(), "11.17.0")
      assert.strictEqual(pin.version.major, 11)
      assert.notProperty(pin, "integrity", "optionalKey: the field is absent, not present-but-undefined")
      assert.strictEqual(pin.toString(), "pnpm@11.17.0")
    })
  )

  it.effect(
    "parses the <name>@<version>+<integrity> form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, InvalidPackageManagerPinError> {
      const pin = yield* PackageManagerPin.parse("pnpm@11.17.0+sha512.deadbeef01")
      assert.strictEqual(pin.name, "pnpm")
      assert.strictEqual(pin.version.toString(), "11.17.0")
      assert.strictEqual(pin.integrity, "sha512.deadbeef01")
      assert.strictEqual(pin.toString(), "pnpm@11.17.0+sha512.deadbeef01")
    })
  )

  it.effect(
    "accepts every supported manager name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, InvalidPackageManagerPinError> {
      for (const name of ["npm", "pnpm", "yarn", "bun"] as const) {
        const pin = yield* PackageManagerPin.parse(`${name}@1.2.3`)
        assert.strictEqual(pin.name, name)
      }
    })
  )

  it.effect(
    "accepts prerelease versions — corepack pins can carry them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, InvalidPackageManagerPinError> {
      const bare = yield* PackageManagerPin.parse("yarn@4.0.0-rc.1")
      assert.strictEqual(bare.version.toString(), "4.0.0-rc.1")
      assert.deepStrictEqual(bare.version.prerelease, ["rc", 1])

      const withIntegrity = yield* PackageManagerPin.parse("pnpm@10.0.0-beta.2+sha512.abc123")
      const corepackDefaultYarnBerryPin = yield* PackageManagerPin.parse(
        "yarn@4.12.0+sha224.877304e3c9e5b53431969ee2ca17ee44f366533b0da5a4ba9c2bd447"
      )
      assert.strictEqual(
        corepackDefaultYarnBerryPin.integrity,
        "sha224.877304e3c9e5b53431969ee2ca17ee44f366533b0da5a4ba9c2bd447"
      )
      assert.strictEqual(withIntegrity.version.toString(), "10.0.0-beta.2")
      assert.strictEqual(withIntegrity.integrity, "sha512.abc123")
    })
  )
})

describe("the +-split rule", () => {
  it.effect(
    "the first + begins the integrity, never semver build metadata",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, InvalidPackageManagerPinError> {
      const pin = yield* PackageManagerPin.parse("pnpm@11.17.0+sha512.abc")
      assert.strictEqual(pin.version.toString(), "11.17.0")
      assert.deepStrictEqual(pin.version.build, [])
      assert.strictEqual(pin.integrity, "sha512.abc")
    })
  )

  it.effect(
    "a malformed tail after + fails typed — no fallback to build-metadata parsing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageManagerPin> {
      const error = yield* flipParse("pnpm@11.17.0+garbage")
      assert.instanceOf(error, InvalidPackageManagerPinError)
      assert.strictEqual(error.reason, "Integrity")
    })
  )

  it("a version constructed with build metadata is a wiring defect at make", () => {
    assert.throws(() => PackageManagerPin.make({ name: "pnpm", version: SemVer.of(1, 2, 3, [], ["sha"]) }))
    const pin = PackageManagerPin.make({ name: "pnpm", version: SemVer.of(1, 2, 3) })
    assert.strictEqual(pin.toString(), "pnpm@1.2.3")
  })
})

describe("PackageManagerPin rejection matrix", () => {
  const rejects = (params: {
    readonly input: string
    readonly reason: "Format" | "Name" | "Version" | "Integrity"
    readonly because?: string
  }) =>
    it.effect(
      `rejects ${quoteInput(params.input)} with reason "${params.reason}"${P.isString(params.because) && Str.isNonEmpty(params.because) ? `: ${params.because}` : ""}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageManagerPin> {
        const error = yield* flipParse(params.input)
        assert.instanceOf(error, InvalidPackageManagerPinError)
        assert.strictEqual(error.reason, params.reason)
        const resultTwin = PackageManagerPin.parseResult(params.input)
        assertFailure(resultTwin, resultTwin.pipe(Result.flip, Result.getOrThrow))
      })
    )

  const rangesAreNotPinnable = "ranges are not pinnable"
  rejects({ input: "pnpm@^9.0.0", reason: "Version", because: rangesAreNotPinnable })
  rejects({ input: "pnpm@~9.0.0", reason: "Version", because: rangesAreNotPinnable })
  rejects({ input: "pnpm@>=9", reason: "Version", because: rangesAreNotPinnable })
  const partialVersionsAreNotExact = "partial versions are not exact versions"
  rejects({ input: "pnpm@9", reason: "Version", because: partialVersionsAreNotExact })
  rejects({ input: "pnpm@9.1", reason: "Version", because: partialVersionsAreNotExact })
  const distTagsAreNotVersions = "dist-tags are not versions"
  rejects({ input: "yarn@berry", reason: "Version", because: distTagsAreNotVersions })
  rejects({ input: "pnpm@latest", reason: "Version", because: distTagsAreNotVersions })
  rejects({ input: "pnpm@v1.2.3", reason: "Version" })
  rejects({ input: "pnpm@", reason: "Version" })
  const paddedNotPinnable = "SemVer.isPinnable rejects padding"
  rejects({ input: "pnpm@ 11.17.0", reason: "Version", because: paddedNotPinnable })
  rejects({ input: "pnpm@11.17.0 ", reason: "Version", because: paddedNotPinnable })
  rejects({ input: "pnpm@ 11.17.0 +sha512.deadbeef", reason: "Version", because: paddedNotPinnable })
  rejects({ input: "cargo@1.0.0", reason: "Name" })
  rejects({ input: "PNPM@1.0.0", reason: "Name" })
  rejects({ input: "@1.0.0", reason: "Name" })
  rejects({ input: "pnpm", reason: "Format" })
  rejects({ input: "", reason: "Format" })
  rejects({ input: "pnpm@11.17.0+", reason: "Integrity" })
  rejects({ input: "pnpm@11.17.0+sha512-YWJjZGVm", reason: "Integrity" })
  rejects({ input: "pnpm@11.17.0+sha512.DEADBEEF", reason: "Integrity" })
  rejects({ input: "pnpm@11.17.0+md5.deadbeef", reason: "Integrity" })
})

describe("PackageManagerPin.FromString", () => {
  it.effect(
    "round-trips both forms byte-for-byte",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      for (const input of ["pnpm@11.17.0", "npm@10.9.2+sha512.abcdef0123", "yarn@4.0.0-rc.1+sha512.0badf00d"]) {
        const pin = yield* PackageManagerPin.FromString.decodeUnknownEffect(input)
        assert.instanceOf(pin, PackageManagerPin)
        const encoded = yield* PackageManagerPin.FromString.encodeUnknownEffect(pin)
        assert.strictEqual(encoded, input)
      }
    })
  )

  it.effect(
    "fails decode with the pin error's message on malformed input",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageManagerPin> {
      const error = yield* Effect.flip(PackageManagerPin.FromString.decodeUnknownEffect("pnpm@^9.0.0"))
      assert.instanceOf(error, S.SchemaError)
      assert.include(String(error), "exact SemVer version")
    })
  )

  it.effect(
    "encodes a constructed pin without integrity to the bare form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | InvalidPackageManagerPinError> {
      const pin = yield* Effect.fromResult(PackageManagerPin.parseResult("bun@1.3.0"))
      const encoded = yield* PackageManagerPin.FromString.encodeUnknownEffect(pin)
      assert.strictEqual(encoded, "bun@1.3.0")
    })
  )
})

describe("PackageManagerPin.parseResult", () => {
  it("is the sync primitive: success carries the pin, failure the typed error", () => {
    const ok = Result.getOrThrow(PackageManagerPin.parseResult("pnpm@11.17.0+sha512.abc"))
    assert.strictEqual(ok.name, "pnpm")
    assert.strictEqual(ok.integrity, "sha512.abc")

    const bad = PackageManagerPin.parseResult("pnpm@11").pipe(Result.flip, Result.getOrThrow)
    assert.instanceOf(bad, InvalidPackageManagerPinError)
    assert.strictEqual(bad.reason, "Version")
    assert.strictEqual(bad.input, "pnpm@11")
    assert.include(bad.message, "pnpm@11")
  })
})

describe("PackageManagerPin.bare", () => {
  it("renders name@version without the integrity, and equals toString for a bare pin", () => {
    const hashed = Result.getOrThrow(PackageManagerPin.parseResult(`pnpm@12.6.0+sha512.${Str.repeat(64)("ab")}`))
    const plain = Result.getOrThrow(PackageManagerPin.parseResult("pnpm@12.6.0"))
    assert.strictEqual(hashed.bare, "pnpm@12.6.0")
    assert.notStrictEqual(hashed.toString(), hashed.bare)
    assert.strictEqual(plain.bare, plain.toString())
  })
})

describe("PackageManagerPin.FromString properties", () => {
  it.effect.prop(
    "prints a pin that parses back to the same pin text",
    [PackageManagerPin],
    Effect.fnUntraced(function* ([pin]): Effect.fn.Return<void, S.SchemaError> {
      const printed = yield* PackageManagerPin.FromString.encodeUnknownEffect(pin)
      const reparsed = yield* PackageManagerPin.FromString.decodeUnknownEffect(printed)
      const encoded = yield* PackageManagerPin.FromString.encodeUnknownEffect(reparsed)
      assert.strictEqual(encoded, printed)
    })
  )
})
