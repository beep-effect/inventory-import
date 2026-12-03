import { expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as TestSchema from "effect/testing/TestSchema"

import { HostedModel, ModelAddress, ModelAddressParts } from "@inventory/model-app/HostedModel"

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

it.effect(
  "reads a path as the model and Api it names, a member's id after them allowed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const asserts = new TestSchema.Asserts(ModelAddress)
    const usageMember = ModelAddressParts.make({ model: "usage", api: "member" })
    yield* asserts.decoding().succeedEffect("/usage/member", usageMember)
    yield* asserts.decoding().succeedEffect("/usage/member/m-1", usageMember)
    yield* asserts
      .decoding()
      .succeedEffect("/catalog/server", ModelAddressParts.make({ model: "catalog", api: "server" }))
    yield* asserts.decoding().failEffect("/usage", "a path that names no hosted model's Api")
    yield* asserts.decoding().failEffect("/stock/member", "a path that names no hosted model's Api")
    yield* asserts.decoding().failEffect("/usage/memberx", "a path that names no hosted model's Api")
    yield* asserts.encoding().succeedEffect(usageMember, "/usage/member")
    new TestSchema.Asserts(ModelAddressParts).arbitrary().verifyGeneration()
  })
)
