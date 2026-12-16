/**
 * Property tests for the internal Yarn Berry lockfile parser.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import * as O from "@beep/utils/Option"
import { Yaml } from "@beep/yaml/Yaml"

import { LockfileFields } from "../../src/internal/shared.ts"
import { parseYarn } from "../../src/internal/yarn.ts"
import { defaultRuns } from "../support/fcRuns.ts"

const numberBelowYamlBigintRange = S.Finite.check(
  S.isBetween({
    minimum: Number.MIN_SAFE_INTEGER,
    maximum: Number.MAX_SAFE_INTEGER
  })
)

const sample = Arbitrary.schema(
  S.Struct({
    // literal-case: npm package names and hostile Object.prototype keys.
    name: S.Literals(["library", "@scope/library", "__proto__"]),
    version: S.String,
    metadata: S.Union([S.String, numberBelowYamlBigintRange]),
    // literal-case: Yarn Berry, SRI, and Corepack integrity strings.
    checksum: S.Literals(["10c0/deadbeef", "sha512-YWJj", "sha256.deadbeef"]),
    peerRange: S.String,
    optionalPeer: S.Boolean
  })
)

const workspaceSectionSample = Arbitrary.schema(
  S.Struct({
    // literal-case: workspace relative POSIX paths.
    path: S.Literals(["packages/lib", "lib", "."]),
    // literal-case: Yarn workspace protocol range specifiers.
    constraint: S.Literals(["workspace:*", "workspace:^", "workspace:~"]),
    // literal-case: package.json dependency section names are lowercase camelCase.
    section: S.Literals(["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"])
  })
)

const yarnDocumentFromFields = (fields: LockfileFields) =>
  Yaml.stringify(
    Struct.assign(
      { __metadata: { version: fields.lockfileVersion } },
      R.fromEntries(
        A.map(
          fields.packages,
          (pkg) =>
            [
              pkg.instanceId,
              {
                version: pkg.version,
                resolution: pkg.instanceId,
                ...O.getSomesStruct({ checksum: O.fromUndefinedOr(pkg.integrity) }),
                peerDependencies: pkg.peerDependencies,
                peerDependenciesMeta: pkg.peerDependenciesMeta,
                dependencies: R.map(pkg.resolved, (locator, name) => Str.slice(name.length + 1)(locator))
              }
            ] as const
        )
      )
    )
  )

describe("Yarn parser property floor", () => {
  it.effect(
    "rejects unsafe integer metadata as a typed validation failure but preserves its string spelling",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const failure = yield* Effect.flip(parseYarn("__metadata:\n  version: 9007199254740992\n"))
      assert.strictEqual(
        failure.stage,
        "Validation",
        "YAML reads an unsafe integer as bigint, which Yarn's string-or-number metadata schema rejects"
      )
      const content = yield* Yaml.stringify({
        __metadata: { version: "9007199254740992" }
      })
      const parsed = yield* parseYarn(content)
      assert.strictEqual(parsed.lockfileVersion, "9007199254740992")
      const rebuilt = yield* yarnDocumentFromFields(parsed)
      const parsedYarn = yield* parseYarn(rebuilt)
      assertTrue(LockfileFields.equivalence(parsedYarn, parsed))
    })
  )

  it.effect.prop(
    "malformed scalar entries fail through validation rather than becoming rows or defects",
    [Arbitrary.schema(S.Union([S.String, S.Int, S.Boolean]))],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, unknown> {
      const content = yield* Yaml.stringify({ "classic@npm:1": value })
      const failure = yield* Effect.flip(parseYarn(content))
      assert.strictEqual(failure.stage, "Validation")
    }),
    defaultRuns
  )

  it.effect.prop(
    "normalized parse/stringify fidelity preserves locators, checksums, edges and peer declarations",
    [sample],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, unknown> {
      const locator = `${value.name}@npm:1.0.0`
      const content = yield* Yaml.stringify({
        __metadata: { version: value.metadata },
        "consumer@npm:1": { version: "1", dependencies: R.singleton<string, string>(value.name, "npm:1.0.0") },
        [locator]: {
          version: value.version,
          resolution: locator,
          checksum: value.checksum,
          peerDependencies: { react: value.peerRange },
          peerDependenciesMeta: { react: { optional: value.optionalPeer } }
        }
      })
      const parsed = yield* parseYarn(content)
      assert.strictEqual(parsed.lockfileVersion, String(value.metadata))
      const text = yield* yarnDocumentFromFields(parsed)
      const reparsed = yield* parseYarn(text)
      assertTrue(
        LockfileFields.equivalence(reparsed, parsed),
        "the rebuilt document keys each locator as its own descriptor and keeps peers as declarations"
      )
      const rerendered = yield* yarnDocumentFromFields(reparsed)
      assert.strictEqual(rerendered, text)
      assert.deepStrictEqual(
        A.map(parsed.packages, (pkg) => pkg.resolved),
        [R.singleton<string, typeof locator>(value.name, locator), {}]
      )
      assert.deepStrictEqual(
        A.map(
          A.filter(parsed.packages, (pkg) => pkg.name === value.name),
          (pkg) => [pkg.version, pkg.instanceId, pkg.integrity, pkg.peerDependencies, pkg.peerDependenciesMeta]
        ),
        [
          [
            value.version,
            locator,
            value.checksum,
            { react: value.peerRange },
            { react: { optional: value.optionalPeer } }
          ]
        ]
      )
    }),
    defaultRuns
  )

  it.effect.prop(
    "YAML rendering is idempotent and reparsing preserves workspace paths and every dependency section",
    [workspaceSectionSample],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, unknown> {
      const content = yield* Yaml.stringify({
        __metadata: { version: 8 },
        "root@workspace:.": { linkType: "soft", [value.section]: { lib: value.constraint } },
        [`lib@workspace:*, lib@workspace:${value.path}`]: { linkType: "soft" }
      })
      const parsed = yield* parseYarn(content)
      const reread = yield* Yaml.parse(content)
      const canonical = yield* Yaml.stringify(reread)
      const rereadCanonical = yield* Yaml.parse(canonical)
      const rerendered = yield* Yaml.stringify(rereadCanonical)
      assert.strictEqual(rerendered, canonical)
      const reparsed = yield* parseYarn(canonical)
      assertTrue(LockfileFields.equivalence(reparsed, parsed))
      assert.deepStrictEqual(
        A.map(parsed.workspaceDependencies, (edge) => [edge.from, edge.to, edge.depType, edge.constraint]),
        [["root", "lib", value.section, value.constraint]]
      )
      assert.deepStrictEqual(
        A.map(
          A.filter(parsed.packages, (pkg) => pkg.name === "lib"),
          (pkg) => pkg.relativePath
        ),
        [value.path]
      )
      assert.deepStrictEqual(parsed.importers, [])
    }),
    defaultRuns
  )
})
