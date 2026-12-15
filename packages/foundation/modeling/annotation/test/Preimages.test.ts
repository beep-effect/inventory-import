import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Digest from "effect/crypto/Digest"

import { AnnotationId, AnnotationPreimage, GenerationPreimage } from "@beep/annotation/AnnotationId"
import { mintRunEntityId } from "@beep/annotation/Generation"
import type { PreimageMintError } from "@beep/jsonc/Mint"
import { PreimageRegistry } from "@beep/jsonc/Mint"
import { ActivityId } from "@beep/schema/ContentHash"
import { OccurrencePreimage } from "@beep/text/Occurrence"

it("chains an occurrence to its annotation and the annotation to its generation", () => {
  expect(AnnotationPreimage.golden.preimage[0]).toEqual([OccurrencePreimage.golden.hash])
  expect(GenerationPreimage.golden.preimage[0]).toBe(AnnotationPreimage.golden.hash)
})

it.layer(Digest.layerWebCrypto)("v1 annotation identifiers", (it) => {
  it.effect("reproduces the upstream annotation and generation hashes", () =>
    Effect.fromResult(PreimageRegistry.make([AnnotationPreimage, GenerationPreimage])).pipe(
      Effect.flatMap((registry) => registry.verifyGoldens())
    )
  )
})

it.layer(Digest.layerWebCrypto)("generation identity", (it) => {
  it.effect(
    "mints the upstream run entity from its content and activity",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PreimageMintError, Digest.Digest> {
      const [content, activity] = GenerationPreimage.golden.preimage
      const run = yield* mintRunEntityId(AnnotationId.make(content), ActivityId.make(activity))
      expect(run).toBe(GenerationPreimage.golden.hash)
    })
  )
})
