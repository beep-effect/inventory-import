/**
 * The bound fields as they are drawn, on the supplier fixture: what a box hands its input (`type`, `autoComplete`,
 * `required`, first needed by the Add person form, goals/forms step 3), a choice's words, and a refusal put on a
 * choice said under it. Drawn to markup on Node: the box reads its field from TanStack's context, as `form.AppField`
 * hands it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import type { AnyFieldApi } from "@tanstack/react-form"
import { FieldApi, FormApi } from "@tanstack/react-form"
import * as React from "react"
import * as ReactDOMServer from "react-dom/server"

import { Problems, makeForms } from "@inventory/form/Form"
import { ChoiceField, TextField, fieldContext } from "@inventory/form/FormHook"

import { SupplierForm, supplierAcross } from "./fixtures/Supplier.form.ts"

const supplierForm = makeForms({ say: () => O.some("Something went wrong."), issues: () => O.none() }).make({
  schema: SupplierForm,
  across: supplierAcross,
  submit: () => Effect.void
})

/** A mounted form with the two boxes the tests draw. */
const opened = () => {
  // Meta of a submit, which no box reads: given so the form is one TanStack's field context takes (`AnyFieldApi`).
  const form = new FormApi({
    ...supplierForm.options({ revision: 3, name: "Acme Foam", country: "US", leadDays: "14" }),
    onSubmitMeta: {}
  })
  form.mount()
  const name = new FieldApi({ form, name: "name" })
  name.mount()
  const country = new FieldApi({ form, name: "country" })
  country.mount()
  return { form, name, country }
}

/** One box drawn in the field it reads, as `form.AppField` draws it. */
const drawn: {
  (box: React.ReactElement): (field: AnyFieldApi) => string
  (field: AnyFieldApi, box: React.ReactElement): string
} = dual(2, (field: AnyFieldApi, box: React.ReactElement): string =>
  ReactDOMServer.renderToStaticMarkup(React.createElement(fieldContext.Provider, { value: field }, box))
)

describe("a box of text", () => {
  it("hands its input the type, the autocomplete and whether it is required", () => {
    const { name } = opened()
    const markup = drawn(
      name,
      React.createElement(TextField, { label: "Email", type: "email", autoComplete: "off", required: true })
    )
    expect(markup).toContain('type="email"')
    expect(markup).toContain('autoComplete="off"')
    expect(markup).toContain('required=""')
    expect(markup).toContain('value="Acme Foam"')
  })

  it("hands nothing it was not given", () => {
    const { name } = opened()
    const markup = drawn(name, React.createElement(TextField, { label: "Name" }))
    expect(markup).not.toContain("type=")
    expect(markup).not.toContain("autoComplete=")
    expect(markup).not.toContain("required")
  })
})

describe("a choice", () => {
  it("words each choice for the person, and shows it as itself without words", () => {
    const { country } = opened()
    const worded = drawn(
      country,
      React.createElement(ChoiceField<"US" | "CA">, {
        label: "Country",
        choices: ["US", "CA"],
        labelOf: (choice) => (choice === "US" ? "United States" : "Canada")
      })
    )
    expect(worded).toContain(
      '<option data-slot="native-select-option" class="bg-[Canvas] text-[CanvasText]" value="US"'
    )
    expect(worded).toContain(">United States</option>")
    expect(worded).toContain(">Canada</option>")
    const plain = drawn(
      country,
      React.createElement(ChoiceField<"US" | "CA">, { label: "Country", choices: ["US", "CA"] })
    )
    expect(plain).toContain(">US</option>")
  })

  it("says a refusal put on it under it, and marks it invalid", () => {
    const { form, country } = opened()
    const choice = () =>
      drawn(country, React.createElement(ChoiceField<"US" | "CA">, { label: "Country", choices: ["US", "CA"] }))
    expect(choice()).not.toContain('aria-invalid="true"')
    supplierForm.put(
      form,
      "onServer",
      Problems.make({ form: O.none(), fields: { country: "Acme Foam does not sell in Canada." } })
    )
    const markup = choice()
    expect(markup).toContain('aria-invalid="true"')
    expect(markup).toContain("Acme Foam does not sell in Canada.")
  })
})
