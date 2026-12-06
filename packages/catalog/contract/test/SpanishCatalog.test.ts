/**
 * Spanish proposal evidence and save notices as rendered for singular and plural counts.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Struct from "effect/Struct"

import * as English from "@beep/locale/English"
import * as Formatters from "@beep/locale/Formatters"
import { readerTags } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"
import { wordsFor } from "@beep/locale/Words"

import { proposalEvidence } from "@inventory/catalog-contract/Import/ProposalEvidence.catalog"
import { ReviewNotice, reviewNotices } from "@inventory/catalog-contract/Import/ReviewNotice.catalog"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"

const spanish = wordsFor(
  Formatters.make(Reader.make(Struct.assign(English.formatters.reader, { tag: readerTags.spanish })))
)
const dates = ProposalEvidence.cases

it.each([
  [
    dates.DayFirst.make({ dates: 1 }),
    "1 fecha en esta columna puede interpretarse solo con el día primero (como 13/04), y ninguna puede interpretarse solo con el mes primero."
  ],
  [
    dates.DayFirst.make({ dates: 2 }),
    "2 fechas en esta columna pueden interpretarse solo con el día primero (como 13/04), y ninguna puede interpretarse solo con el mes primero."
  ],
  [
    dates.MonthFirst.make({ dates: 1 }),
    "1 fecha en esta columna puede interpretarse solo con el mes primero (como 04/13), y ninguna puede interpretarse solo con el día primero."
  ],
  [
    dates.MonthFirst.make({ dates: 2 }),
    "2 fechas en esta columna pueden interpretarse solo con el mes primero (como 04/13), y ninguna puede interpretarse solo con el día primero."
  ]
])("renders Spanish date evidence with one modal verb for %j", (evidence, expected) => {
  expect(spanish.say(evidence, proposalEvidence)).toBe(expected)
})

it.each([
  [
    ReviewNotice.cases.Outlived.make({ count: 1, named: "fila 4" }),
    "La importación se confirmó y se volvió a abrir antes de que se guardara su decisión, por lo que esta no se envió (fila 4). La revisión muestra la importación tal como está ahora."
  ],
  [
    ReviewNotice.cases.Outlived.make({ count: 2, named: "filas 4 y 5" }),
    "La importación se confirmó y se volvió a abrir antes de que se guardaran sus decisiones, por lo que estas no se enviaron (filas 4 y 5). La revisión muestra la importación tal como está ahora."
  ]
])("renders Spanish recovery for the unsent decisions in %j", (notice, expected) => {
  expect(spanish.say(notice, reviewNotices)).toBe(expected)
})
