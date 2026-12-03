/**
 * Which steps of a schema's pipe may come after `$I.annotate(...)` and keep the identifier it wrote: what the law's
 * "the composer's annotation is the last step" rule (R4b) lets through. Measured against the installed Effect, not
 * assumed: a step is in `keepsIdentifier` (identityCode.ts) only if a case here shows it keeps the identifier, and a
 * step that loses it is shown losing it.
 */
import { describe, expect, it } from "@effect/vitest"
import { pipe } from "effect/Function"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../internal/identity.ts"
import { keepsIdentifier } from "./identityCode.ts"

const named = "@inventory/probe/Word"
const idOf = (schema: S.Top): string | undefined => SchemaAST.resolveIdentifier(schema.ast)
const annotated = pipe(S.String, $I.annotate("Word", { description: "A word" }))

describe("identity law: what may follow the composer's annotation", () => {
  it("keeps the identifier: S.annotate, S.annotateEncoded, S.annotateKey, withStatics, S.toTaggedUnion, S.brand", () => {
    expect(idOf(pipe(annotated, S.annotate({ examples: ["a"] })))).toBe(named)
    expect(idOf(pipe(annotated, S.annotateEncoded({ description: "As written" })))).toBe(named)
    expect(idOf(pipe(annotated, S.annotateKey({ description: "A key" })))).toBe(named)
    expect(idOf(pipe(annotated, withStatics(() => ({ empty: "" }))))).toBe(named)
    // A brand keeps the schema's own AST and adds its brand to the type only.
    expect(idOf(pipe(annotated, S.brand("Word")))).toBe(named)
    // S.toTaggedUnion assigns its statics onto the union it is given and returns it.
    const union = pipe(
      S.Union([S.TaggedStruct("A", {}), S.TaggedStruct("B", {})]),
      $I.annotate("AOrB", { description: "An A or a B" }),
      S.toTaggedUnion("_tag")
    )
    expect(idOf(union)).toBe("@inventory/probe/AOrB")
    expect(union.cases.A).toBeDefined()
    expect(keepsIdentifier).toEqual(["annotate", "annotateEncoded", "annotateKey", "withStatics", "toTaggedUnion", "brand"])
  })

  it("loses it: a check, a wrapper", () => {
    // A check carries annotations of its own, and the identifier is read from the last check (SchemaAST.resolve).
    expect(idOf(annotated.check(S.isMinLength(1)))).toBeUndefined()
    expect(idOf(pipe(annotated, S.check(S.isMinLength(1))))).toBeUndefined()
    // A wrapper is a new schema.
    expect(idOf(S.Array(annotated))).toBeUndefined()
    expect(idOf(S.NullOr(annotated))).toBeUndefined()
  })

  it("the check before the annotation keeps it, which is the order the law asks for", () => {
    expect(idOf(pipe(S.String.check(S.isMinLength(1)), $I.annotate("Word", { description: "A word" })))).toBe(named)
    expect(idOf(pipe(S.String, S.brand("W"), $I.annotate("Word", { description: "A word" })))).toBe(named)
  })
})
