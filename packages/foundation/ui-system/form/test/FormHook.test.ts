/**
 * The bound fields as they are drawn, on the supplier fixture: what a box hands its input (`type`, `autoComplete`,
 * `required`), a choice's words, a refusal put on a choice
 * said under it, the form's alert with the reference of a failure on our side under its sentence, and where focus goes
 * on a refused Save and when reopening a form on its previous refusal. Drawn to markup on
 * Node: the box reads its field from TanStack's context, as `form.AppField` hands it. Node has no document, so where a
 * form is drawn is a stand-in that reads TanStack's marks in the order the boxes would be drawn, and React's flush is
 * recorded rather than run.
 *
 * @packageDocumentation
 */

import { once } from "node:events"

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertExitFailure, assertExitSuccess, assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import type * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as TestSchema from "effect/testing/TestSchema"

import type { AnyFieldApi, AnyFormApi } from "@tanstack/react-form"
import { FieldApi, FormApi } from "@tanstack/react-form"
import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { onTestFinished, vi } from "vitest"

import { boxRefOf } from "@inventory/form/Form.atoms"
import type { ErrorsHolder } from "@inventory/form/Form.rules"
import { errorSentence, plainSentence } from "@inventory/form/Form.rules"
import type { Unreadable } from "@inventory/form/Form.runtime"
import { makeForms } from "@inventory/form/Form.runtime"
import { drawnIn, focusFirstMarked } from "@inventory/form/FormFocus.browser"
import { ErrorMessage } from "@inventory/form/values/ErrorMessage.value"
import { FormSentence } from "@inventory/form/values/FormSentence.value"
import { Problems, noProblems, saidOfForm } from "@inventory/form/values/Problems.value"
import * as Input from "@inventory/ui/components/input"
import * as Select from "@inventory/ui/components/select"
import * as Switch from "@inventory/ui/components/switch"
import * as Textarea from "@inventory/ui/components/textarea"

import type { FormSubmitButtonProps } from "../src/Form.component.tsx"
import {
  FormChoiceField,
  FormLongTextField,
  FormProblem,
  FormSubmitButton,
  FormSwitchField,
  FormTextField
} from "../src/Form.component.tsx"
import { fieldContext, formContext } from "../src/Form.hook.ts"
import { $I } from "../src/internal/identity.ts"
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

class NameTaken extends S.TaggedError<NameTaken, { readonly brand: unique symbol }>($I.id("NameTaken"))(
  "NameTaken",
  { taken: S.String.annotateKey({ description: "The name another supplier uses" }) },
  { description: "The supplier name was already in use" }
) {}

class Offline extends S.TaggedError<Offline, { readonly brand: unique symbol }>($I.id("Offline"))(
  "Offline",
  {},
  { description: "The supplier could not be sent while offline" }
) {}

const forms = makeForms({
  say: () => FormSentence.makeOption({ sentence: "Something went wrong." }),
  issues: () => O.none()
})

const supplierForm = forms.make({
  schema: SupplierForm,
  across: supplierAcross,
  submit: dual(
    2,
    (
      _supplier: SupplierForm,
      { values }: { readonly values: SupplierValues }
    ): Effect.Effect<void, NameTaken | Offline> =>
      values.name === "Taken"
        ? Effect.fail(NameTaken.make({ taken: values.name }))
        : values.name === "Offline"
          ? Effect.fail(Offline.make({}))
          : Effect.void
  ),
  refused: { NameTaken: (error) => [{ path: "name", message: `${error.taken} is another supplier's name.` }] }
})

/** A mounted form with the two boxes the tests draw. */
const opened = (starting?: Partial<SupplierValues>) => {
  // Meta of a submit, which no box reads: given so the form is one TanStack's field context takes (`AnyFieldApi`).
  const form = new FormApi({
    ...supplierForm.options({ ...base, ...starting }),
    onSubmitMeta: {}
  })
  onTestFinished(form.mount())
  const name = new FieldApi({ form, name: "name" })
  onTestFinished(name.mount())
  const country = new FieldApi({ form, name: "country" })
  onTestFinished(country.mount())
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
      React.createElement(FormTextField, { label: "Email", type: "email", autoComplete: "off", required: true })
    )
    expect(markup).toContain('type="email"')
    expect(markup).toContain('autoComplete="off"')
    expect(markup).toContain('required=""')
    expect(markup).toContain('value="Acme Foam"')
  })

  it("hands a date box the browser's calendar, and an empty box what it shows", () => {
    const { name } = opened()
    const markup = drawn(
      name,
      React.createElement(FormTextField, { label: "Since", type: "date", placeholder: "Not set" })
    )
    expect(markup).toContain('type="date"')
    expect(markup).toContain('placeholder="Not set"')
  })

  it("hands nothing it was not given", () => {
    const { name } = opened()
    const markup = drawn(name, React.createElement(FormTextField, { label: "Name" }))
    expect(markup).not.toContain("type=")
    expect(markup).not.toContain("autoComplete=")
    expect(markup).not.toContain("required")
    expect(markup).not.toContain("placeholder=")
    expect(markup).not.toContain("maxLength=")
  })

  it("hands its input the most characters it takes, as a password box of the sign-in page asks (step 4)", () => {
    const { name } = opened()
    const markup = drawn(
      name,
      React.createElement(FormTextField, { label: "Password", type: "password", maxLength: 128 })
    )
    expect(markup).toContain('maxLength="128"')
  })
  it.effect(
    "draws the schema's issue beside the input and clears it on correction",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const input = vi.spyOn(Input, "Input")
      onTestFinished(() => {
        input.mockRestore()
      })
      const { form, name } = opened({ name: "" })
      const markup = () => drawn(name, React.createElement(FormTextField, { label: "Name" }))
      expect(form.state.values.name).toBe("")
      yield* Effect.promise(() => form.handleSubmit())
      const marked = markup()
      expect(marked).toContain("Name is empty. Every supplier needs a name.")
      expect(marked).toMatch(/<input\b[^>]*aria-invalid="true"/)
      const change = input.mock.lastCall?.[0].onChange
      assertDefined(change)
      Reflect.apply(change, undefined, [{ target: { value: "Acme Foam" } }])
      expect(form.state.values.name).toBe("Acme Foam")
      const corrected = markup()
      expect(corrected).not.toContain("Name is empty. Every supplier needs a name.")
      expect(corrected).not.toContain('aria-invalid="true"')
    })
  )

  it("shows the first recognizable error across a field's error slots", () => {
    const render = (first: unknown) => {
      const { form, name } = opened()
      const holder: ErrorsHolder = form
      holder.setErrorMap({
        onSubmit: { fields: { name: first } },
        onServer: { fields: { name: { message: "Second field sentence." } } }
      })
      return drawn(name, React.createElement(FormTextField, { label: "Name" }))
    }
    expect(render({ message: 42 })).toContain("Second field sentence.")
    const both = render("First field sentence.")
    expect(both).toContain("First field sentence.")
    expect(both).not.toContain("Second field sentence.")
  })
})

describe("a choice", () => {
  it("words each choice for the person, and shows it as itself without words", () => {
    const select = vi.spyOn(Select, "Select")
    onTestFinished(() => {
      select.mockRestore()
    })
    const { country } = opened()
    // A closed list draws no items: the choices are on the root as data, and the trigger shows the chosen one's words.
    const worded = drawn(
      country,
      React.createElement(FormChoiceField<SupplierValues["country"]>, {
        label: "Country",
        choices: ["US", "CA"],
        labelOf: (choice) => (choice === "US" ? "United States" : "Canada")
      })
    )
    expect(select.mock.lastCall?.[0].items).toEqual([
      { value: "US", label: "United States" },
      { value: "CA", label: "Canada" }
    ])
    expect(worded).toContain("United States")
    drawn(
      country,
      React.createElement(FormChoiceField<SupplierValues["country"]>, { label: "Country", choices: ["US", "CA"] })
    )
    expect(select.mock.lastCall?.[0].items).toEqual([
      { value: "US", label: "US" },
      { value: "CA", label: "CA" }
    ])
  })

  it("says a refusal put on it under it, and marks it invalid", () => {
    const { form, country } = opened()
    const choice = () =>
      drawn(
        country,
        React.createElement(FormChoiceField<SupplierValues["country"]>, { label: "Country", choices: ["US", "CA"] })
      )
    expect(choice()).not.toContain('aria-invalid="true"')
    supplierForm.put(form, "onServer", Problems.make({ fields: { country: "Acme Foam does not sell in Canada." } }))
    const markup = choice()
    expect(markup).toContain('aria-invalid="true"')
    expect(markup).toContain("Acme Foam does not sell in Canada.")
    // A box shows its sentence only: a refusal said beside a field never has a reference.
    expect(markup).not.toContain("Reference")
  })
})

describe("changes made through bound controls", () => {
  it("takes listed choices and keeps the previous choice when an unlisted string arrives", () => {
    const select = vi.spyOn(Select, "Select")
    onTestFinished(() => {
      select.mockRestore()
    })
    const { form, country } = opened()
    const markup = () =>
      drawn(
        country,
        React.createElement(FormChoiceField<SupplierValues["country"]>, {
          label: "Country",
          choices: ["US", "CA"],
          labelOf: (choice) => (choice === "US" ? "United States" : "Canada")
        })
      )
    markup()
    const change = select.mock.lastCall?.[0].onValueChange
    assertDefined(change)
    // The server renderer lets us read the prop. The handler reads only the value, not the change's details.
    Reflect.apply(change, undefined, ["CA"])
    expect(form.state.values.country).toBe("CA")
    const changed = markup()
    expect(select.mock.lastCall?.[0].value).toBe("CA")
    expect(changed).toContain("Canada")
    Reflect.apply(change, undefined, ["ZZ"])
    expect(form.state.values.country).toBe("CA")
    Reflect.apply(change, undefined, [null])
    expect(form.state.values.country).toBe("CA")
    const retained = markup()
    expect(select.mock.lastCall?.[0].value).toBe("CA")
    expect(retained).toContain("Canada")
  })

  it("puts a switch's boolean and a text area's multiline value into the draft", () => {
    const toggle = vi.spyOn(Switch, "Switch")
    onTestFinished(() => {
      toggle.mockRestore()
    })
    const textarea = vi.spyOn(Textarea, "Textarea")
    onTestFinished(() => {
      textarea.mockRestore()
    })
    const { form } = opened()
    const active = new FieldApi({ form, name: "active" })
    onTestFinished(active.mount())
    const closedOn = new FieldApi({ form, name: "closedOn" })
    onTestFinished(closedOn.mount())
    const activeBox = () => drawn(active, React.createElement(FormSwitchField, { label: "Active" }))
    const notesBox = () => drawn(closedOn, React.createElement(FormLongTextField, { label: "Closed on" }))
    expect(activeBox()).toContain('aria-checked="true"')
    notesBox()
    const checked = toggle.mock.lastCall?.[0].onCheckedChange
    const changed = textarea.mock.lastCall?.[0].onChange
    assertDefined(checked)
    assertDefined(changed)
    // The handler reads only the checked state, not the change's details.
    Reflect.apply(checked, undefined, [false])
    Reflect.apply(changed, undefined, [{ target: { value: "first\nsecond" } }])
    expect(form.state.values.active).toBe(false)
    expect(form.state.values.closedOn).toBe("first\nsecond")
    expect(activeBox()).toContain('aria-checked="false"')
    expect(notesBox()).toMatch(/<textarea\b[^>]*>first\nsecond<\/textarea>/)
  })
})

describe("what is wrong with the whole form", () => {
  /** The form's alert, drawn in the form it reads, as `form.AppForm` draws it. */
  const renderProblem: {
    (props: React.ComponentProps<typeof FormProblem>): (form: AnyFormApi) => string
    (form: AnyFormApi, props: React.ComponentProps<typeof FormProblem>): string
  } = dual(2, (form: AnyFormApi, props: React.ComponentProps<typeof FormProblem>): string =>
    ReactDOMServer.renderToStaticMarkup(
      React.createElement(formContext.Provider, { value: form }, React.createElement(FormProblem, props))
    )
  )

  const alerted = (problems: Problems): string => {
    const { form } = opened()
    supplierForm.put(form, "onSubmit", problems)
    return renderProblem(form, { title: "Not saved" })
  }

  it("uses the first recognizable raw form error, including an inherited message", () => {
    const render = (errors: { readonly first: unknown; readonly second: unknown }): string => {
      const { form } = opened()
      const holder: ErrorsHolder = form
      holder.setErrorMap({
        onSubmit: { form: errors.first, fields: {} },
        onServer: { form: errors.second, fields: {} }
      })
      return renderProblem(form, {})
    }
    const inherited = new Error()
    Object.setPrototypeOf(inherited, new Error("Inherited message."))
    expect(render({ first: { message: 42 }, second: inherited })).toContain("Inherited message.")
    const both = render({ first: "First sentence.", second: { message: "Second sentence." } })
    expect(both).toContain("First sentence.")
    expect(both).not.toContain("Second sentence.")
    expect(render({ first: { message: 42 }, second: { message: "Second sentence." } })).toContain("Second sentence.")
    expect(render({ first: "First sentence.", second: { message: 42 } })).toContain("First sentence.")
    expect(render({ first: { message: 42 }, second: {} })).toBe("")
  })

  it("describes each way TanStack can give a raw error", () => {
    const [text, message] = ErrorMessage.from.members
    expect(S.resolveAnnotationsKey(text)?.description).toBe("An error given directly as text")
    expect(S.resolveAnnotationsKey(message)?.description).toBe("An error that carries its text in a message property")
  })

  it.effect(
    "normalizes recognizable errors to their exact text and encodes them as plain text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const inherited = new Error()
      Object.setPrototypeOf(inherited, new Error("Inherited message."))
      assertSome(errorSentence("Plain message."), "Plain message.")
      assertSome(errorSentence({ message: "Own message." }), "Own message.")
      assertSome(errorSentence(inherited), "Inherited message.")
      assertNone(errorSentence({ message: 42 }))
      yield* new TestSchema.Asserts(ErrorMessage).encoding().succeedEffect("Plain message.")
    })
  )

  it("generates valid raw errors and normalized messages", () => {
    new TestSchema.Asserts(ErrorMessage.from).arbitrary().verifyGeneration({ seed: 1 })
    new TestSchema.Asserts(ErrorMessage).arbitrary().verifyGeneration({ seed: 1 })
  })

  it("draws a failure on our side with its reference on a line of its own under the sentence", () => {
    const markup = alerted(
      Problems.make({
        form: FormSentence.makeOption({
          sentence: "It may not have gone through.",
          reference: O.some("7c6fb59b0e2d4a1f9c3b5d7e8f0a1b2c")
        })
      })
    )
    expect(markup).toContain("Not saved")
    expect(markup).toContain("It may not have gone through.")
    expect(markup).toContain(
      'It may not have gone through.<span class="block">Reference <span class="font-mono">7c6fb59b0e2d4a1f9c3b5d7e8f0a1b2c</span></span>'
    )
  })

  it("draws a refusal of the form as its sentence alone", () => {
    const markup = alerted(saidOfForm("Reload the page and try again."))
    expect(markup).toContain("Reload the page and try again.")
    expect(markup).not.toContain("Reference")
  })

  it("draws nothing when nothing is wrong with the form", () => {
    expect(alerted(noProblems)).toBe("")
  })

  it("draws the sentence alone as a line under the boxes when given no title, its reference under it", () => {
    const { form } = opened()
    supplierForm.put(
      form,
      "onSubmit",
      Problems.make({
        form: FormSentence.makeOption({ sentence: "Invalid email or password", reference: O.some("7c6f") })
      })
    )
    const markup = renderProblem(form, {})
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
  const button = (options: {
    readonly form: AnyFormApi
    readonly waiting?: boolean
    readonly spinner?: boolean
  }): string => {
    const { form, ...props } = options
    const drawn: FormSubmitButtonProps = { ...props, children: "Sign in" }
    return ReactDOMServer.renderToStaticMarkup(
      React.createElement(formContext.Provider, { value: form }, React.createElement(FormSubmitButton, drawn))
    )
  }

  const disabledAttribute = /<button\b[^>]*\sdisabled=""/

  it("says what it does, and disables while waiting without drawing an unrequested spinner", () => {
    const { form } = opened()
    expect(button({ form, waiting: false })).toContain("Sign in")
    expect(button({ form, waiting: false })).not.toMatch(disabledAttribute)
    const waiting = button({ form, waiting: true })
    expect(waiting).toMatch(disabledAttribute)
    expect(waiting).not.toContain('role="status"')
  })

  it.effect(
    "disables during TanStack submission and re-enables after it completes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const entered = yield* Deferred.make<void>()
      const release = yield* Deferred.make<void>()
      const gate = new EventTarget()
      const waitForRelease: () => ReturnType<typeof once> = () => {
        queueMicrotask(() => Deferred.doneUnsafe(entered, Effect.void))
        return once(gate, "release")
      }
      const form = new FormApi({
        ...supplierForm.options(base),
        onSubmitMeta: {},
        onSubmit: waitForRelease
      })
      yield* mount(() => form.mount())
      yield* Effect.addFinalizer(() => Effect.sync(() => gate.dispatchEvent(new Event("release"))))
      yield* Deferred.await(release).pipe(
        Effect.tap(() => Effect.sync(() => gate.dispatchEvent(new Event("release")))),
        Effect.forkChild
      )
      const submitting = yield* Effect.promise(() => form.handleSubmit()).pipe(Effect.forkChild)
      yield* Deferred.await(entered)
      expect(button({ form, waiting: false })).toMatch(disabledAttribute)
      yield* Deferred.succeed(release, undefined)
      yield* Fiber.join(submitting)
      expect(button({ form, waiting: false })).not.toMatch(disabledAttribute)
    })
  )

  it.effect(
    "disables while the submit atom is writing after TanStack has returned",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const entered = yield* Deferred.make<void>()
      const release = yield* Deferred.make<void>()
      const definition = forms.make({
        schema: SupplierForm,
        submit: dual(2, (_supplier: SupplierForm, _context: { readonly values: SupplierValues }) =>
          Deferred.succeed(entered, undefined).pipe(Effect.andThen(Deferred.await(release)))
        )
      })
      const registry = yield* Effect.acquireRelease(
        Effect.sync(() => AtomRegistry.make()),
        (registry) => Effect.sync(() => registry.dispose())
      )
      const form = new FormApi({
        ...definition.options(base),
        onSubmitMeta: {},
        ...definition.saving((submission) => registry.set(definition.submitOf(form), submission))
      })
      yield* AtomRegistry.mount(registry, definition.submitOf(form))
      yield* mount(() => form.mount())

      yield* Effect.promise(() => form.handleSubmit())
      yield* Deferred.await(entered)
      expect(form.state.isSubmitting).toBe(false)
      expect(button({ form, waiting: registry.get(definition.submitOf(form)).waiting })).toMatch(disabledAttribute)

      yield* Deferred.succeed(release, undefined)
      yield* Effect.orDie(AtomRegistry.getResult(registry, definition.submitOf(form), { suspendOnWaiting: true }))
      expect(button({ form, waiting: registry.get(definition.submitOf(form)).waiting })).not.toMatch(disabledAttribute)
    })
  )

  it("draws the kit's spinner before its words for a wait that is the person's own press", () => {
    const { form } = opened()
    const markup = button({ form, waiting: true, spinner: true })
    expect(markup).toMatch(/role="status".*Sign in/)
  })
})

const mount = (open: () => () => void): Effect.Effect<void, never, Scope.Scope> =>
  Effect.acquireRelease(Effect.sync(open), (release) => Effect.sync(release))

interface Drawn {
  readonly form: AnyFormApi
  readonly registry: AtomRegistry.AtomRegistry
}

/**
 * A form a Save is pressed on, drawn with its boxes in `order` (the order on screen, not the schema's), in a registry
 * whose submit atom is mounted, as a screen mounts it. Where it is drawn is a stand-in: its first marked box is the
 * first in `order` TanStack holds a problem for, and focusing it is written down.
 */
const drawnForm = Effect.fn("drawnForm")(function* (drawing: {
  readonly values: SupplierValues
  // literal-case: names of the supplier form fields
  readonly order: ReadonlyArray<"name" | "leadDays">
}): Effect.fn.Return<Drawn, never, Scope.Scope> {
  happened.steps.length = 0
  const registry = yield* Effect.acquireRelease(
    Effect.sync(() => AtomRegistry.make()),
    (registry) => Effect.sync(() => registry.dispose())
  )
  const form = new FormApi({
    ...supplierForm.options(drawing.values),
    onSubmitMeta: {},
    ...supplierForm.saving((submission) => registry.set(supplierForm.submitOf(form), submission))
  })
  yield* AtomRegistry.mount(registry, supplierForm.submitOf(form))
  yield* mount(() => form.mount())
  yield* Effect.forEach(drawing.order, (name) => mount(() => new FieldApi({ form, name }).mount()), {
    concurrency: 1,
    discard: true
  })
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
})

/** Presses a valid Save and returns the submit atom's settled answer. */
const pressed = Effect.fnUntraced(function* ({
  form,
  registry
}: Drawn): Effect.fn.Return<Exit.Exit<void, NameTaken | Offline | Unreadable>> {
  yield* Effect.promise(() => form.handleSubmit())
  return yield* Effect.exit(AtomRegistry.getResult(registry, supplierForm.submitOf(form), { suspendOnWaiting: true }))
})

const base = { revision: 3, name: "Acme Foam", country: "US", leadDays: "14" } as const

/** The supplier with `changed`, drawn with the lead time above the name. */
const leadTimeFirst = (changed: Partial<SupplierValues>) =>
  drawnForm({ values: supplierForm.blank({ ...base, ...changed }), order: ["leadDays", "name"] })

describe("focus on a refused Save", () => {
  it.effect(
    "goes to the first marked box as the boxes are drawn, once the marks are drawn",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // The schema holds the name before the lead time; on this screen the lead time is drawn first.
      const drawing = yield* leadTimeFirst({ name: "", leadDays: "1.5" })
      yield* Effect.promise(() => drawing.form.handleSubmit())
      expect(happened.steps).toEqual(["drawn", "looked", "focused leadDays"])
    })
  )

  it.effect(
    "goes to the box a server's refusal is put on, once the refusal is drawn",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const drawing = yield* leadTimeFirst({ name: "Taken" })
      const exit = yield* pressed(drawing)
      assertExitFailure(exit, Cause.fail(NameTaken.make({ taken: "Taken" })))
      const { form } = drawing
      expect(form.getFieldMeta("name")?.errorMap.onServer).toBe("Taken is another supplier's name.")
      expect(happened.steps).toEqual(["drawn", "looked", "focused name"])
    })
  )

  it.effect(
    "stays where it is when the refusal is said only of the form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const drawing = yield* leadTimeFirst({ name: "Offline" })
      const exit = yield* pressed(drawing)
      assertExitFailure(exit, Cause.fail(Offline.make({})))
      const { form } = drawing
      expect(form.state.errorMap.onServer).toEqual(plainSentence("Something went wrong."))
      expect(happened.steps).toEqual(["drawn", "looked"])
    })
  )

  it.effect(
    "moves nothing on a Save that goes through",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const drawing = yield* leadTimeFirst({})
      const exit = yield* pressed(drawing)
      assertExitSuccess(exit, undefined)
      expect(happened.steps).toEqual([])
    })
  )
})

/** The supplier opened on a refusal, its boxes drawn lead time first, as `useForm` opens it on "Edit again". */
const openedOnRefusal = Effect.fn("openedOnRefusal")(function* (
  problems: Problems
): Effect.fn.Return<AnyFormApi, never, Scope.Scope> {
  happened.steps.length = 0
  const form = new FormApi({
    ...supplierForm.options(base),
    listeners: supplierForm.opening(problems),
    onSubmitMeta: {}
  })
  // literal-case: names of the supplier form fields
  const order = ["leadDays", "name"] as const
  // The boxes are registered before the form mounts, as React draws a form's boxes before it mounts the form.
  // This child scope closes after the fields, even though the form mounts after them.
  const scope = yield* Effect.scope
  const formScope = yield* Scope.fork(scope)
  yield* Effect.forEach(order, (name) => mount(() => new FieldApi({ form, name }).mount()), {
    concurrency: 1,
    discard: true
  })
  drawnIn(form, () => {
    happened.steps.push("looked")
    return O.map(
      A.findFirst(order, (name) =>
        O.exists(O.fromUndefinedOr(form.getFieldMeta(name)), (meta) => A.isReadonlyArrayNonEmpty(meta.errors))
      ),
      (name) => ({ focus: () => happened.steps.push(`focused ${name}`) })
    )
  })
  yield* mount(() => form.mount()).pipe(Scope.provide(formScope))
  return form
})

/** The end of the commit a form mounts in: the microtask its focus waits for. */
const commitEnded = Effect.callback<void>((resume) => queueMicrotask(() => resume(Effect.void)))

describe("focus on a form opened on a refusal", () => {
  it.effect(
    "goes to the first box the refusal marks, once the commit the form mounts in has ended",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const form = yield* openedOnRefusal(Problems.make({ fields: { name: "Taken is another supplier's name." } }))
      expect(form.getFieldMeta("name")?.errorMap.onServer).toBe("Taken is another supplier's name.")
      // Nothing moves inside the commit: React cannot draw the marks there.
      expect(happened.steps).toEqual([])
      yield* commitEnded
      expect(happened.steps).toEqual(["drawn", "looked", "focused name"])
    })
  )

  it.effect(
    "moves nothing when the refusal is said only of the form, or there is none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      yield* openedOnRefusal(saidOfForm("Reload the page and try again."))
      yield* commitEnded
      expect(happened.steps).toEqual([])
      yield* openedOnRefusal(noProblems)
      yield* commitEnded
      expect(happened.steps).toEqual([])
    })
  )
})

describe("the ref every bound box of a form is given", () => {
  it("is one function for each form, kept across draws, and says nothing for a box drawn in no form", () => {
    const registry = AtomRegistry.make()
    const form = {}
    const other = {}
    const refOf = (one: object) => registry.get(boxRefOf(Eq.byReferenceUnsafe(one))).ref
    // One atom and one function for the form, so React is handed the same ref on every draw.
    expect(boxRefOf(Eq.byReferenceUnsafe(form))).toBe(boxRefOf(Eq.byReferenceUnsafe(form)))
    expect(refOf(form)).toBe(refOf(form))
    expect(refOf(other)).not.toBe(refOf(form))

    happened.steps.length = 0
    // A box drawn outside a form, and a box unmounted (React hands null), say nothing: focus has nowhere to go. Where
    // a box drawn in a form sends focus needs a document, which Node has not: it is seen on screen.
    refOf(form)({ form: null })
    refOf(form)(null)
    focusFirstMarked(form)
    expect(happened.steps).toEqual(["drawn"])
    happened.steps.length = 0
  })
})
