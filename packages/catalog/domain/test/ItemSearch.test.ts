/**
 * The search box's words, read before the database sees them. The claims that would hurt most if wrong: a search
 * longer than the box allows is refused, not cut; a word's quotes, `%` and `_` are text, never syntax; and a word
 * with one letter missing, extra, wrong or swapped is always found by one of its near spellings.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ItemQueryParams } from "@inventory/catalog-contract/Catalog.contract"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { likeBytes, maxSearch } from "@inventory/catalog-contract/Item/values/ItemSearchText.value"
import {
  WordMatch,
  closeMatches,
  contains,
  phrase,
  plan,
  searchWords,
  wordsLeftOut,
  wordsToCheck
} from "@inventory/catalog-domain/Item/ItemSearch.rules"
const asked = { page: 1, perPage: 20, sorting: [], filters: [], joinOperator: "and" }

/** SQLite's LIKE with `ESCAPE '\'`, ignoring case: what the server compares a pattern with. */
const like: {
  (pattern: string): (text: string) => boolean
  (text: string, pattern: string): boolean
} = dual(2, (text: string, pattern: string): boolean => {
  const literal = (character: string) => Str.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")(character)
  // A backslash makes the character after it plain; a backslash at the end makes nothing.
  const read = A.reduce(A.fromIterable(pattern), { source: "", escaping: false }, (state, character) =>
    state.escaping
      ? { source: state.source + literal(character), escaping: false }
      : character === "\\"
        ? { ...state, escaping: true }
        : character === "%"
          ? { ...state, source: `${state.source}[\\s\\S]*` }
          : character === "_"
            ? { ...state, source: `${state.source}[\\s\\S]` }
            : { ...state, source: state.source + literal(character) }
  )
  return new RegExp(`^${read.source}$`, "iu").test(text)
})

describe("the search in the query", () => {
  it.effect(
    "is part of the query, at most 200 characters, and an address without it searches nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | ItemQuery> {
      const longest = Str.repeat(maxSearch)("x")
      const ok = yield* ItemQuery.decodeUnknownEffect({ ...asked, search: longest })
      expect(ok.search).toBe(longest)
      const refused = yield* ItemQuery.decodeUnknownEffect({ ...asked, search: `${longest}x` }).pipe(Effect.flip)
      expect(String(refused)).toContain("200")
      const params = { page: "1", perPage: "20", sort: "[]", filters: "[]", joinOperator: "and" }
      const without = yield* ItemQueryParams.decodeUnknownEffect(params)
      expect(without.search).toBe("")
      const typed = yield* ItemQueryParams.decodeUnknownEffect({ ...params, search: "m8 washer" })
      expect(typed.search).toBe("m8 washer")
    })
  )
})

describe("the words of a search", () => {
  it("are lower case, without accents, each once, without the commas between them", () => {
    expect(searchWords("  Split  LOCK, washer m8 lock ")).toEqual(["split", "lock", "washer", "m8"])
    expect(searchWords("Écrou À embase")).toEqual(["ecrou", "a", "embase"])
    expect(searchWords("nut;\tbolt\u0000washer")).toEqual(["nut", "bolt", "washer"])
    expect(searchWords("   ")).toEqual([])
  })

  it("stop at eight, and say how many were left out", () => {
    const ten = "one two three four five six seven eight nine ten"
    expect(searchWords(ten)).toHaveLength(8)
    expect([wordsLeftOut(ten), wordsLeftOut("m8 washer")]).toEqual([2, 0])
  })

  it("keep their quotes, operators, % and _ as text", () => {
    expect(phrase('1/8"')).toBe('"1/8"""')
    expect(phrase("NEAR(washer")).toBe('"NEAR(washer"')
    expect(contains("50%")).toBe("%50\\%%")
    expect(contains("a_b\\c")).toBe("%a\\_b\\\\c%")
    expect(like("Rag 50% cotton", contains("50%"))).toBe(true)
    expect(like("Rag 500 cotton", contains("50%"))).toBe(false)
    expect(like("Cable tie", contains("_"))).toBe(false)
    expect(A.every(closeMatches("50%x"), (pattern) => !like("50 pack", pattern))).toBe(true)
  })

  it("are read by length and by whether the items hold them as typed", () => {
    expect(wordsToCheck(["m8", "nut", "washr", "lock"])).toEqual(["washr", "lock"])
    const planned = plan({ words: ["m8", "nut", "washr", "lock"], found: ["lock"] })
    expect(planned).toEqual([
      WordMatch.cases.Contains.make({ word: "m8", patterns: ["%m8%"] }),
      WordMatch.cases.Indexed.make({ word: "nut", phrase: '"nut"' }),
      WordMatch.cases.Close.make({ word: "washr", patterns: closeMatches("washr") }),
      WordMatch.cases.Indexed.make({ word: "lock", phrase: '"lock"' })
    ])
    const patterns = WordMatch.match({
      Contains: (word) => word.patterns.length,
      Indexed: () => 0,
      Close: (word) => word.patterns.length
    })
    expect(A.map(planned, patterns)).toEqual([1, 0, closeMatches("washr").length, 0])
  })
})

const letters = ["a", "b", "e", "k", "s", "w", "1", "8", "-", "%", "_", '"'] as const
const Letter = S.Literals(letters)
type Letter = typeof Letter.Type
declare namespace Letter {
  export type Encoded = (typeof letters)[number]
}

/** A word typed with one slip at position `i`. */
type Slip = (slip: {
  readonly stored: ReadonlyArray<Letter>
  readonly i: number
  readonly letter: Letter
}) => ReadonlyArray<Letter>

/** The stored word as typed, by its slip: a letter left out, one too many, one wrong, or two side by side swapped. */
const slips: R.ReadonlyRecord<"Missing" | "Extra" | "Wrong" | "Swapped", Slip> = {
  Missing: ({ stored, i }) => [...A.take(stored, i), ...A.drop(stored, i + 1)],
  Extra: ({ stored, i, letter }) => [...A.take(stored, i), letter, ...A.drop(stored, i)],
  Wrong: ({ stored, i, letter }) => [...A.take(stored, i), letter, ...A.drop(stored, i + 1)],
  Swapped: ({ stored, i }) =>
    i + 1 < stored.length
      ? [...A.take(stored, i), ...A.reverse(A.take(A.drop(stored, i), 2)), ...A.drop(stored, i + 2)]
      : stored
}

describe("a word with one letter different", () => {
  it.prop(
    "is always found in the item's text by one of the typed word's near spellings",
    {
      stored: S.Array(Letter).check(S.isMinLength(5), S.isMaxLength(12)),
      edit: S.Literals(["Missing", "Extra", "Wrong", "Swapped"]),
      at: S.Int.check(S.isBetween({ minimum: 0, maximum: 11 })),
      letter: Letter
    },
    ({ stored, edit, at, letter }) => {
      const n = stored.length
      const i = Math.min(at, n - 1)
      const typed = slips[edit]({ stored, i, letter })
      const word = A.join(typed, "")
      const text = `Item ${A.join(stored, "")} M8`
      // Typed as stored (a wrong letter that is the same letter, a swap of two equal ones), it is simply contained.
      const found = like(text, contains(word)) || A.some(closeMatches(word), (pattern) => like(text, pattern))
      expect({ word, text, found }).toEqual({ word, text, found: true })
    }
  )

  it("covers the misspellings people type", () => {
    const finds: {
      (text: string): (typed: string) => boolean
      (typed: string, text: string): boolean
    } = dual(2, (typed: string, text: string): boolean => A.some(closeMatches(typed), (pattern) => like(text, pattern)))
    expect(finds("washr", "Split lock washer M8")).toBe(true)
    expect(finds("gasgket", "Flange gasket 2 in")).toBe(true)
    expect(finds("swivle", "Swivel caster 3")).toBe(true)
    expect(finds("aluminim", "Aluminum flat bar")).toBe(true)
    expect(finds("washers", "Split lock washer M8")).toBe(true)
    expect(finds("gasket", "Flange seal 2 in")).toBe(false)
  })
})

describe("a word too long to read one letter off", () => {
  const bytes = (pattern: string) => new TextEncoder().encode(pattern).byteLength
  it("is read one letter off while every near spelling fits the database's LIKE, and looked up as typed after", () => {
    const fits = Str.repeat(47)("q")
    expect(plan({ words: [fits], found: [] })).toEqual([
      WordMatch.cases.Close.make({ word: fits, patterns: closeMatches(fits) })
    ])
    expect(A.every(closeMatches(fits), (pattern) => bytes(pattern) <= likeBytes)).toBe(true)
    const long = Str.repeat(48)("q")
    expect(plan({ words: [long], found: [] })).toEqual([
      WordMatch.cases.Indexed.make({ word: long, phrase: phrase(long) })
    ])
  })

  it("counts bytes, not letters: thirty letters of three bytes each are looked up as typed", () => {
    const wide = Str.repeat(30)("語")
    expect(plan({ words: [wide], found: [] })).toEqual([
      WordMatch.cases.Indexed.make({ word: wide, phrase: phrase(wide) })
    ])
  })
})
