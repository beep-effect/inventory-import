/**
 * Property tests for the {@link LockfileImporter} schema codec.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"

import { LockfileImporter } from "@beep/lockfiles/LockfileImporter"

import { canonicalImporter } from "./support/canonical.ts"
import { defaultRuns } from "./support/fcRuns.ts"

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
