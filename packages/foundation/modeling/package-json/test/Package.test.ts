import { assert, describe, it } from "@effect/vitest"
import { assertDefined, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Dependency } from "@beep/package-json/Dependency"
import { InvalidSpdxLicenseError } from "@beep/package-json/License"
import { Package, PackageDecodeError } from "@beep/package-json/Package"
import { InvalidPackageNameError, UnscopedPackageName } from "@beep/package-json/PackageName"
import { withStatics } from "@beep/schema/SchemaUtils"
import { InvalidVersionError } from "@beep/semver/SemVer"

import { fcRuns } from "./support/fcRuns.ts"
import { JsonRecord } from "./support/fixtureText.ts"

const minimal = { name: "my-pkg", version: "1.0.0" }
const full = {
  name: "@scope/my-pkg",
  version: "2.1.0",
  description: "A package",
  private: true,
  type: "module" as const,
  main: "./index.js",
  license: "MIT",
  dependencies: { lodash: "^4.0.0" },
  devDependencies: { vitest: "^1.0.0" },
  peerDependencies: { effect: "^3.0.0" },
  scripts: { test: "vitest run" }
}

const indexOfKey = (params: { readonly keys: ReadonlyArray<string>; readonly key: string }): number =>
  O.getOrThrow(A.findFirstIndex(params.keys, (entry) => entry === params.key))

const withWireStatics = <A, E>(codec: S.Codec<A, E>) =>
  codec.pipe(
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      encodeEffect: S.encodeEffect(schema),
      encodeUnknownEffect: S.encodeUnknownEffect(schema)
    }))
  )

describe("Package.decode + getters", () => {
  it.effect(
    "exposes name, version (SemVer) and scalar getters",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError> {
      const pkg = yield* Package.decode(minimal)
      assert.strictEqual(pkg.name, "my-pkg")
      assert.strictEqual(pkg.version.major, 1)
      assert.isFalse(pkg.isScoped)
      assert.isFalse(pkg.isESM)
      assert.isFalse(pkg.isPrivate)
      assert.isUndefined(pkg.description)
    })
  )

  it.effect(
    "detects scoped, ESM and private packages",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError> {
      const pkg = yield* Package.decode(full)
      assert.isTrue(pkg.isScoped)
      assert.isTrue(pkg.isESM)
      assert.isTrue(pkg.isPrivate)
      assert.strictEqual(pkg.description, "A package")
      assert.strictEqual(pkg.license, "MIT")
    })
  )

  it.effect(
    "hasDependency finds entries across all maps",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError> {
      const pkg = yield* Package.decode(full)
      assert.isTrue(pkg.hasDependency("lodash"))
      assert.isTrue(pkg.hasDependency("vitest"))
      assert.isTrue(pkg.hasDependency("effect"))
      assert.isFalse(pkg.hasDependency("nonexistent"))
    })
  )

  it.effect(
    "dependency getters return Dependency instances carrying kind",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError> {
      const pkg = yield* Package.decode({
        name: "p",
        version: "1.0.0",
        dependencies: { lodash: "^4.0.0", local: "workspace:*" },
        devDependencies: { vitest: "^1.0.0" },
        peerDependencies: { effect: "^3.0.0" },
        peerDependenciesMeta: { effect: { optional: true } },
        optionalDependencies: { fsevents: "^2.0.0" }
      })
      const lodash = O.getOrThrow(HashMap.get(pkg.getDependencies(), "lodash"))
      assert.instanceOf(lodash, Dependency)
      assert.strictEqual(lodash.kind, "Prod")
      const local = O.getOrThrow(HashMap.get(pkg.getDependencies(), "local"))
      assert.isTrue(local.isWorkspace)
      assert.isTrue(local.isUnresolved)
      const peer = O.getOrThrow(HashMap.get(pkg.getPeerDependencies(), "effect"))
      assert.strictEqual(peer.kind, "Peer")
      assert.isTrue(peer.isOptional)
      const opt = O.getOrThrow(HashMap.get(pkg.getOptionalDependencies(), "fsevents"))
      assert.strictEqual(opt.kind, "Optional")
    })
  )
})

describe("Package mutation statics", () => {
  it.effect(
    "setVersion returns a new Package (immutable) in both call styles",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | InvalidVersionError> {
      const pkg = yield* Package.decode(minimal)
      const updated = yield* Package.setVersion(pkg, "2.0.0")
      assert.strictEqual(updated.version.major, 2)
      assert.strictEqual(pkg.version.major, 1)
      const curried = yield* Package.setVersion("3.0.0")(pkg)
      assert.strictEqual(curried.version.major, 3)
    })
  )

  it.effect(
    "setVersion fails for invalid semver",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | Package> {
      const pkg = yield* Package.decode(minimal)
      const error = yield* Effect.flip(Package.setVersion(pkg, "not-valid"))
      assert.instanceOf(error, InvalidVersionError)
    })
  )

  it.effect(
    "setName updates and fails for invalid names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | InvalidPackageNameError | Package> {
      const pkg = yield* Package.decode(minimal)
      const updated = yield* Package.setName(pkg, "new-name")
      assert.strictEqual(updated.name, "new-name")
      assert.strictEqual(pkg.name, "my-pkg")
      const error = yield* Effect.flip(Package.setName(pkg, "INVALID NAME"))
      assert.instanceOf(error, InvalidPackageNameError)
    })
  )

  it.effect(
    "setLicense updates and fails for invalid SPDX",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | InvalidSpdxLicenseError | Package> {
      const pkg = yield* Package.decode(minimal)
      const updated = yield* Package.setLicense(pkg, "MIT")
      assert.strictEqual(updated.license, "MIT")
      const error = yield* Effect.flip(Package.setLicense(pkg, "NOT-A-LICENSE"))
      assert.instanceOf(error, InvalidSpdxLicenseError)
    })
  )

  it.effect(
    "dependency and script mutations work in pipe and data-first styles",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError> {
      const base = yield* Package.decode(minimal)
      const withDep = base.pipe(Package.addDependency("x", "^1.0.0"))
      assert.isTrue(withDep.hasDependency("x"))
      assert.instanceOf(withDep, Package)
      assert.isFalse(base.hasDependency("x"))

      const withDev = Package.addDevDependency("vitest", "^1.0.0")(base)
      assert.isTrue(HashMap.has(withDev.devDependencies, "vitest"))
      const removedDev = Package.removeDevDependency(withDev, "vitest")
      assert.isFalse(HashMap.has(removedDev.devDependencies, "vitest"))

      const withPeer = Package.addPeerDependency(base, "effect", "^3.0.0")
      assert.isTrue(HashMap.has(withPeer.peerDependencies, "effect"))
      const withOpt = Package.addOptionalDependency(base, "fsevents", "^2.0.0")
      assert.isTrue(HashMap.has(withOpt.optionalDependencies, "fsevents"))

      const withScript = Package.setScript(base, "build", "tsc")
      assertSome(HashMap.get(withScript.scripts, "build"), "tsc")
      const removedScript = Package.removeScript(withScript, "build")
      assert.isFalse(HashMap.has(removedScript.scripts, "build"))
    })
  )
})

describe("Package wire transform + rest", () => {
  it.effect(
    "decodes a minimal object to a Package instance",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError> {
      const pkg = yield* Package.decode(minimal)
      assert.instanceOf(pkg, Package)
      assert.strictEqual(pkg.version.toString(), "1.0.0")
    })
  )

  it.effect(
    "preserves unknown fields through round-trip and never serializes a rest key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | S.SchemaError> {
      const decoded = yield* Package.decode({ name: "p", version: "1.0.0", customField: "kept", arr: [1, 2, 3] })
      assert.deepStrictEqual(decoded.rest, { customField: "kept", arr: [1, 2, 3] })
      const encoded = yield* Package.schema.encodeUnknownEffect(decoded)
      assert.strictEqual(encoded.customField, "kept")
      assert.deepStrictEqual(encoded.arr, [1, 2, 3])
      assert.isFalse("rest" in encoded)
    })
  )

  it.effect(
    "carries an own __proto__ manifest key through round-trip without prototype pollution",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | S.SchemaError> {
      const raw = yield* JsonRecord.FromJson.decodeEffect(
        '{"name":"proto-carrier","version":"1.0.0","__proto__":{"polluted":true},"custom":"kept"}'
      )

      const decoded = yield* Package.decode(raw)
      const restProto = Object.getOwnPropertyDescriptor(decoded.rest, "__proto__")
      assertDefined(restProto)
      assert.deepStrictEqual(
        restProto.value,
        { polluted: true },
        "JSON.parse makes __proto__ an own data property; the wire transform stores it as data, never assigns it"
      )
      assert.isFalse("polluted" in {}, "no pollution anywhere: fresh objects must not inherit the key")
      const fresh: { readonly polluted?: boolean } = {}
      assert.isUndefined(fresh.polluted)

      const encoded = yield* Package.schema.encodeUnknownEffect(decoded)
      const encodedProto = Object.getOwnPropertyDescriptor(encoded, "__proto__")
      assertDefined(encodedProto)
      assert.deepStrictEqual(encodedProto.value, { polluted: true })
      assert.strictEqual(encoded.custom, "kept")
      assert.isFalse("rest" in encoded)
      const serialized = yield* JsonRecord.FromJson.encodeEffect(encoded)
      assert.include(
        serialized,
        '"__proto__":{"polluted":true}',
        "the serialized manifest still carries the key as data"
      )
      const rendered = yield* JsonRecord.FromJson.decodeEffect(decoded.toJsonString())
      const renderedProto = Object.getOwnPropertyDescriptor(rendered, "__proto__")
      assertDefined(renderedProto)
      assert.deepStrictEqual(renderedProto.value, { polluted: true })
      assert.strictEqual(rendered.custom, "kept")
      assert.isFalse("polluted" in {})
    })
  )

  it.effect(
    "a typed field wins over a rest entry smuggling the same key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | S.SchemaError> {
      const decoded = yield* Package.decode({ name: "p", version: "1.0.0", description: "real" })
      const smuggled = decoded.copyWith({ rest: { description: "shadow", other: 1 } })
      const encoded = yield* Package.schema.encodeUnknownEffect(smuggled)
      assert.strictEqual(
        encoded.description,
        "real",
        "only a hand-built patch can put a known key in rest; the typed member wins"
      )
      assert.strictEqual(encoded.other, 1)
      assert.isFalse("rest" in encoded)
    })
  )

  it.effect(
    "gives structural equality to independently decoded instances",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError> {
      const a = yield* Package.decode(minimal)
      const b = yield* Package.decode(minimal)
      assert.isTrue(Equal.equals(a, b))
    })
  )

  it.effect(
    "preserves a declared __proto__ subclass field through direct and wire decoding",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      class ProtoPackage extends Package.extend<ProtoPackage>("ProtoPackage")({
        ["__proto__"]: S.String
      }) {
        static readonly decodeEffect = S.decodeEffect(ProtoPackage)
      }
      const raw = {
        name: "proto-subclass",
        version: "1.0.0",
        description: "typed metadata",
        ["__proto__"]: "kept",
        custom: { enabled: true },
        arr: [1, 2, 3]
      }
      const direct = yield* ProtoPackage.decodeEffect(raw)
      assert.instanceOf(direct, ProtoPackage)
      assert.strictEqual(Reflect.get(direct, "__proto__"), "kept")

      const wire = withWireStatics(Package.wireFor(ProtoPackage))
      const decoded = yield* wire.decodeEffect(raw)
      assert.instanceOf(decoded, ProtoPackage)
      assert.strictEqual(Reflect.get(decoded, "__proto__"), "kept")
      assert.deepStrictEqual(decoded.rest, { custom: { enabled: true }, arr: [1, 2, 3] })
      const encoded = yield* wire.encodeEffect(decoded)
      assert.deepStrictEqual(encoded, {
        ...raw,
        dependencies: {},
        devDependencies: {},
        peerDependencies: {},
        optionalDependencies: {},
        scripts: {}
      })
      assert.isFalse("rest" in encoded)
      const roundTrip = yield* wire.decodeEffect(encoded)
      assert.strictEqual(Reflect.get(roundTrip, "__proto__"), "kept")
      assert.strictEqual(roundTrip.name, raw.name)
      assert.strictEqual(roundTrip.version.toString(), raw.version)
      assert.deepStrictEqual(roundTrip.description, decoded.description)
      assert.deepStrictEqual(roundTrip.rest, decoded.rest)
    })
  )

  it.effect(
    "supports .extend() pulling a typed field out of rest",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      class ToolPackage extends Package.extend<ToolPackage>("ToolPackage")({
        myTool: S.optionalKey(S.String)
      }) {}
      const wire = withWireStatics(Package.wireFor(ToolPackage))
      const decoded = yield* wire.decodeEffect({
        name: "p",
        version: "1.0.0",
        myTool: "configured",
        other: 1
      })
      assert.strictEqual(decoded.myTool, "configured")
      assert.deepStrictEqual(decoded.rest, { other: 1 })
      const encoded = yield* wire.encodeUnknownEffect(decoded)
      assert.strictEqual(encoded.myTool, "configured")
      assert.strictEqual(encoded.other, 1)
    })
  )
})

describe("Package.decode failures", () => {
  it.effect(
    "normalizes a decode failure to a typed PackageDecodeError with structured cause",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Package> {
      const error = yield* Effect.flip(Package.decode({ name: "BAD NAME!!", version: "not-semver" }))
      assert.instanceOf(error, PackageDecodeError)
      assert.isDefined(error.cause)
    })
  )
})

describe("Package.toJsonString", () => {
  it.effect(
    "serializes with canonical key order, empty-map stripping and a trailing newline",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PackageDecodeError | S.SchemaError> {
      const pkg = yield* Package.decode(full)
      const json = pkg.toJsonString()
      assert.isTrue(Str.endsWith("\n")(json))
      const parsed = yield* JsonRecord.FromJson.decodeEffect(json)
      const keys = R.keys(parsed)
      assert.isBelow(indexOfKey({ keys, key: "name" }), indexOfKey({ keys, key: "version" }))
      assert.isBelow(indexOfKey({ keys, key: "version" }), indexOfKey({ keys, key: "description" }))
      assert.isBelow(indexOfKey({ keys, key: "scripts" }), indexOfKey({ keys, key: "dependencies" }))
      assert.isFalse("optionalDependencies" in parsed, "unset dependency maps do not appear")
    })
  )
})

describe("Package dependency setters property", () => {
  it.effect.prop(
    "addDependency then removeDependency restores the generated manifest's dependencies",
    [UnscopedPackageName, S.NonEmptyString],
    Effect.fnUntraced(function* ([name, specifier]): Effect.fn.Return<void, PackageDecodeError> {
      const pkg = yield* Package.decode({ name: "my-pkg", version: "1.0.0" })
      const added = Package.addDependency(pkg, name, specifier)
      assert.isTrue(added.hasDependency(name))
      assert.isTrue(HashMap.isEmpty(Package.removeDependency(added, name).dependencies))
    }),
    { arbitrary: fcRuns(50) }
  )
})
