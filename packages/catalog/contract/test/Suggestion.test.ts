import { describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { NewSuggestion, suggestionField } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"

import { $I } from "../src/internal/identity.ts"

const said = {
  by: { kind: "Rule" },
  confidence: "Medium",
  basis: ProposalEvidence.cases.Legacy.make({ text: "6 of 7 rows say coil" })
} as const

describe("a suggestion before it is stored", () => {
  it.effect(
    "reads each kind with no id and no score, and refuses a kind it does not know",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoding = new TestSchema.Asserts(NewSuggestion).decoding()
      const name = { kind: "Name", rowId: "row-7", rowNumber: 7, from: "", to: "Nylon Coil", ...said } as const
      const column = { kind: "Column", field: "sku", column: 0, heading: "Part code", ...said } as const
      for (const made of [name, column]) {
        assertNone((yield* S.decodeUnknownEffect(NewSuggestion)(made)).score)
      }
      yield* decoding.failEffect({ kind: "price", ...said }, `Expected ${$I.id("NewSuggestion")}`)
    })
  )

  it("names the field a suggestion is for: its own for a column, its kind's for a row's cell", () => {
    const cell = { rowId: "row-7", rowNumber: 7, from: "coils", to: "components", ...said }
    for (const [made, field] of [
      [{ kind: "Name", ...cell }, "name"],
      [{ kind: "Category", ...cell }, "category"],
      [{ kind: "Column", field: "uom", column: 3, heading: "Unit", ...said }, "uom"]
    ] as const) {
      assertSome(O.map(NewSuggestion.decodeUnknownOption(made), suggestionField), field)
    }
  })
})
