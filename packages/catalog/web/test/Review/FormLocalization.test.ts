/**
 * How a form's supplied locale formats wrong field types and unmatched unions.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as English from "@beep/locale/English"
import * as Formatters from "@beep/locale/Formatters"
import { formIssueFormatter } from "@beep/locale/IssueWords"
import { Reader } from "@beep/locale/Reader"
import { wordsFor } from "@beep/locale/Words"

import { makeForms } from "@inventory/form/Form.runtime"

import { $I } from "../../src/internal/identity.ts"

it("says wrong field types and unmatched choices in Spanish and keeps authored messages", () => {
  const reader = Reader.make({ ...English.formatters.reader, tag: "es" })
  const words = wordsFor(Formatters.make(reader))
  const named = S.String.pipe($I.annotate("FormName", { description: "A name entered in a form" }))
  const choice = S.Union([named, S.Finite]).pipe(
    $I.annotate("FormChoice", { description: "A name or a count entered in a form" })
  )
  const form = makeForms({
    formatIssue: formIssueFormatter(words),
    say: O.none,
    issues: O.none
  }).make({
    schema: S.Struct({
      plain: S.String,
      named,
      choice,
      explainedField: named.annotate({ message: "Escribe un nombre" }),
      explainedChoice: choice.annotate({ message: "Escribe un nombre o un número" })
    }),
    submit: dual(2, (_payload: unknown, _context: { readonly values: unknown }) => Effect.void)
  })

  expect(
    form.validator["~standard"].validate({
      plain: 42,
      named: 42,
      choice: true,
      explainedField: 42,
      explainedChoice: true
    })
  ).toEqual({
    issues: [
      { path: ["plain"], message: "Se esperaba string" },
      { path: ["named"], message: "Se esperaba string" },
      { path: ["choice"], message: "Se esperaba string | number" },
      { path: ["explainedField"], message: "Escribe un nombre" },
      { path: ["explainedChoice"], message: "Escribe un nombre o un número" }
    ]
  })
})
