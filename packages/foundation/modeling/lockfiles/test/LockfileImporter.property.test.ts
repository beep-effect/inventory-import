/**
 * Property tests for the {@link LockfileImporter} schema codec.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"

import { ImporterDependency } from "@beep/lockfiles/ImporterDependency"
import { LockfileImporter } from "@beep/lockfiles/LockfileImporter"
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

const canonicalImporter = (importer: LockfileImporter): LockfileImporter =>
  LockfileImporter.make({
    path: importer.path,
    dependencies: A.map(importer.dependencies, withSpecifierReclassified),
    ...O.getSomesStruct({
      name: O.fromUndefinedOr(importer.name),
      version: O.fromUndefinedOr(importer.version)
    })
  })

it.effect.prop(
  "LockfileImporter: values with specifiers reclassified from their raw text round-trip and preserve the model",
  [Arbitrary.schema(LockfileImporter).pipe(Arbitrary.map(canonicalImporter))],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
    const encoded = yield* LockfileImporter.encodeEffect(value)
    const decoded = yield* LockfileImporter.decodeEffect(encoded)
    assertTrue(
      LockfileImporter.equivalence(decoded, value),
      "schema derivation pairs a specifier tag with an unrelated raw, so the raw is reclassified first"
    )
    const reencoded = yield* LockfileImporter.encodeEffect(decoded)
    assert.deepStrictEqual(reencoded, encoded)
  }),
  defaultRuns
)
