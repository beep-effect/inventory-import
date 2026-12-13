/**
 * Adversarial input tests verifying typed parse errors, prototype safety, and nesting limits.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"

import { Lockfile, LockfileParseError } from "@beep/lockfiles/Lockfile"
import type { LockfileFormat } from "@beep/lockfiles/LockfileFormat"
import { isUnsupportedLockfileVersion } from "@beep/lockfiles/UnsupportedLockfileVersion"
import { RangeSpecifier } from "@beep/npm-spec/DependencySpecifier"
import { UnknownValue } from "@beep/schema/Wire"

const parseError = Effect.fnUntraced(function* (input: {
  readonly content: string
  readonly format: LockfileFormat
}): Effect.fn.Return<LockfileParseError, Lockfile> {
  const error = yield* Effect.flip(Lockfile.parse(input.content, { format: input.format }))
  assert.instanceOf(error, LockfileParseError)
  assert.strictEqual(error.format, input.format)
  return error
})

const assertPrototypeUnpolluted = (): void => {
  const empty: Record<string, unknown> = {}
  assert.isTrue(P.isUndefined(empty.polluted))
  assert.isFalse(P.hasProperty(Object.prototype, "polluted"))
}

describe("hostile input exits through the typed LockfileParseError, never a defect, prototype write or overflow", () => {
  describe("malformed text fails at stage 'Syntax'", () => {
    it.effect(
      "pnpm: broken YAML",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* parseError({ content: "importers:\n  - [unclosed\n\tflow", format: "pnpm" })
        assert.strictEqual(error.stage, "Syntax")
      })
    )

    it.effect(
      "yarn: broken YAML",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* parseError({ content: '"a@npm:^1":\n  version: "1\n', format: "yarn" })
        assert.strictEqual(error.stage, "Syntax")
      })
    )

    it.effect(
      "npm: broken JSON",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* parseError({ content: "{ definitely not json", format: "npm" })
        assert.strictEqual(error.stage, "Syntax")
      })
    )

    it.effect(
      "bun: broken JSONC",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* parseError({ content: '{ "lockfileVersion": 1, /* unclosed comment', format: "bun" })
        assert.strictEqual(error.stage, "Syntax")
      })
    )
  })

  describe("well-formed text with the wrong shape fails at stage 'Validation'", () => {
    it.effect(
      "pnpm: missing importers",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* parseError({ content: "lockfileVersion: '9.0'\n", format: "pnpm" })
        assert.strictEqual(error.stage, "Validation")
      })
    )

    it.effect(
      "pnpm: importers of the wrong type",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* parseError({ content: "lockfileVersion: '9.0'\nimporters: 42\n", format: "pnpm" })
        assert.strictEqual(error.stage, "Validation")
      })
    )

    it.effect(
      "npm: missing lockfileVersion",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* parseError({ content: "{}", format: "npm" })
        assert.strictEqual(error.stage, "Validation")
      })
    )

    it.effect(
      "npm: a top-level array",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* parseError({ content: "[1, 2, 3]", format: "npm" })
        assert.strictEqual(error.stage, "Validation")
      })
    )

    it.effect(
      "yarn: a top-level scalar",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* parseError({ content: "42\n", format: "yarn" })
        assert.strictEqual(error.stage, "Validation")
      })
    )

    it.effect(
      "yarn: an entry of the wrong type",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* parseError({ content: '"a@npm:^1.0.0": 42\n', format: "yarn" })
        assert.strictEqual(error.stage, "Validation")
      })
    )

    it.effect(
      "bun: missing lockfileVersion",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* parseError({ content: "{}", format: "bun" })
        assert.strictEqual(error.stage, "Validation")
      })
    )
  })

  describe("yarn classic (v1) content is rejected, never mis-normalized", () => {
    const classic = A.join(
      [
        "# THIS IS AN AUTOGENERATED FILE. DO NOT EDIT THIS FILE DIRECTLY.",
        "# yarn lockfile v1",
        "",
        "",
        "lodash@^4.17.21:",
        '  version "4.17.21"',
        '  resolved "https://registry.yarnpkg.com/lodash/-/lodash-4.17.21.tgz#679591c564c3bffaae8454cf0b3df370c3d6911c"',
        "  integrity sha512-v2kDEe57lecTulaDIuNTPy3Ry4gLGJ6Z1O3vE1krgXZNrsQ+LFTGHVxVjcXPs17LhbZVGedAJv8XZ1tvj5FvSg==",
        ""
      ],
      "\n"
    )

    it.effect(
      "fails typed with format 'yarn'",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* parseError({ content: classic, format: "yarn" })
        assert.strictEqual(
          error.stage,
          "Validation",
          "classic content happens to YAML-parse as plain scalars, so only Berry entry validation rejects it"
        )
      })
    )
  })

  describe("prototype-pollution discipline", () => {
    it.effect(
      "a __proto__ pnpm importer neither pollutes nor crashes",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = A.join(
          [
            "lockfileVersion: '9.0'",
            "importers:",
            "  __proto__:",
            "    dependencies:",
            "      polluted:",
            "        specifier: '1.0.0'",
            "        version: 1.0.0",
            "  constructor:",
            "    devDependencies:",
            "      polluted:",
            "        specifier: '1.0.0'",
            "        version: 1.0.0"
          ],
          "\n"
        )
        const lockfile = yield* Lockfile.parse(content, { format: "pnpm" })
        assertPrototypeUnpolluted()
        assert.deepStrictEqual(
          A.sort(
            A.map(lockfile.workspacePackages, (p) => p.name),
            Str.Order
          ),
          ["__proto__", "constructor"],
          "hostile importer names are data in Map-backed intermediates and schema-decoded records"
        )
      })
    )

    it.effect(
      "__proto__ npm package keys and dependency maps neither pollute nor crash",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = yield* UnknownValue.FromJson.encodeEffect({
          lockfileVersion: 3,
          packages: {
            "": { name: "root" },
            "node_modules/__proto__": {
              version: "1.0.0",
              dependencies: R.fromEntries([
                ["__proto__", "1.0.0"],
                ["constructor", "2.0.0"]
              ])
            },
            "node_modules/constructor": { version: "1.0.0" }
          }
        })
        assert.include(
          content,
          '"__proto__":"1.0.0"',
          "an object literal swallows a __proto__ key, so R.fromEntries builds the own property"
        )
        const lockfile = yield* Lockfile.parse(content, { format: "npm" })
        assertPrototypeUnpolluted()
        assert.strictEqual(lockfile.packagesNamed("__proto__").length, 1)
        assert.strictEqual(lockfile.packagesNamed("constructor").length, 1)
        const evil = yield* Effect.fromOption(A.head(lockfile.packagesNamed("__proto__")))
        const ownProtoDependency = A.findFirst(R.toEntries(evil.dependencies), ([k]) => k === "__proto__")
        assertSome(ownProtoDependency, ["__proto__", "1.0.0"])
        assert.strictEqual(evil.instanceId, "node_modules/__proto__")
        const ownProtoResolvedEdge = A.findFirst(R.toEntries(evil.resolved), ([k]) => k === "__proto__")
        assertSome(ownProtoResolvedEdge, ["__proto__", "node_modules/__proto__"])
        assertPrototypeUnpolluted()
      })
    )

    it.effect(
      "a __proto__ importer path and dependency name populate importers without polluting",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = A.join(
          [
            "lockfileVersion: '9.0'",
            "importers:",
            "  __proto__:",
            "    dependencies:",
            "      __proto__:",
            "        specifier: '1.0.0'",
            "        version: 1.0.0",
            "  .: {}"
          ],
          "\n"
        )
        const lockfile = yield* Lockfile.parse(content, { format: "pnpm" })
        assertPrototypeUnpolluted()

        const evil = yield* Effect.fromOption(lockfile.importer("__proto__"))
        assert.strictEqual(evil.path, "__proto__", "the Map-backed importer index holds a hostile path as data")
        const dep = yield* Effect.fromOption(evil.dependency("__proto__"))
        assert.strictEqual(dep.specifier.raw, "1.0.0")
        assert.isTrue(RangeSpecifier.is(dep.specifier))

        assertSome(
          O.map(lockfile.importer("."), () => true),
          true
        )
      })
    )

    it.effect(
      "__proto__-keyed peer maps neither pollute nor drop, in every format",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const hostilePeers = R.fromEntries([
          ["__proto__", "^1.0.0"],
          ["constructor", "^2.0.0"]
        ])
        const hostileMeta = R.fromEntries([["__proto__", { optional: true }]])

        const npmContent = yield* UnknownValue.FromJson.encodeEffect({
          lockfileVersion: 3,
          packages: {
            "": { name: "root" },
            "node_modules/evil": {
              version: "1.0.0",
              peerDependencies: hostilePeers,
              peerDependenciesMeta: hostileMeta
            }
          }
        })
        assert.include(
          npmContent,
          '"__proto__":"^1.0.0"',
          "a hostile peer name is built with R.fromEntries, since an object literal swallows __proto__"
        )

        const bunContent = yield* UnknownValue.FromJson.encodeEffect({
          lockfileVersion: 1,
          workspaces: { "": { name: "root" } },
          packages: {
            evil: ["evil@1.0.0", "", { peerDependencies: hostilePeers, optionalPeers: ["__proto__"] }]
          }
        })

        for (const [format, content] of [
          ["npm", npmContent],
          ["bun", bunContent]
        ] as const) {
          const lockfile = yield* Lockfile.parse(content, { format })
          assertPrototypeUnpolluted()
          const evil = yield* Effect.fromOption(A.head(lockfile.packagesNamed("evil")))
          assert.deepStrictEqual(
            A.findFirst(R.toEntries(evil.peerDependencies), ([k]) => k === "__proto__"),
            O.some<[string, string]>(["__proto__", "^1.0.0"]),
            `${format}: hostile peer range is an own enumerable property, not dropped`
          )
          assert.deepStrictEqual(
            A.findFirst(R.toEntries(evil.peerDependenciesMeta), ([k]) => k === "__proto__"),
            O.some<[string, { readonly optional: boolean }]>(["__proto__", { optional: true }]),
            `${format}: hostile peer meta is an own enumerable property, not dropped`
          )
        }
      })
    )

    it.effect(
      "a __proto__ bun workspace neither pollutes nor crashes",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = yield* UnknownValue.FromJson.encodeEffect({
          lockfileVersion: 1,
          workspaces: {
            "": { name: "root" },
            "packages/evil": { name: "__proto__", version: "1.0.0" }
          }
        })
        const lockfile = yield* Lockfile.parse(content, { format: "bun" })
        assertPrototypeUnpolluted()
        assert.strictEqual(lockfile.workspacePackages[0]?.name, "__proto__")
      })
    )
  })

  describe("hostile name@version keys are skipped, never thrown on", () => {
    it.effect(
      "pnpm: '@', '@scope/', bare and empty keys",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = A.join(
          [
            "lockfileVersion: '9.0'",
            "importers:",
            "  .: {}",
            "packages:",
            "  '@': {}",
            "  '@scope/': {}",
            "  bare-no-at: {}",
            "  'ok@1.0.0': {}"
          ],
          "\n"
        )
        const lockfile = yield* Lockfile.parse(content, { format: "pnpm" })
        assert.deepStrictEqual(
          A.map(lockfile.packages, (p) => [p.name, p.version]),
          [["ok", "1.0.0"]]
        )
      })
    )

    it.effect(
      "bun: malformed and non-string package tuples",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = yield* UnknownValue.FromJson.encodeEffect({
          lockfileVersion: 1,
          packages: {
            "empty-tuple": [],
            "non-string-id": [42],
            "lone-at": ["@"],
            "slash-without-version": ["@scope/"],
            e: ["no-at-sign"],
            f: ["ok@1.0.0", "", {}, "sha512-abc"]
          }
        })
        const lockfile = yield* Lockfile.parse(content, { format: "bun" })
        assert.deepStrictEqual(
          A.map(lockfile.packages, (p) => [p.name, p.version, p.integrity]),
          [["ok", "1.0.0", "sha512-abc"]]
        )
      })
    )

    it.effect(
      "yarn: descriptors without an extractable name",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const emptyNameDescriptor = '"@npm:^1.0.0": {}'
        const content = A.join(
          [
            "__metadata:",
            "  version: 8",
            emptyNameDescriptor,
            '"no-descriptor-at-all": {}',
            '"ok@npm:^1.0.0":',
            '  version: "1.2.3"'
          ],
          "\n"
        )
        const lockfile = yield* Lockfile.parse(content, { format: "yarn" })
        assert.deepStrictEqual(
          A.map(lockfile.packages, (p) => [p.name, p.version]),
          [["ok", "1.2.3"]]
        )
      })
    )
  })

  describe("a present but unparseable integrity fails typed at stage 'Validation'; yarn, SRI and corepack forms pass", () => {
    const CORRUPT = "not-a-valid-integrity"

    it.effect(
      "npm: a corrupt package integrity",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = yield* UnknownValue.FromJson.encodeEffect({
          lockfileVersion: 3,
          packages: {
            "": { name: "root" },
            "node_modules/foo": { version: "1.0.0", integrity: CORRUPT }
          }
        })
        const error = yield* parseError({ content, format: "npm" })
        assert.strictEqual(error.stage, "Validation")
      })
    )

    it.effect(
      "pnpm: a corrupt package resolution integrity",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = A.join(
          [
            "lockfileVersion: '9.0'",
            "importers:",
            "  .: {}",
            "packages:",
            "  'foo@1.0.0':",
            "    resolution:",
            `      integrity: ${CORRUPT}`
          ],
          "\n"
        )
        const error = yield* parseError({ content, format: "pnpm" })
        assert.strictEqual(error.stage, "Validation")
      })
    )

    it.effect(
      "yarn: a corrupt entry checksum",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = A.join(
          ["__metadata:", "  version: 8", '"ok@npm:^1.0.0":', '  version: "1.2.3"', `  checksum: ${CORRUPT}`],
          "\n"
        )
        const error = yield* parseError({ content, format: "yarn" })
        assert.strictEqual(error.stage, "Validation")
      })
    )

    it.effect(
      "bun: a corrupt package-tuple integrity",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = yield* UnknownValue.FromJson.encodeEffect({
          lockfileVersion: 1,
          packages: { foo: ["foo@1.0.0", "", {}, CORRUPT] }
        })
        const error = yield* parseError({ content, format: "bun" })
        assert.strictEqual(error.stage, "Validation")
      })
    )

    it.effect(
      "an absent integrity is omitted and the parse succeeds",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = yield* UnknownValue.FromJson.encodeEffect({
          lockfileVersion: 3,
          packages: {
            "": { name: "root" },
            "node_modules/foo": { version: "1.0.0" }
          }
        })
        const lockfile = yield* Lockfile.parse(content, { format: "npm" })
        const foo = lockfile.packagesNamed("foo")[0]
        assert.isTrue(P.isUndefined(foo?.integrity))
      })
    )
  })

  describe("empty importer paths are skipped before a NonEmptyString LockfileImporter.path would die as a defect", () => {
    it.effect(
      "npm: a link entry with an empty resolved path is skipped, parse succeeds",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = yield* UnknownValue.FromJson.encodeEffect({
          lockfileVersion: 3,
          packages: {
            "": { name: "root" },
            "node_modules/pkg": { link: true, resolved: "" }
          }
        })
        const lockfile = yield* Lockfile.parse(content, { format: "npm" })
        assertNone(lockfile.importer(""))
        assertSome(
          O.map(lockfile.importer("."), () => true),
          true
        )
      })
    )

    it.effect(
      "pnpm: an empty importer key is skipped, parse succeeds",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = A.join(["lockfileVersion: '9.0'", "importers:", "  '': {}", "  .: {}"], "\n")
        const lockfile = yield* Lockfile.parse(content, { format: "pnpm" })
        assertNone(lockfile.importer(""))
        assertSome(
          O.map(lockfile.importer("."), () => true),
          true
        )
      })
    )
  })

  describe("deep-nesting bombs surface the delegated engines' typed failures", () => {
    it.effect(
      "npm: a deeply nested JSON document fails typed, never a defect",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const depth = 200_000
        const content = Str.repeat(depth)("[") + Str.repeat(depth)("]")
        const error = yield* parseError({ content, format: "npm" })
        assert.isTrue(
          error.stage === "Syntax" || error.stage === "Validation",
          "a V8 RangeError on depth or the top-level array shape check, either way typed"
        )
      })
    )

    it.effect(
      "pnpm: a YAML flow-nesting bomb fails typed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* parseError({ content: `importers: ${Str.repeat(10_000)("[")}`, format: "pnpm" })
        assert.strictEqual(error.stage, "Syntax")
      })
    )

    it.effect(
      "yarn: a YAML flow-nesting bomb fails typed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* parseError({ content: `entry: ${Str.repeat(10_000)("{a: ")}`, format: "yarn" })
        assert.strictEqual(error.stage, "Syntax")
      })
    )

    it.effect(
      "bun: a JSONC nesting bomb fails typed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = `{"lockfileVersion": 1, "packages": ${Str.repeat(10_000)("[")}`
        const error = yield* parseError({ content, format: "bun" })
        assert.strictEqual(error.stage, "Syntax")
      })
    )
  })

  describe("non-finite recorded versions fail boundary validation", () => {
    it.effect(
      "npm: overflow is rejected before the version gate",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        for (const recorded of ["1e999", "-1e999"]) {
          const error = yield* parseError({ content: `{"lockfileVersion":${recorded},"packages":{}}`, format: "npm" })
          assert.strictEqual(error.stage, "Validation")
          assert.isFalse(isUnsupportedLockfileVersion(error.cause))
          assertTrue(S.isSchemaError(error.cause))
          assert.include(error.cause.message, "lockfileVersion")
          assert.include(error.cause.message, "finite")
        }
      })
    )

    it.effect(
      "pnpm: infinities and NaN are rejected before the version gate",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        for (const recorded of [".inf", "-.inf", ".nan"]) {
          const error = yield* parseError({
            content: `lockfileVersion: ${recorded}\nimporters: {}\n`,
            format: "pnpm"
          })
          assert.strictEqual(error.stage, "Validation")
          assert.isFalse(isUnsupportedLockfileVersion(error.cause))
          assertTrue(S.isSchemaError(error.cause))
          assert.include(error.cause.message, "lockfileVersion")
          assert.include(error.cause.message, "finite")
        }
      })
    )

    it.effect(
      "bun: overflow fails finite version validation",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        for (const recorded of ["1e999", "-1e999"]) {
          const error = yield* parseError({ content: `{"lockfileVersion":${recorded},"packages":{}}`, format: "bun" })
          assert.strictEqual(error.stage, "Validation")
          assertTrue(S.isSchemaError(error.cause))
          assert.include(error.cause.message, "lockfileVersion")
          assert.include(error.cause.message, "finite")
        }
      })
    )

    it.effect(
      "yarn: infinities and NaN fail finite metadata validation",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        for (const recorded of [".inf", "-.inf", ".nan"]) {
          const error = yield* parseError({ content: `__metadata:\n  version: ${recorded}\n`, format: "yarn" })
          assert.strictEqual(error.stage, "Validation")
          assertTrue(S.isSchemaError(error.cause))
          assert.include(error.cause.message, "version")
          assert.include(error.cause.message, "finite")
        }
      })
    )
  })

  it.effect(
    "unsupported version messages preserve JSON scalar quoting and escaping exactly",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      for (const [raw, rendered] of [
        [2, "2"],
        ["2", '"2"'],
        ['next"\\\n', '"next\\"\\\\\\n"']
      ] as const) {
        const value = yield* UnknownValue.FromJson.encodeEffect({ lockfileVersion: raw })
        const error = yield* parseError({ content: value, format: "npm" })
        assert.strictEqual(error.stage, "Validation")
        const cause = error.cause
        assertTrue(isUnsupportedLockfileVersion(cause))
        assert.strictEqual(cause.lockfileVersion, raw)
        assert.strictEqual(
          cause.message,
          `npm lockfileVersion ${rendered} is not supported: @beep/lockfiles parses npm lockfileVersion 3 and newer`
        )
      }
    })
  )

  describe("error surface", () => {
    it.effect(
      "LockfileParseError message names the format and stage",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* parseError({ content: "{ nope", format: "npm" })
        assert.isTrue(LockfileParseError.is(error))
        assert.include(error.message, "npm")
        assert.include(error.message, "not well-formed")
      })
    )

    it.effect(
      "the underlying cause is preserved structurally, not stringified",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* parseError({ content: "{ nope", format: "npm" })
        assertTrue(S.isSchemaError(error.cause))
        assert.strictEqual(error.stage, "Syntax")
        assert.strictEqual(error.cause.message, "Expected a valid JSON string")
        assert.instanceOf(error.cause.issue, SchemaIssue.Encoding)
        if (error.cause.issue instanceof SchemaIssue.Encoding) {
          assert.instanceOf(error.cause.issue.issue, SchemaIssue.InvalidValue)
        }
      })
    )
  })
})
