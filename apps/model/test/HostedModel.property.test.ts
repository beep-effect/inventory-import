import { expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as TestSchema from "effect/testing/TestSchema"

import { HostedModel } from "@inventory/model-app/HostedModel"

import { ApiSegment } from "../src/internal/ApiSegment.schema.ts"

it("generates only hosted model names", () => {
  new TestSchema.Asserts(HostedModel).arbitrary().verifyGeneration()
})

const generation = { seed: 1, runs: 20 }

it("generates both API segments", () => {
  new TestSchema.Asserts(ApiSegment).arbitrary().verifyGeneration(generation)
})

it.effect("covers both segment literals with the generation seed", () =>
  Arbitrary.sampleEffect(Arbitrary.schema(ApiSegment), generation).pipe(
    Effect.map((segments) => expect(HashSet.fromIterable(segments)).toEqual(HashSet.fromIterable(ApiSegment.literals)))
  )
)
