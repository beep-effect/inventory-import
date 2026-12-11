import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Digest from "effect/crypto/Digest"

import { AnnotationPreimage, GenerationPreimage } from "@beep/annotation/AnnotationId"
import { PreimageRegistry } from "@beep/jsonc/Mint"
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
