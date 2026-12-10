/**
 * Property tests for {@link LockfileFormat} round-trips and filename helpers.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import { filenameFor, filenamesFor, fromFilename, LockfileFormat } from "@beep/lockfiles/LockfileFormat"

import { defaultRuns, roundTrips } from "./support/fcRuns.ts"

roundTrips("LockfileFormat", LockfileFormat)

it.effect.prop(
  "primary filenames round-trip and alternate filenames remain detection-only",
  [Arbitrary.schema(LockfileFormat)],
  Effect.fnUntraced(function* ([format]): Effect.fn.Return<void> {
    assert.strictEqual(filenameFor(format), filenamesFor(format)[0])
    assertSome(fromFilename(filenameFor(format)), format)
    for (const filename of A.drop(filenamesFor(format), 1)) {
      assertNone(fromFilename(filename))
    }
  }),
  defaultRuns
)
