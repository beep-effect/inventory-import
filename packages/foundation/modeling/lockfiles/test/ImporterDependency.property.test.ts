/**
 * Property tests for the {@link ImporterDependency} schema codec and specifier fidelity.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { ImporterDependency } from "@beep/lockfiles/ImporterDependency"
import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"

import { defaultRuns } from "./support/fcRuns.ts"

const withSpecifierReclassified = (dependency: ImporterDependency): ImporterDependency =>
  ImporterDependency.make({
    name: dependency.name,
    specifier: Result.getOrThrowWith(
      DependencySpecifier.FromString.decodeResult(dependency.specifier.raw).pipe(
        Result.orElse(() => DependencySpecifier.FromString.decodeResult("^1.0.0"))
      ),
      (error) => error
    ),
    ...O.getSomesStruct({
      version: O.fromUndefinedOr(dependency.version),
      peerSuffix: O.fromUndefinedOr(dependency.peerSuffix)
    }),
    depType: dependency.depType
  })

it.effect.prop(
  "ImporterDependency: values with the specifier reclassified from its raw text round-trip and preserve the model",
  [Arbitrary.schema(ImporterDependency).pipe(Arbitrary.map(withSpecifierReclassified))],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
    const encoded = yield* ImporterDependency.encodeEffect(value)
    const decoded = yield* ImporterDependency.decodeEffect(encoded)
    assertTrue(
      ImporterDependency.equivalence(decoded, value),
      "schema derivation pairs a specifier tag with an unrelated raw, so the raw is reclassified first"
    )
    const reencoded = yield* ImporterDependency.encodeEffect(decoded)
    assert.deepStrictEqual(reencoded, encoded)
  }),
  defaultRuns
)

const encodedDependencyArbitrary = Arbitrary.schema(
  S.Struct({
    name: S.NonEmptyString,
    // literal-case: npm dependency specifier strings follow the npm package.json protocol syntax.
    specifier: S.Literals([
      "catalog:",
      "catalog: tools",
      "workspace:*",
      "workspace:^1.2.3",
      "^1.0.0",
      "1.2.3",
      "latest",
      "file:../local",
      "npm:lodash@^4.0.0",
      "https://example.com/pkg.tgz",
      "git+https://example.com/repo.git"
    ]),
    version: S.optionalKey(S.String),
    peerSuffix: S.optionalKey(S.String),
    // literal-case: package.json dependency section names are lowercase camelCase.
    depType: S.Literals(["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"])
  })
)

it.effect.prop(
  "specifier fidelity preserves the exact recorded spelling through model serialization",
  [encodedDependencyArbitrary],
  Effect.fnUntraced(function* ([encoded]): Effect.fn.Return<void, S.SchemaError> {
    const dependency = yield* ImporterDependency.decodeEffect(encoded)
    const serialized = yield* ImporterDependency.encodeEffect(dependency)
    assert.deepStrictEqual(serialized, encoded)
    const decoded = yield* ImporterDependency.decodeEffect(serialized)
    assertTrue(ImporterDependency.equivalence(decoded, dependency))
    const reencoded = yield* ImporterDependency.encodeEffect(decoded)
    assert.deepStrictEqual(reencoded, serialized)
  }),
  defaultRuns
)
