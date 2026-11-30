/**
 * The bound fields as they are drawn, on the supplier fixture: what a box hands its input (`type`, `autoComplete`,
 * `required`, first needed by the Add person form, goals/forms step 3), a choice's words, a refusal put on a choice
 * said under it, and the form's alert with the reference of a failure on our side under its sentence. Drawn to markup on Node: the box reads its field from TanStack's context, as `form.AppField`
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

import { FormSentence, Problems, makeForms, plainSentence } from "@inventory/form/Form"
import { ChoiceField, FormProblem, TextField, fieldContext, formContext } from "@inventory/form/FormHook"

import { SupplierForm, supplierAcross } from "./fixtures/Supplier.form.ts"

const supplierForm = makeForms({
  say: () => O.some(plainSentence("Something went wrong.")),
  issues: () => O.none()
}).make({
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
    // A box shows its sentence only: a refusal said beside a field never has a reference.
    expect(markup).not.toContain("Reference")
  })
})

describe("what is wrong with the whole form", () => {
  /** The form's alert, drawn in the form it reads, as `form.AppForm` draws it. */
  const alerted = (problems: Problems): string => {
    const { form } = opened()
    supplierForm.put(form, "onSubmit", problems)
    return ReactDOMServer.renderToStaticMarkup(
      React.createElement(
        formContext.Provider,
        { value: form },
        React.createElement(FormProblem, { title: "Not saved" })
      )
    )
  }

  it("draws a failure on our side with its reference on a line of its own under the sentence", () => {
    const markup = alerted(
      Problems.make({
        form: O.some(
          FormSentence.make({
            sentence: "It may not have gone through.",
            reference: O.some("7c6fb59b0e2d4a1f9c3b5d7e8f0a1b2c")
          })
        ),
        fields: {}
      })
    )
    expect(markup).toContain("Not saved")
    expect(markup).toContain("It may not have gone through.")
    expect(markup).toContain(
      'It may not have gone through.<span class="block">Reference <span class="font-mono">7c6fb59b0e2d4a1f9c3b5d7e8f0a1b2c</span></span>'
    )
  })

  it("draws a refusal of the form as its sentence alone", () => {
    const markup = alerted(Problems.make({ form: O.some(plainSentence("Reload the page and try again.")), fields: {} }))
    expect(markup).toContain("Reload the page and try again.")
    expect(markup).not.toContain("Reference")
  })

  it("draws nothing when nothing is wrong with the form", () => {
    expect(alerted(Problems.make({ form: O.none(), fields: {} }))).toBe("")
  })
})
