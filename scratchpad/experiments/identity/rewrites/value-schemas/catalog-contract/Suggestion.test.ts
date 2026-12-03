import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import * as Original from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { Field } from "@inventory/catalog-contract/values/Field.value"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"

import { bothWays, decodedCount, descriptionOf, idOf, jsonSchemaOf } from "../same.ts"
import {
  NewSuggestion,
  storedSuggestion,
  Suggestion,
  suggestionField,
  suggestionFits,
  suggestionFromStored,
  suggestionToStored
} from "./Suggestion.value.ts"

const said = { by: { kind: "rule" }, confidence: "medium", basis: "6 of 7 rows say coil" } as const
const cell = { rowId: "row-7", rowNumber: 7, from: "coils", to: "components", ...said }
const priced: unknown = { kind: "price" }
const id = "0b6a3f2e-6c1e-4f5e-9a51-6f1f2d3c4b5a"
const stored = [
  { kind: "name", id, ...cell },
  { kind: "category", id, ...cell },
  { kind: "column", id, field: "uom", column: 3, heading: "Unit", ...said },
  { kind: "column", id, field: "uom", column: -1, heading: "Unit", ...said },
  { kind: "price", id, ...said },
  { kind: "name", ...cell }
]
const fresh = [
  { kind: "name", ...cell },
  { kind: "category", ...cell },
  { kind: "column", field: "sku", column: 0, heading: "Part code", ...said },
  { kind: "price", ...said }
]

describe("catalog-contract/Suggestion: a tagged union of S.Opaque classes, and classes made from them", () => {
  it("names the union, its three classes and the three derived with mapFields", () => {
    expect(idOf(Suggestion)).toBe("@inventory/catalog-contract/Suggestion")
    expect(idOf(NewSuggestion)).toBe("@inventory/catalog-contract/NewSuggestion")
    expect(R.map(Suggestion.cases, idOf)).toEqual({
      name: "@inventory/catalog-contract/NameSuggestion",
      category: "@inventory/catalog-contract/CategorySuggestion",
      column: "@inventory/catalog-contract/ColumnSuggestion"
    })
    expect(R.map(NewSuggestion.cases, idOf)).toEqual({
      name: "@inventory/catalog-contract/NewNameSuggestion",
      category: "@inventory/catalog-contract/NewCategorySuggestion",
      column: "@inventory/catalog-contract/NewColumnSuggestion"
    })
    expect(descriptionOf(Suggestion)).toBe(descriptionOf(Original.Suggestion))
    expect(R.map(NewSuggestion.cases, descriptionOf)).toEqual(R.map(Original.NewSuggestion.cases, descriptionOf))
    // The originals were the bare literal: a hand-written identifier, unscoped.
    expect(idOf(Original.Suggestion)).toBe("Suggestion")
  })

  it("keeps the statics its callers use: cases, guards, isAnyOf, match", () => {
    expect(R.keys(Suggestion.cases)).toEqual(["name", "category", "column"])
    const made = Suggestion.cases.column.make({
      kind: "column",
      id: SuggestionId.make(id),
      field: "uom",
      column: 3,
      heading: "Unit",
      by: { kind: "rule" },
      confidence: "medium",
      basis: "b"
    })
    expect(Suggestion.guards.column(made)).toBe(true)
    expect(Suggestion.guards.name(made)).toBe(false)
    expect(Suggestion.isAnyOf(["name", "column"])(made)).toBe(true)
    expect(Suggestion.match(made, { name: () => "n", category: () => "c", column: () => "col" })).toBe("col")
    expect(O.map(S.decodeUnknownOption(NewSuggestion)(fresh[2]), suggestionField)).toEqual(O.some("sku"))
  })

  it("reads and writes what the original does, and the mappers agree", () => {
    const [before, after] = bothWays([Original.Suggestion, Suggestion], stored)
    expect(after).toEqual(before)
    expect(decodedCount(after)).toBe(3)
    const [newBefore, newAfter] = bothWays([Original.NewSuggestion, NewSuggestion], fresh)
    expect(newAfter).toEqual(newBefore)
    const decoded = O.all({
      suggestion: S.decodeUnknownOption(Suggestion)(stored[0]),
      original: S.decodeUnknownOption(Original.Suggestion)(stored[0]),
      made: S.decodeUnknownOption(NewSuggestion)(fresh[0])
    })
    expect(O.isSome(decoded)).toBe(true)
    O.map(decoded, ({ made, original, suggestion }) => {
      const row = suggestionToStored(suggestion)
      expect(row).toEqual(Original.suggestionToStored(original))
      expect(suggestionFromStored(row)).toEqual(O.some(suggestion))
      expect(storedSuggestion({ id: suggestion.id, made })).toEqual(suggestion)
    })
    const file: Readonly<Record<Field, string>> = { ...R.map(Field.Enum, () => ""), name: " " }
    expect(suggestionFits({ kind: "name", to: "Nylon Coil", file })).toBe(true)
    expect(suggestionFits({ kind: "category", to: "Nylon Coil", file })).toBe(
      Original.suggestionFits({ kind: "category", to: "Nylon Coil", file })
    )
  })

  it("says the identifier in the message of a value it refuses: the words a 400 carries change", () => {
    const message = (schema: S.Codec<unknown, unknown>): string =>
      Result.match(S.decodeUnknownResult(schema)(priced), { onSuccess: () => "", onFailure: String })
    expect(message(NewSuggestion)).toContain("Expected @inventory/catalog-contract/NewSuggestion")
    expect(message(Original.NewSuggestion)).toContain("Expected NewSuggestion")
    expect(SchemaAST.resolveTitle(Suggestion.ast)).toBeUndefined()
  })

  it("is a $defs entry per class and one for the union, each keyed by its whole identifier", () => {
    const { ref, defs } = jsonSchemaOf(Suggestion)
    expect(ref).toBe("#/$defs/@inventory~1catalog-contract~1Suggestion")
    expect(defs).toEqual(
      expect.arrayContaining([
        "@inventory/catalog-contract/NameSuggestion",
        "@inventory/catalog-contract/CategorySuggestion",
        "@inventory/catalog-contract/ColumnSuggestion",
        "@inventory/catalog-contract/Suggestion"
      ])
    )
    expect(jsonSchemaOf(Original.Suggestion).ref).toBe("#/$defs/Suggestion")
  })
})
