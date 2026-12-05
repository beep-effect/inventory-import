/**
 * The proposal catalog preserves the English shown for each fixed rule, saved suggestion and alternative.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { englishEvidence, storedEvidence } from "@inventory/catalog-contract/Import/ProposalEvidence.catalog"
import { CellExcerpt } from "@inventory/catalog-contract/Import/values/CellExcerpt.value"
import { ProposalEvidence, recordedEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"

const c = ProposalEvidence.cases
const name = { row: 13, description: "Brass bolt" }
const category = { written: "parts", row: 13, count: 5 }
const column = { fieldLabel: "name" as const, heading: "Title", filled: 3, rows: 4 }
const cost = { cell: "1,023", digits: "1023", decimal: "1.023" }
const date = "2024-04-06"
const nameStart = 'Name is empty on row 13; its description says "Brass bolt", and '
const categoryStart = '"parts" on row 13 is not one of the 5 categories'
const columnStart = 'No heading matched Name; "Title" has a value on 3 of 4 rows'
const discontinued = "The row is discontinued on 2024-04-06 and "
const activeChoice = "; a discontinued item is not active. Either it is not active, or it has no discontinued date."

const examples = [
  [c.TrimSpaces.make({ cell: " x ", rows: 1 }), '" x " has spaces around it on 1 row; the text itself is kept.'],
  [
    c.EquivalentSpelling.make({ cell: "yes", rows: 2, to: "true" }),
    '"yes" on 2 rows is true written another way; it has no other reading.'
  ],
  [c.OtherRowsSay.make({ cell: "bx", rows: 2, agreeing: 1000, to: "BX" }), '"bx" on 2 rows; 1000 rows say BX.'],
  [
    c.DollarSign.make({ cell: "$1.20", rows: 1, writing: 1 }),
    '"$1.20" on 1 row carries a "$"; costs are in US dollars already, and 1 row writes the digits alone.'
  ],
  [
    c.CanonicalTags.make({ cell: "A,A", rows: 2, quotedTo: "a" }),
    '"A,A" on 2 rows becomes "a": tags are lower case, each once.'
  ],
  [c.CapitalSku.make({ cell: "ab", to: "AB" }), '"ab" is AB in capitals, the form a SKU has.'],
  [
    c.CapitalSkuShared.make({ cell: "ab", to: "AB", rivals: 1 }),
    '"ab" is AB in capitals, the form a SKU has; 1 other row already has AB, so the two would then share it.'
  ],
  [
    c.NearCategory.make({ cell: "supplie", rows: 1, to: "supplies", count: 5, agreeing: 1 }),
    '"supplie" on 1 row is close to supplies, one of the 5 categories; 1 row says supplies.'
  ],
  [
    c.PossibleCommaReadings.make(cost),
    '"1,023" is 1023 with a comma between thousands or 1.023 with a decimal comma; the file does not say which.'
  ],
  [
    c.ThousandsCost.make({ cell: cost.cell, clippedDigits: cost.digits }),
    '"1,023" reads as 1023 with a comma between thousands.'
  ],
  [
    c.DecimalCommaCost.make({ cell: "1,23", decimal: "1.23", costs: 1, filled: 2 }),
    '"1,23" reads as 1.23 with a decimal comma: a comma between thousands is followed by three digits. 1 cost of 2 in this file write a point.'
  ],
  [
    c.ThousandsCount.make({ cell: cost.cell, rows: 2, clippedDigits: cost.digits, field: "quantityOnHand" }),
    '"1,023" on 2 rows reads as 1023 with a comma between thousands: quantity on hand is a whole number, so the comma is not a decimal one.'
  ],
  [
    c.UnknownBoolean.make({ cell: "?", rows: 1, agreeing: 2, falseCount: 3 }),
    '"?" on 1 row is neither true nor false; 2 rows say true and 3 false. Only you know which this is.'
  ],
  [
    c.DayFirst.make({ dates: 2 }),
    "2 dates in this column can only be day first (as 13/04), and none can only be month first."
  ],
  [
    c.MonthFirst.make({ dates: 1 }),
    "1 date in this column can only be month first (as 04/13), and none can only be day first."
  ],
  [
    c.AmbiguousDate.make({ cell: "04/06", monthFirst: "April 6", dayFirst: "June 4" }),
    '"04/06" is April 6 with the month first or June 4 with the day first, and no other date in this column says which.'
  ],
  [c.DiscontinuedImplicit.make({ date }), discontinued + "says nothing about Active, which means true" + activeChoice],
  [c.DiscontinuedActive.make({ date }), discontinued + "active" + activeChoice],
  [
    c.PreferredChoice.make({ count: 2, names: ["Acme", "Bolt"] }),
    "2 vendors are marked preferred (Acme, Bolt); an item has at most one."
  ],
  [c.MonthFirstLabel.make({ date }), "2024-04-06 (month first)"],
  [c.DayFirstLabel.make({ date }), "2024-04-06 (day first)"],
  [c.NotActive.make({}), "Not active"],
  [c.NoDiscontinuedDate.make({}), "No discontinued date"],
  [c.PreferredLabel.make({ name: "Acme" }), "Acme preferred"],
  [c.NameFirstWords.make(name), nameStart + "the name is its first words."],
  [c.NameFromDescription.make(name), nameStart + "every word of the name is in it."],
  [c.NameOtherWords.make(name), nameStart + "the name uses words that are not in it."],
  [c.CategoryNoPeers.make(category), categoryStart + ", and no other row's name starts with the same word."],
  [
    c.CategoryPeers.make({ ...category, agree: 1, peers: 2, first: "brass", to: "components" }),
    categoryStart + `; 1 of 2 other rows whose name starts with "brass" says components.`
  ],
  [c.ColumnEvidence.make(column), columnStart + "."],
  [c.ColumnExamples.make({ ...column, examples: ["Bolt", "Nut"] }), columnStart + ", such as Bolt, Nut."],
  [c.Legacy.make({ text: "  As written.  " }), "  As written.  "],
  [c.Legacy.make({ text: 'The name starts with "some("brass")".' }), 'The name starts with "some("brass")".']
] satisfies ReadonlyArray<readonly [ProposalEvidence, string]>

it.each(examples)("preserves the displayed and stored English of %j", (evidence, original) => {
  expect(englishEvidence(evidence)).toBe(original)
  expect(storedEvidence(evidence)).toBe(original)
})

it("preserves the fields of each proposal when recording a long source cell", () => {
  const prefix = Str.repeat(80)("v")
  const text = prefix + "x"
  const excerpt = CellExcerpt.make({ prefix, length: 81 })
  const vendor = c.PreferredLabel.make({ name: text })
  const categoryEvidence = c.CategoryNoPeers.make({ ...category, written: text })
  const trimmed = c.TrimSpaces.make({ cell: text, rows: 1 })
  const legacy = c.Legacy.make({ text })
  expect(recordedEvidence(vendor)).toStrictEqual({ ...vendor, name: excerpt })
  expect(recordedEvidence(categoryEvidence)).toStrictEqual({ ...categoryEvidence, written: excerpt })
  expect(recordedEvidence(trimmed)).toStrictEqual({ ...trimmed, cell: excerpt })
  expect(recordedEvidence(legacy)).toStrictEqual(legacy)
  expect(vendor.name).toBe(text)
})

const preferred = c.PreferredChoice.make({ count: 2, names: ["Acme", "Bolt"] })
const peers = c.CategoryPeers.make({ ...category, agree: 1, peers: 2, first: "brass", to: "components" })
const heading = c.ColumnExamples.make({ ...column, examples: ["Bolt", "Nut"] })
const spaces = c.TrimSpaces.make({ cell: "  Bolt  ", rows: 1 })
const stock = c.ThousandsCount.make({ cell: "1,023", rows: 2, clippedDigits: "1023", field: "quantityOnHand" })
const decodeEvidence = S.decodeUnknownOption(ProposalEvidence)

it.each([
  { ...preferred, names: [] },
  { ...preferred, count: 3 },
  { ...peers, row: 0 },
  { ...peers, agree: 3 },
  { ...peers, agree: 0, peers: 0 },
  { ...heading, examples: [] },
  { ...heading, filled: 0, examples: ["Bolt"] },
  { ...heading, filled: 1, examples: ["Bolt", "Nut", "Screw"] },
  { ...heading, examples: [""] },
  { ...heading, examples: ["  "] },
  { ...spaces, rows: 0 },
  { ...c.ColumnEvidence.make(column), filled: 5 },
  { ...stock, field: "name" }
])("refuses inconsistent evidence %j", (evidence) => {
  assertNone(decodeEvidence(evidence))
})
