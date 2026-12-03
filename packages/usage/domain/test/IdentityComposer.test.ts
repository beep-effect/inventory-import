/**
 * `@beep/identity-next`'s composer over what that package cannot reach: a `LiteralKit`'s statics through `annotate`,
 * the `@alchemy.run/domain` blocks that keep their literal names and take the record `named` makes, and the order of
 * the steps around `annotate` that the identity law's rule of places rests on (a check after it drops the name; a
 * brand, a default, a key's annotation and a tagged union keep it). Held here because this package already depends on
 * `@beep/schema` and the domain library (goals/identity, step 1).
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./identityProbe.ts"
import { CountOne, OneCounted, ShelfFull, Tally, Zone } from "./identityScenarios.ts"

const idOf = (schema: S.Top): string | undefined => SchemaAST.resolveIdentifier(schema.ast)
const descriptionOf = (schema: S.Top): string | undefined => SchemaAST.resolveDescription(schema.ast)

const Word = S.String.pipe($I.annotate("Word", { description: "A word" }))

describe("identity: the scenarios that need the kit or the domain library", () => {
  it("5. a LiteralKit keeps its statics", () => {
    expect(idOf(Zone)).toBe("@inventory/probe/Zone")
    expect(descriptionOf(Zone)).toBe("Where a shelf stands in the store")
    expect(Zone.literals).toEqual(["front", "back", "cold"])
    expect(Zone.Enum.cold).toBe("cold")
    expect(Zone.is.front("front")).toBe(true)
  })

  it("7. @alchemy.run/domain blocks keep their literal names and take the record", () => {
    expect(OneCounted.tag).toBe("OneCounted")
    expect(idOf(OneCounted)).toBe("@inventory/probe/OneCounted")
    expect(OneCounted.annotations.description).toBe("One more was counted on a shelf")
    expect(idOf(ShelfFull)).toBe("@inventory/probe/ShelfFull")
    expect(CountOne.annotations).toEqual({
      description: "Count one more on a shelf",
      identifier: "@inventory/probe/CountOne"
    })
    expect(Tally.aggregateName).toBe("Tally")
    expect(Tally.annotations).toEqual({
      description: "A shelf and how many were counted on it",
      identifier: "@inventory/probe/Tally"
    })
  })
})

describe("identity: a step after $I.annotate", () => {
  // A check is a new last record, and Effect reads the identifier from the last record only.
  it("a check after it drops the identifier and the description", () => {
    const checked = Word.check(S.isMinLength(1))
    expect(idOf(checked)).toBeUndefined()
    expect(descriptionOf(checked)).toBeUndefined()
  })

  it("a brand, a constructor default and a key's annotation after it keep the identifier", () => {
    expect(idOf(Word.pipe(S.brand("Word")))).toBe("@inventory/probe/Word")
    expect(idOf(Word.pipe(S.withConstructorDefault(Effect.succeed("x"))))).toBe("@inventory/probe/Word")
    const field = Word.pipe(S.annotateKey({ description: "The word on the label" }))
    expect(idOf(field)).toBe("@inventory/probe/Word")
    expect(S.resolveAnnotationsKey(field)?.description).toBe("The word on the label")
  })

  it("annotate twice: the second name replaces the first", () => {
    const twice = Word.pipe($I.annotate("Term", { description: "A term" }))
    expect([idOf(twice), descriptionOf(twice), idOf(Word)]).toEqual([
      "@inventory/probe/Term",
      "A term",
      "@inventory/probe/Word"
    ])
  })

  it("S.toTaggedUnion before or after it keeps the identifier and the statics", () => {
    const before = S.Union([S.TaggedStruct("A", {}), S.TaggedStruct("B", {})]).pipe(
      $I.annotate("AB", { description: "a or b" }),
      S.toTaggedUnion("_tag")
    )
    const after = S.Union([S.TaggedStruct("A", {}), S.TaggedStruct("B", {})]).pipe(
      S.toTaggedUnion("_tag"),
      $I.annotate("AB", { description: "a or b" })
    )
    expect([idOf(before), idOf(after)]).toEqual(["@inventory/probe/AB", "@inventory/probe/AB"])
    expect([R.keys(before.cases), R.keys(after.cases)]).toEqual([
      ["A", "B"],
      ["A", "B"]
    ])
  })

  it("a LiteralKit's statics survive, and so does the union its static builds", () => {
    const Kind = LiteralKit(["a", "b"]).pipe($I.annotate("Kind", { description: "a or b" }))
    const Tagged = Kind.toTaggedUnion("kind")({ a: {}, b: {} }).pipe($I.annotate("Tagged", { description: "t" }))
    expect([Kind.Enum.a, Kind.is.b("b"), idOf(Tagged)]).toEqual(["a", true, "@inventory/probe/Tagged"])
    expect(R.keys(Tagged.cases)).toEqual(["a", "b"])
  })
})
