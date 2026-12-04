/**
 * The English evidence and choice labels in an import review.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"

import { $I } from "../internal/identity.ts"
import { fieldLabels, fieldWords } from "../values/Field.value.ts"
import { englishWords, excerpt } from "./RowReason.catalog.ts"
import { ProposalEvidence } from "./values/ProposalEvidence.value.ts"

const Quantity = S.TaggedUnion({
  Rows: { count: S.Natural },
  Agreeing: { count: S.Natural },
  Writing: { count: S.Natural },
  Rivals: { count: S.Natural },
  Costs: { count: S.Natural },
  Dates: { count: S.Natural },
  Peers: { count: S.Natural }
}).pipe($I.annotate("Quantity", { description: "A count cited as evidence for a suggested change." }))
const quantities = {
  cases: Quantity,
  en: {
    Rows: ".input {$count :integer useGrouping=never}\n.match $count\none {{{$count} row}}\n* {{{$count} rows}}",
    Agreeing:
      ".input {$count :integer useGrouping=never}\n.match $count\none {{{$count} row says}}\n* {{{$count} rows say}}",
    Writing:
      ".input {$count :integer useGrouping=never}\n.match $count\none {{{$count} row writes}}\n* {{{$count} rows write}}",
    Rivals:
      ".input {$count :integer useGrouping=never}\n.match $count\none {{{$count} other row already has}}\n* {{{$count} other rows already have}}",
    Costs: ".input {$count :integer useGrouping=never}\n.match $count\none {{{$count} cost}}\n* {{{$count} costs}}",
    Dates:
      ".input {$count :integer useGrouping=never}\n.match $count\none {{{$count} date in this column can}}\n* {{{$count} dates in this column can}}",
    Peers:
      ".input {$count :integer useGrouping=never}\n.match $count\none {{{$count} other row}}\n* {{{$count} other rows}}"
  },
  es: {},
  "es-MX": {}
} satisfies Book<typeof Quantity>

/** The facts are rendered only when a reader or the English D1 writer needs words. */
export const proposalEvidence = {
  cases: ProposalEvidence,
  en: {
    TrimSpaces: "{$cell} has spaces around it on {$rows}; the text itself is kept.",
    EquivalentSpelling: "{$cell} on {$rows} is {$to} written another way; it has no other reading.",
    OtherRowsSay: "{$cell} on {$rows}; {$agreeing} {$to}.",
    DollarSign: '{$cell} on {$rows} carries a "$"; costs are in US dollars already, and {$writing} the digits alone.',
    CanonicalTags: "{$cell} on {$rows} becomes {$quotedTo}: tags are lower case, each once.",
    CapitalSku: "{$cell} is {$to} in capitals, the form a SKU has.",
    CapitalSkuShared:
      "{$cell} is {$to} in capitals, the form a SKU has; {$rivals} {$to}, so the two would then share it.",
    NearCategory: "{$cell} on {$rows} is close to {$to}, one of the {$count} categories; {$agreeing} {$to}.",
    PossibleCommaReadings:
      "{$cell} is {$digits} with a comma between thousands or {$decimal} with a decimal comma; the file does not say which.",
    ThousandsCost: "{$cell} reads as {$clippedDigits} with a comma between thousands.",
    DecimalCommaCost:
      "{$cell} reads as {$decimal} with a decimal comma: a comma between thousands is followed by three digits. {$costs} of {$filled} in this file write a point.",
    ThousandsCount:
      "{$cell} on {$rows} reads as {$clippedDigits} with a comma between thousands: {$field} is a whole number, so the comma is not a decimal one.",
    UnknownBoolean:
      "{$cell} on {$rows} is neither true nor false; {$agreeing} true and {$falseCount} false. Only you know which this is.",
    DayFirst: "{$dates} only be day first (as 13/04), and none can only be month first.",
    MonthFirst: "{$dates} only be month first (as 04/13), and none can only be day first.",
    AmbiguousDate:
      "{$cell} is {$monthFirst} with the month first or {$dayFirst} with the day first, and no other date in this column says which.",
    DiscontinuedImplicit:
      "The row is discontinued on {$date} and says nothing about Active, which means true; a discontinued item is not active. Either it is not active, or it has no discontinued date.",
    DiscontinuedActive:
      "The row is discontinued on {$date} and active; a discontinued item is not active. Either it is not active, or it has no discontinued date.",
    PreferredChoice: "{$count} vendors are marked preferred ({$names}); an item has at most one.",
    MonthFirstLabel: "{$date} (month first)",
    DayFirstLabel: "{$date} (day first)",
    NotActive: "Not active",
    NoDiscontinuedDate: "No discontinued date",
    PreferredLabel: "{$name} preferred",
    NameFirstWords:
      'Name is empty on row {$row}; its description says "{$description}", and the name is its first words.',
    NameFromDescription:
      'Name is empty on row {$row}; its description says "{$description}", and every word of the name is in it.',
    NameOtherWords:
      'Name is empty on row {$row}; its description says "{$description}", and the name uses words that are not in it.',
    CategoryNoPeers:
      '"{$written}" on row {$row} is not one of the {$count} categories, and no other row\'s name starts with the same word.',
    CategoryPeers:
      '.input {$agree :integer useGrouping=never}\n.match $agree\none {{"{$written}" on row {$row} is not one of the {$count} categories; {$agree} of {$peers} whose name starts with "{$first}" says {$to}.}}\n* {{"{$written}" on row {$row} is not one of the {$count} categories; {$agree} of {$peers} whose name starts with "{$first}" say {$to}.}}',
    ColumnEvidence: 'No heading matched {$fieldLabel}; "{$heading}" has a value on {$filled} of {$rows}.',
    ColumnExamples:
      'No heading matched {$fieldLabel}; "{$heading}" has a value on {$filled} of {$rows}, such as {$examples}.',
    Legacy: "{$text}"
  },
  es: {},
  "es-MX": {},
  parameters: {
    rows: ({ value, say }) => say(Quantity.cases.Rows.make({ count: value }), quantities),
    agreeing: ({ value, say }) => say(Quantity.cases.Agreeing.make({ count: value }), quantities),
    writing: ({ value, say }) => say(Quantity.cases.Writing.make({ count: value }), quantities),
    rivals: ({ value, say }) => say(Quantity.cases.Rivals.make({ count: value }), quantities),
    costs: ({ value, say }) => say(Quantity.cases.Costs.make({ count: value }), quantities),
    dates: ({ value, say }) => say(Quantity.cases.Dates.make({ count: value }), quantities),
    peers: ({ value, say }) => say(Quantity.cases.Peers.make({ count: value }), quantities),
    written: (given) => excerpt({ ...given, quotes: ["", ""] }),
    first: (given) => excerpt({ ...given, quotes: ["", ""] }),
    heading: (given) => excerpt({ ...given, quotes: ["", ""] }),
    name: (given) => excerpt({ ...given, quotes: ["", ""] }),
    cell: (given) => excerpt({ ...given, quotes: ['"', '"'] }),
    quotedTo: (given) => excerpt({ ...given, quotes: ['"', '"'] }),
    clippedDigits: (given) => excerpt({ ...given, quotes: ["", ""] }),
    names: (given) =>
      A.join(
        A.map(given.value, (value) => excerpt({ ...given, value, quotes: ["", ""] })),
        ", "
      ),
    examples: ({ value }) => A.join(value, ", "),
    field: ({ value }) => fieldWords[value],
    fieldLabel: ({ value }) => fieldLabels[value],
    row: ({ value }) => String(value),
    count: ({ value }) => String(value),
    filled: ({ value }) => String(value),
    falseCount: ({ value }) => String(value)
  }
} satisfies Book<typeof ProposalEvidence>

/** A proposal said for today's English Review. */
export const englishEvidence = englishWords.say(proposalEvidence)

/** Existing D1 columns hold the original English until the storage step. */
export const storedEvidence = englishEvidence

/** The catalogs used when rendering this case and its nested parameters. */
export const proposalEvidenceBooks = { proposalEvidence, quantities }
