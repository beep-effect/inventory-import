/** The D1 test fixture's codec and the deferred client's source contract. */

import { it } from "@effect/vitest"
import type * as Effect from "effect/Effect"
import * as TestSchema from "effect/testing/TestSchema"

import type { QueryDatabaseClient } from "@alchemy.run/cloudflare/D1"
import type { D1Database } from "@cloudflare/workers-types"
import { expectTypeOf } from "vitest"

import type { D1Binding } from "@beep/d1/D1"

import { boundDatabase } from "../src/Bindings.rules.ts"
import { modelD1 } from "../src/Database.layer.ts"
import { noteFixture } from "./support/note.ts"

const noteAsserts = new TestSchema.Asserts(noteFixture.Note)

it("generates valid notes", () => {
  noteAsserts.arbitrary().verifyGeneration()
})

it.effect("round-trips notes with UTC times through ISO text", () => noteAsserts.verifyRoundTripEffect())

it("accepts only database sources available during execution", () => {
  type Source = Parameters<typeof modelD1>[0]
  expectTypeOf<ReturnType<typeof boundDatabase>>().toExtend<Source>()
  expectTypeOf<QueryDatabaseClient>().toExtend<Source>()
  expectTypeOf<Effect.Effect<D1Database, never, D1Binding>>().not.toExtend<Source>()
})
