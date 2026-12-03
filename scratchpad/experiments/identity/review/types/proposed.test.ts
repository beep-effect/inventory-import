import { describe, expect, it } from "@effect/vitest"
import { pipe } from "effect/Function"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import { $I } from "../../internal/identity.ts"
import * as Proposed from "./Proposed.ts"

describe("identity review: the narrowed types read the same composer", () => {
  const $P = Proposed.narrow($I)

  it("is the same object, so every verb answers as the design's", () => {
    expect($P).toBe($I)
    expect($P.id("Role")).toBe($I.id("Role"))
    expect($P.named("Role", { description: "d" })).toEqual($I.named("Role", { description: "d" }))
    const word = pipe(S.String, $P.annotate("Word", { description: "A word" }))
    expect(SchemaAST.resolveIdentifier(word.ast)).toBe("@inventory/probe/Word")
  })

  it("a typo the design's type lets through reaches the record at run time", () => {
    // `records.test-d.ts` holds that this compiles; here is what it makes.
    expect($I.named("Role", { description: "d", desciption: "e" })).toEqual({
      description: "d",
      desciption: "e",
      identifier: "@inventory/probe/Role"
    })
  })
})
