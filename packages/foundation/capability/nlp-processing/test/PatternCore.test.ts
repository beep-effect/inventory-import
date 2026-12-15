import { describe, expect, it } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { LiteralPatternElement, PatternElement } from "@beep/nlp-processing/Core/Pattern"
import { EntityPatternOption, LiteralPatternOption, POSPatternOption, Pattern } from "@beep/nlp-processing/Core/Pattern"
import {
  addElements,
  applyPatch,
  combine,
  composePatches,
  drop,
  elementAt,
  entity,
  filterElements,
  generalizeLiterals,
  getMark,
  hasMark,
  head,
  isEmpty,
  last,
  length,
  literal,
  make,
  mapElements,
  optionalLiteral,
  optionalPos,
  patchReplaceAllLiterals,
  patchReplaceLiteralAt,
  pos,
  prependElements,
  take,
  withId,
  withMark
} from "@beep/nlp-processing/Core/PatternBuilders"
import { isEntityElement, isLiteralElement, isPOSElement } from "@beep/nlp-processing/Core/PatternOperations"
import {
  BracketStringToEntityPatternElement,
  BracketStringToLiteralPatternElement,
  BracketStringToPOSPatternElement,
  PatternFromString
} from "@beep/nlp-processing/Core/PatternParsers"

import { fcRuns } from "./support/fcRuns.ts"

const decodeBracketStringToEntityPatternElement = S.decodeEffect(BracketStringToEntityPatternElement)
const decodeBracketStringToLiteralPatternElement = S.decodeEffect(BracketStringToLiteralPatternElement)
const decodeBracketStringToPOSPatternElement = S.decodeEffect(BracketStringToPOSPatternElement)
const decodeEntityPatternOption = S.decodeEffect(EntityPatternOption)
const decodeLiteralPatternOption = S.decodeEffect(LiteralPatternOption)
const decodePOSPatternOption = S.decodeEffect(POSPatternOption)
const decodePatternElement = S.decodeEffect(Pattern.Element)
const encodePatternElement = S.encodeEffect(Pattern.Element)

const discardsForSparseOptionRoots = 20_000
const POSPatternOptionArbitrary = Arbitrary.schema(POSPatternOption)
const EntityPatternOptionArbitrary = Arbitrary.schema(EntityPatternOption)
const LiteralPatternOptionArbitrary = Arbitrary.schema(LiteralPatternOption)
const PatternElementArbitrary = Arbitrary.schema(Pattern.Element)
const PatternArbitrary = Arbitrary.schema(Pattern)

const markFirstTwo = [S.Natural.make(0), S.Natural.make(1)] as const

describe("Core Pattern", () => {
  it("creates element builders with optional values", () => {
    expect(pos("ADJ", "NOUN").value).toEqual(["ADJ", "NOUN"])
    expect(entity("DATE").value).toEqual(["DATE"])
    expect(literal("Apple", "", "Google").value).toEqual(["Apple", "Google"])
    expect(optionalPos("DET").value).toEqual(["", "DET"])
    expect(optionalLiteral("the").value).toEqual(["", "the"])
  })

  it("supports pattern construction and inspection helpers", () => {
    const pattern = withMark(make("test", [pos("ADJ"), pos("NOUN"), literal("thing")]), markFirstTwo)

    expect(length(pattern)).toBe(3)
    expect(isEmpty(pattern)).toBe(false)
    expect(hasMark(pattern)).toBe(true)
    assertSome(getMark(pattern), [0, 1])
    assertTrue(head(pattern).pipe(O.exists(isPOSElement)))
    assertTrue(last(pattern).pipe(O.exists(isLiteralElement)))
    assertTrue(elementAt(pattern, 1).pipe(O.exists(isPOSElement)))
  })

  it.effect(
    "keeps absent pattern marks absent in the encoded wire shape",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const element = literal("Effect")
      const pattern = Pattern.make({
        elements: Chunk.of(element),
        id: Pattern.Id("effect-token")
      })

      const encoded = yield* Pattern.encode(pattern)
      const encodedElement = yield* encodePatternElement(element)

      expect("mark" in encoded).toBe(false)
      expect(encoded.id).toBe("effect-token")
      expect(Chunk.toReadonlyArray(encoded.elements)).toEqual([encodedElement])
    })
  )

  it("supports structural transforms", () => {
    const base = make("base", [pos("ADJ"), pos("NOUN")])
    const extended = prependElements(addElements(base, [literal("thing")]), [literal("the")])
    const renamed = withId(extended, "renamed")
    const sliced = drop(take(renamed, 3), 1)

    expect(renamed.id).toBe("renamed")
    expect(length(extended)).toBe(4)
    expect(length(sliced)).toBe(2)
    expect(Chunk.isChunk(mapElements(base, () => pos("VERB")).elements)).toBe(true)
    expect(Chunk.isChunk(filterElements(extended, (item: PatternElement) => !Pattern.Literal.is(item)).elements)).toBe(
      true
    )
    expect(hasMark(prependElements(withMark(base, markFirstTwo), [literal("the")]))).toBe(false)
  })

  it("supports patch-based literal generalization", () => {
    const pattern = make("id", [literal("hello"), literal("2010"), pos("NOUN")])
    const patched = applyPatch(
      pattern,
      composePatches(
        patchReplaceLiteralAt(0, () => entity("URL")),
        patchReplaceAllLiterals(() => pos("ADV"))
      )
    )
    const generalized = generalizeLiterals(pattern, (values) =>
      O.exists(A.head(values), Str.includes("2010")) ? entity("DATE") : pos("NOUN")
    )
    const combined = combine(pattern, make("other", [pos("VERB")]), { id: "combined" })

    assertTrue(elementAt(patched, 0).pipe(O.exists(isEntityElement)))
    assertTrue(elementAt(patched, 1).pipe(O.exists(isPOSElement)))
    assertTrue(elementAt(generalized, 0).pipe(O.exists(isPOSElement)))
    assertTrue(elementAt(generalized, 1).pipe(O.exists(isEntityElement)))
    expect(combined.id).toBe("combined")
    expect(length(combined)).toBe(4)
  })

  it.effect(
    "encodes and decodes element schemas",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const posResult = yield* decodeBracketStringToPOSPatternElement("[ADJ|NOUN]")
      const entityResult = yield* decodeBracketStringToEntityPatternElement("[DATE|TIME]")
      const literalResult = yield* decodeBracketStringToLiteralPatternElement("[|Apple|Google]")

      expect(posResult.value).toEqual(["ADJ", "NOUN"])
      expect(entityResult.value).toEqual(["DATE", "TIME"])
      expect(literalResult.value).toEqual(["", "Apple", "Google"])
      expect(Pattern.POS.toBracketString(posResult.value)).toBe("[ADJ|NOUN]")
      expect(Pattern.Entity.toBracketString(entityResult.value)).toBe("[DATE|TIME]")
      expect(Pattern.Literal.toBracketString(literalResult.value)).toBe("[|Apple|Google]")
    })
  )

  it.effect.prop(
    "round-trips schema-derived pattern values",
    [
      POSPatternOptionArbitrary,
      EntityPatternOptionArbitrary,
      LiteralPatternOptionArbitrary,
      PatternElementArbitrary,
      PatternArbitrary
    ],
    Effect.fnUntraced(function* ([posOption, entityOption, literalOption, patternElement, pattern]): Effect.fn.Return<
      boolean,
      S.SchemaError
    > {
      const decodedPOSOption = yield* decodePOSPatternOption(posOption)
      const decodedEntityOption = yield* decodeEntityPatternOption(entityOption)
      const decodedLiteralOption = yield* decodeLiteralPatternOption(literalOption)
      const encodedElement = yield* encodePatternElement(patternElement)
      const decodedElement = yield* decodePatternElement(encodedElement)
      const decodedPattern = yield* Pattern.encode(pattern).pipe(Effect.flatMap(Pattern.decode()))

      expect(decodedPOSOption).toEqual(posOption)
      expect(decodedEntityOption).toEqual(entityOption)
      expect(decodedLiteralOption).toEqual(literalOption)
      expect(decodedElement).toEqual(patternElement)
      expect(decodedPattern).toEqual(pattern)
      expect(Pattern.is(decodedPattern)).toBe(true)
      expect(Pattern.POS.toBracketString(decodedPOSOption)).toEqual(expect.stringMatching(/^\[.*\]$/s))
      expect(Pattern.Entity.toBracketString(decodedEntityOption)).toEqual(expect.stringMatching(/^\[.*\]$/s))
      expect(Pattern.Literal.toBracketString(decodedLiteralOption)).toEqual(expect.stringMatching(/^\[.*\]$/s))

      return true
    }),
    {
      arbitrary: { ...fcRuns(50), maxDiscards: discardsForSparseOptionRoots }
    }
  )

  it.effect(
    "parses mixed pattern strings in order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const elements = yield* PatternFromString(["[ADJ|NOUN]", "[DATE]", "[|the]"])
      const nounElement = yield* PatternFromString(["[NOUN]"])

      expect(A.map(elements, isPOSElement)).toEqual([true, false, false])
      expect(A.map(elements, isEntityElement)).toEqual([false, true, false])
      expect(A.map(elements, isLiteralElement)).toEqual([false, false, true])
      expect(A.map(nounElement, isPOSElement)).toEqual([true])
    })
  )

  it.effect(
    "rejects all-empty pattern options at the schema boundary",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      POSPatternOption | EntityPatternOption | LiteralPatternOption
    > {
      const emptyPos = yield* Effect.flip(decodePOSPatternOption([""]))
      const emptyEntity = yield* Effect.flip(decodeEntityPatternOption([""]))
      const emptyLiteral = yield* Effect.flip(decodeLiteralPatternOption([""]))
      assertTrue(S.isSchemaError(emptyPos))
      assertTrue(S.isSchemaError(emptyEntity))
      assertTrue(S.isSchemaError(emptyLiteral))
    })
  )

  it.effect(
    "rejects reserved literal choices that would collide with typed bracket syntax",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, LiteralPatternElement> {
      expect(() => literal("DATE")).toThrow()
      const reservedLiteral = yield* Effect.flip(decodeBracketStringToLiteralPatternElement("[DATE]"))
      assertTrue(S.isSchemaError(reservedLiteral))
    })
  )

  it.effect(
    "supports Pattern schema helpers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const pattern = make("money-amount", [literal("$"), entity("CARDINAL"), literal("million", "billion")])
      const encoded = yield* Pattern.encode(pattern)
      const decoded = yield* Pattern.decode(encoded)

      expect(Pattern.is(pattern)).toBe(true)
      expect(decoded.id).toBe("money-amount")
      expect(Chunk.size(decoded.elements)).toBe(3)
    })
  )
})
