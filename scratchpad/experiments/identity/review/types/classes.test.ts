import { describe, expect, it } from "@effect/vitest"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import { Count, countAnnotated, missingAnnotated, opAnnotated } from "./classes.ts"

describe("identity review: annotate on a class, at run time", () => {
  it("S.Class: the identifier is replaced, and the statics the type promises are not there", () => {
    expect(SchemaAST.resolveIdentifier(countAnnotated.ast)).toBe("@inventory/probe/CountAgain")
    expect(P.hasProperty(Count, "extend")).toBe(true)
    // The type says `fields`, `identifier` and `extend` exist (classes.test-d.ts). They do not.
    expect(countAnnotated.fields).toBeUndefined()
    expect(countAnnotated.identifier).toBeUndefined()
    expect(P.hasProperty(countAnnotated, "extend")).toBe(false)
  })

  it("S.TaggedError: the same", () => {
    expect(SchemaAST.resolveIdentifier(missingAnnotated.ast)).toBe("@inventory/probe/MissingAgain")
    expect(missingAnnotated.fields).toBeUndefined()
  })

  it("S.Opaque: what comes back accepts a plain struct", () => {
    expect(SchemaAST.resolveIdentifier(opAnnotated.ast)).toBe("@inventory/probe/OpAgain")
    expect(S.is(opAnnotated)({ a: "x" })).toBe(true)

  })
})
