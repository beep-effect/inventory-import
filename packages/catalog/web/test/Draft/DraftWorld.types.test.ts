/**
 * The draft world's written-out `Encoded` types (`test/support/draftWorld.ts`), each compared with its schema's own
 * encoded type, as `Encoded.types.test.ts` compares the package's: that file is generated from `src/` only, so a test
 * support schema that drifts would otherwise pass the type-check unseen.
 *
 * @packageDocumentation
 */

import { describe, expectTypeOf, it } from "@effect/vitest"

import type { Choices, Command, Writer } from "../support/draftWorld.ts"

describe("the draft world's written-out Encoded", () => {
  it("is its schema's own encoded type", () => {
    expectTypeOf<Command.Encoded>().toEqualTypeOf<typeof Command.Encoded>()
    expectTypeOf<Choices.Encoded>().toEqualTypeOf<typeof Choices.Encoded>()
    expectTypeOf<Writer.Encoded>().toEqualTypeOf<typeof Writer.Encoded>()
  })
})
