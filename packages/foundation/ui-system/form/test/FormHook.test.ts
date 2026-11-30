/**
 * The bound fields as they are drawn, on the supplier fixture: what a box hands its input (`type`, `autoComplete`,
 * `required`, first needed by the Add person form, goals/forms step 3), a choice's words, a refusal put on a choice
 * said under it, the form's alert with the reference of a failure on our side under its sentence, and where focus goes
 * on a refused Save and on a form opened on a refusal (the item editor's "Edit again", step 6). Drawn to markup on
 * Node: the box reads its field from TanStack's context, as `form.AppField` hands it. Node has no document, so where a
 * form is drawn is a stand-in that reads TanStack's marks in the order the boxes would be drawn, and React's flush is
 * recorded rather than run.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { AnyFieldApi } from "@tanstack/react-form"
import { FieldApi, FormApi } from "@tanstack/react-form"
import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { vi } from "vitest"

import { FormSentence, Problems, plainSentence } from "@inventory/form/Form"
import {
  ChoiceField,
  FormProblem,
  SubmitButton,
  TextField,
  drawnIn,
  fieldContext,
  formContext,
  makeForms
} from "@inventory/form/FormHook"

import type { SupplierValues } from "./fixtures/Supplier.form.ts"
import { SupplierForm, supplierAcross } from "./fixtures/Supplier.form.ts"

/** What happened on a Save, in order: React's flush of what the form holds, then each box looked for and focused. */
const happened = vi.hoisted(() => ({ steps: Array<string>() }))

vi.mock("react-dom", () => ({
  flushSync: <R>(draw: () => R): R => {
    happened.steps.push("drawn")
    return draw()
  }
}))

class NameTaken extends S.TaggedError<NameTaken, { readonly brand: unique symbol }>()("NameTaken", {
  taken: S.String
}) {}

class Offline extends S.TaggedError<Offline, { readonly brand: unique symbol }>()("Offline", {}) {}

const supplierForm = makeForms({
  say: () => O.some(plainSentence("Something went wrong.")),
  issues: () => O.none()
}).make({
  schema: SupplierForm,
  across: supplierAcross,
  submit: (_supplier, { values }): Effect.Effect<void, NameTaken | Offline> =>
    values.name === "Taken"
      ? Effect.fail(NameTaken.make({ taken: values.name }))
      : values.name === "Offline"
        ? Effect.fail(Offline.make({}))
        : Effect.void,
  refused: { NameTaken: (error) => [{ path: "name", message: `${error.taken} is another supplier's name.` }] }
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

  it("hands a date box the browser's calendar, and an empty box what it shows", () => {
    const { name } = opened()
    const markup = drawn(name, React.createElement(TextField, { label: "Since", type: "date", placeholder: "Not set" }))
    expect(markup).toContain('type="date"')
    expect(markup).toContain('placeholder="Not set"')
  })

  it("hands nothing it was not given", () => {
    const { name } = opened()
    const markup = drawn(name, React.createElement(TextField, { label: "Name" }))
    expect(markup).not.toContain("type=")
    expect(markup).not.toContain("autoComplete=")
    expect(markup).not.toContain("required")
    expect(markup).not.toContain("placeholder=")
    expect(markup).not.toContain("maxLength=")
  })

  it("hands its input the most characters it takes, as a password box of the sign-in page asks (step 4)", () => {
    const { name } = opened()
    const markup = drawn(name, React.createElement(TextField, { label: "Password", type: "password", maxLength: 128 }))
    expect(markup).toContain('maxLength="128"')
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

  it("draws the sentence alone as a line under the boxes when given no title, its reference under it", () => {
    const { form } = opened()
    supplierForm.put(
      form,
      "onSubmit",
      Problems.make({
        form: O.some(FormSentence.make({ sentence: "Invalid email or password", reference: O.some("7c6f") })),
        fields: {}
      })
    )
    const markup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(formContext.Provider, { value: form }, React.createElement(FormProblem, {}))
    )
    expect(markup).toContain('role="alert"')
    expect(markup).toContain('data-slot="field-error"')
    expect(markup).toContain(
      'Invalid email or password<span class="block">Reference <span class="font-mono">7c6f</span></span>'
    )
    expect(markup).not.toContain('data-slot="alert-title"')
  })
})

describe("the form's button", () => {
  /** The button, drawn in the form it reads. */
  const button = (props: { readonly waiting?: boolean; readonly spinner?: boolean }): string => {
    const { form } = opened()
    return ReactDOMServer.renderToStaticMarkup(
      React.createElement(
        formContext.Provider,
        { value: form },
        React.createElement(SubmitButton, { ...props, children: "Sign in" })
      )
    )
  }

  it("says what it does, and draws no spinner unless asked", () => {
    expect(button({})).toContain("Sign in")
    expect(button({ waiting: true })).toContain("disabled")
    expect(button({ waiting: true })).not.toContain('role="status"')
  })

  it("draws the kit's spinner before its words for a wait that is the person's own press", () => {
    const markup = button({ waiting: true, spinner: true })
    expect(markup).toMatch(/role="status".*Sign in/)
  })
})

/**
 * A form a Save is pressed on, drawn with its boxes in `order` (the order on screen, not the schema's), in a registry
 * whose submit atom is mounted, as a screen mounts it. Where it is drawn is a stand-in: its first marked box is the
 * first in `order` TanStack holds a problem for, and focusing it is written down.
 */
const drawnForm = (drawing: {
  readonly values: SupplierValues
  readonly order: ReadonlyArray<"name" | "leadDays">
}) => {
  happened.steps.length = 0
  const registry = AtomRegistry.make()
  registry.mount(supplierForm.submit)
  const form = new FormApi({
    ...supplierForm.options(drawing.values),
    ...supplierForm.saving((submission) => registry.set(supplierForm.submit, submission))
  })
  form.mount()
  A.forEach(drawing.order, (name) => new FieldApi({ form, name }).mount())
  drawnIn(form, () => {
    happened.steps.push("looked")
    return O.map(
      A.findFirst(drawing.order, (name) =>
        O.exists(O.fromUndefinedOr(form.getFieldMeta(name)), (meta) => A.isReadonlyArrayNonEmpty(meta.errors))
      ),
      (name) => ({ focus: () => happened.steps.push(`focused ${name}`) })
    )
  })
  return { form, registry }
}

type Drawn = ReturnType<typeof drawnForm>

/** Presses Save, and waits for the submit's answer when the form's own check let it run. */
const pressed = Effect.fn("pressed")(function* (drawn: Drawn): Effect.fn.Return<Drawn> {
  yield* Effect.promise(() => drawn.form.handleSubmit())
  if (!AsyncResult.isInitial(drawn.registry.get(supplierForm.submit))) {
    yield* Effect.exit(AtomRegistry.getResult(drawn.registry, supplierForm.submit, { suspendOnWaiting: true }))
  }
  return drawn
})

const base = { revision: 3, name: "Acme Foam", country: "US", leadDays: "14" } as const

/** The supplier with `changed`, drawn with the lead time above the name. */
const leadTimeFirst = (changed: Partial<SupplierValues>): Drawn =>
  drawnForm({ values: supplierForm.blank({ ...base, ...changed }), order: ["leadDays", "name"] })

describe("focus on a refused Save", () => {
  it.effect(
    "goes to the first marked box as the boxes are drawn, once the marks are drawn",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      // The schema holds the name before the lead time; on this screen the lead time is drawn first.
      yield* pressed(leadTimeFirst({ name: "", leadDays: "1.5" }))
      expect(happened.steps).toEqual(["drawn", "looked", "focused leadDays"])
    })
  )

  it.effect(
    "goes to the box a server's refusal is put on, once the refusal is drawn",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { form } = yield* pressed(leadTimeFirst({ name: "Taken" }))
      expect(form.getFieldMeta("name")?.errorMap.onSubmit).toBe("Taken is another supplier's name.")
      expect(happened.steps).toEqual(["drawn", "looked", "focused name"])
    })
  )

  it.effect(
    "stays where it is when the refusal is said only of the form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { form } = yield* pressed(leadTimeFirst({ name: "Offline" }))
      expect(form.state.errorMap.onSubmit).toEqual(plainSentence("Something went wrong."))
      expect(happened.steps).toEqual(["drawn", "looked"])
    })
  )

  it.effect(
    "moves nothing on a Save that goes through",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* pressed(leadTimeFirst({}))
      expect(happened.steps).toEqual([])
    })
  )
})

/** The supplier opened on a refusal, its boxes drawn lead time first, as `useForm` opens it on "Edit again". */
const openedOnRefusal = (problems: Problems) => {
  happened.steps.length = 0
  const form = new FormApi({ ...supplierForm.options(base), listeners: supplierForm.opening(problems) })
  const order = ["leadDays", "name"] as const
  // The boxes are registered before the form mounts, as React draws a form's boxes before it mounts the form.
  A.forEach(order, (name) => new FieldApi({ form, name }).mount())
  drawnIn(form, () => {
    happened.steps.push("looked")
    return O.map(
      A.findFirst(order, (name) =>
        O.exists(O.fromUndefinedOr(form.getFieldMeta(name)), (meta) => A.isReadonlyArrayNonEmpty(meta.errors))
      ),
      (name) => ({ focus: () => happened.steps.push(`focused ${name}`) })
    )
  })
  form.mount()
  return form
}

/** The end of the commit a form mounts in: the microtask its focus waits for. */
const commitEnded = Effect.callback<void>((resume) => queueMicrotask(() => resume(Effect.void)))

describe("focus on a form opened on a refusal", () => {
  it.effect(
    "goes to the first box the refusal marks, once the commit the form mounts in has ended",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const form = openedOnRefusal(
        Problems.make({ form: O.none(), fields: { name: "Taken is another supplier's name." } })
      )
      expect(form.getFieldMeta("name")?.errorMap.onServer).toBe("Taken is another supplier's name.")
      // Nothing moves inside the commit: React cannot draw the marks there.
      expect(happened.steps).toEqual([])
      yield* commitEnded
      expect(happened.steps).toEqual(["drawn", "looked", "focused name"])
    })
  )

  it.effect(
    "moves nothing when the refusal is said only of the form, or there is none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      openedOnRefusal(Problems.make({ form: O.some(plainSentence("Reload the page and try again.")), fields: {} }))
      yield* commitEnded
      expect(happened.steps).toEqual([])
      openedOnRefusal(Problems.make({ form: O.none(), fields: {} }))
      yield* commitEnded
      expect(happened.steps).toEqual([])
    })
  )
})
