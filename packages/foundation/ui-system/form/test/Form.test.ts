/**
 * The layer's tests, on the supplier fixture: a form opens from its schema, reads every problem at once, is validated
 * by TanStack Form on its house rule, and puts a refusal back on the box it is about. The item editor's own tests
 * (parity with `readItemForm`, the item's sentences) move with the catalog's form (goals/forms, step 6).
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertFailure, assertSome, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { FieldApi, FormApi } from "@tanstack/react-form"

import {
  FormSentence,
  Problems,
  boxPath,
  formState,
  hasProblems,
  makeForms,
  noProblems,
  plainSentence,
  problemsOf,
  saidOfForm
} from "@inventory/form/Form"

import type { SupplierValues } from "./fixtures/Supplier.form.ts"
import { Supplier, SupplierForm, supplierAcross } from "./fixtures/Supplier.form.ts"

class NameTaken extends S.TaggedError<NameTaken, { readonly brand: unique symbol }>()("NameTaken", {
  taken: S.String
}) {}

class BadRequest extends S.TaggedError<BadRequest, { readonly brand: unique symbol }>()("BadRequest", {
  issues: S.Array(S.Struct({ path: S.Array(S.String), message: S.String }))
}) {}

class Offline extends S.TaggedError<Offline, { readonly brand: unique symbol }>()("Offline", {}) {}

/** A failure on our side: the app's words give it a reference. */
class Down extends S.TaggedError<Down, { readonly brand: unique symbol }>()("Down", { reference: S.String }) {}

const downSaid = "It may not have gone through. Reload the page to see what is stored."
const downReference = "7c6fb59b0e2d4a1f9c3b5d7e8f0a1b2c"

const forms = makeForms({
  say: (cause) =>
    cause.pipe(
      Cause.findErrorOption,
      O.match({
        onSome: (error) =>
          S.is(Down)(error)
            ? { sentence: downSaid, reference: O.some(error.reference) }
            : plainSentence(S.is(Offline)(error) ? "You are offline. Nothing was saved." : "Something went wrong."),
        onNone: () =>
          cause.pipe(
            Cause.findDefect,
            Result.match({
              onFailure: () => "Something went wrong.",
              onSuccess: (defect) => (P.isString(defect) ? `Something went wrong: ${defect}.` : "Something went wrong.")
            }),
            plainSentence
          )
      }),
      O.some
    ),
  issues: (error) => (S.is(BadRequest)(error) ? O.some(error.issues) : O.none())
})

const sent: Array<string> = []

const supplierForm = forms.make({
  schema: SupplierForm,
  across: supplierAcross,
  submit: (supplier, { values }): Effect.Effect<string, NameTaken | BadRequest | Offline | Down> =>
    values.name === "Taken"
      ? Effect.fail(NameTaken.make({ taken: values.name }))
      : values.name === "Long"
        ? Effect.fail(BadRequest.make({ issues: [{ path: ["closedOn"], message: "Write the closed date again." }] }))
        : values.name === "Offline"
          ? Effect.fail(Offline.make({}))
          : values.name === "Down"
            ? Effect.fail(Down.make({ reference: downReference }))
            : Effect.sync(() => {
                const said = `${supplier.name}: ${supplier.leadDays} days, ${supplier.standing}, at revision ${supplier.revision}`
                sent.push(said)
                return said
              }),
  refused: { NameTaken: (error) => [{ path: "name", message: `${error.taken} is another supplier's name.` }] }
})

const base = { revision: 3, name: "Acme Foam", country: "US", leadDays: "14" } as const

const good = supplierForm.blank(base)
const bad = supplierForm.blank({ ...base, name: "", leadDays: "1.5", closedOn: "03/04/2026" })

const badSaid = {
  name: "Name is empty. Every supplier needs a name.",
  leadDays: "Lead time is not a whole number of days. Write it as digits, for example 14.",
  closedOn: "Closed on is not a date. Write it as year, month and day: 2026-03-04.",
  active: "A closed supplier cannot be active. Switch Active off, or clear the closed date."
}

describe("a form opens from its schema", () => {
  it("fills every blank from the constructor defaults", () => {
    expect(good).toEqual({ ...base, active: true, closedOn: "" })
  })

  it("must be given every field that has no blank of its own: leaving one out does not compile", () => {
    // Never run: the type-checker reads it. The line below fails the package's check if it starts to compile.
    const withoutACountry = () =>
      // @ts-expect-error `country` has no blank.
      supplierForm.blank({ revision: 3 })
    expect(withoutACountry).toBeTypeOf("function")
  })
})

describe("what was typed, read", () => {
  it("says every problem at once, the rule across two fields with the fields' own", () => {
    assertFailure(supplierForm.read(bad), Problems.make({ form: O.none(), fields: badSaid }))
  })

  it("says a rule across two fields when each field reads on its own", () => {
    assertFailure(
      supplierForm.read(supplierForm.blank({ ...base, closedOn: "2026-03-04" })),
      Problems.make({ form: O.none(), fields: { active: badSaid.active } })
    )
  })

  it("reads boxes with nothing wrong into the record that is sent", () => {
    assertSuccess(
      supplierForm.read(good),
      Supplier.make({
        revision: 3,
        name: "Acme Foam",
        country: "US",
        leadDays: 14,
        standing: "active",
        closedOn: O.none()
      })
    )
    assertSuccess(
      supplierForm.read(supplierForm.blank({ ...base, active: false, closedOn: "2026-03-04" })),
      Supplier.make({
        revision: 3,
        name: "Acme Foam",
        country: "US",
        leadDays: 14,
        standing: "closed",
        closedOn: O.some("2026-03-04")
      })
    )
  })
})

describe("the definition as a Standard Schema", () => {
  const validate = supplierForm.validator["~standard"].validate

  it("gives the record when nothing is wrong", () => {
    expect(validate(good)).toEqual({
      value: Supplier.make({
        revision: 3,
        name: "Acme Foam",
        country: "US",
        leadDays: 14,
        standing: "active",
        closedOn: O.none()
      })
    })
  })

  it("gives every issue by its path, the rule across two fields as one more", () => {
    expect(validate(bad)).toMatchObject({
      issues: [
        { path: ["name"], message: badSaid.name },
        { path: ["leadDays"], message: badSaid.leadDays },
        { path: ["closedOn"], message: badSaid.closedOn },
        { path: ["active"], message: badSaid.active }
      ]
    })
  })

  it("reads no rule from values that are not the form's shape", () => {
    const validated = validate(42)
    assertTrue(P.hasProperty(validated, "issues") && A.isArray(validated.issues))
    expect(validated.issues.length).toBe(1)
  })
})

describe("issues as problems", () => {
  it("names a box as TanStack Form does", () => {
    expect(boxPath(["vendors", 0, "name"])).toBe("vendors[0].name")
    expect(boxPath([{ key: "vendors" }, { key: 1 }])).toBe("vendors[1]")
    expect(boxPath([])).toBe("")
  })

  it("keeps the first sentence of each box, and the first of no box as the form's", () => {
    const problems = problemsOf([
      { message: "Reload the page." },
      { path: ["name"], message: "Shorten the name." },
      { path: ["name"], message: "Name is taken." },
      { path: [], message: "Try again." }
    ])
    expect(problems).toEqual(
      Problems.make({ form: O.some(plainSentence("Reload the page.")), fields: { name: "Shorten the name." } })
    )
    expect(hasProblems(problems)).toBe(true)
    expect(hasProblems(saidOfForm("Try again."))).toBe(true)
    expect(hasProblems(noProblems)).toBe(false)
  })
})

/** A form as a screen holds it: mounted, with the submit atom mounted in a registry and two of its boxes on screen. */
const mounted = (values: SupplierValues) => {
  const registry = AtomRegistry.make()
  registry.mount(supplierForm.submit)
  const form = new FormApi({
    ...supplierForm.options(values),
    onSubmit: supplierForm.onSubmit((submission) => registry.set(supplierForm.submit, submission))
  })
  form.mount()
  // The boxes on screen: a refusal is put on a box the form has, as a rendered `form.Field` registers it.
  new FieldApi({ form, name: "name" }).mount()
  new FieldApi({ form, name: "leadDays" }).mount()
  return { form, registry }
}

type Mounted = ReturnType<typeof mounted>

const submitted = Effect.fn("submitted")(function* (values: SupplierValues): Effect.fn.Return<Mounted> {
  const opened = mounted(values)
  yield* Effect.promise(() => opened.form.handleSubmit())
  return opened
})

describe("TanStack Form with the definition as its validator", () => {
  it.effect(
    "shows nothing while the form is filled in, every problem on Save, then follows what is typed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { form } = mounted(bad)
      form.setFieldValue("leadDays", "abc")
      expect(form.state.errorMap.onDynamic).toBeUndefined()

      yield* Effect.promise(() => form.handleSubmit())
      const said = form.state.errorMap.onDynamic
      assertDefined(said)
      expect(R.keys(said).length).toBe(4)
      expect(said["leadDays"]?.[0]?.message).toBe(badSaid.leadDays)

      form.setFieldValue("leadDays", "4")
      const after = form.state.errorMap.onDynamic
      assertDefined(after)
      expect(after["leadDays"]).toBeUndefined()
      expect(R.keys(after).length).toBe(3)
    })
  )

  it.effect(
    "hands the submit the decoded record, read once from what was typed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { form, registry } = yield* submitted(good)
      const said = "Acme Foam: 14 days, active, at revision 3"
      expect(form.state.isSubmitSuccessful).toBe(true)
      expect(A.last(sent)).toEqual(O.some(said))
      const result = registry.get(supplierForm.submit)
      assertTrue(AsyncResult.isSuccess(result))
      expect(result.value).toBe(said)
    })
  )

  it.effect(
    "hands what the submit returned to the screen's onDone once it succeeded, and nothing after a refusal",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const done: Array<string> = []
      // As `useForm` does with its `onDone`: every submission written with it.
      const withDone = (values: SupplierValues) => {
        const registry = AtomRegistry.make()
        registry.mount(supplierForm.submit)
        const form = new FormApi({
          ...supplierForm.options(values),
          onSubmit: supplierForm.onSubmit((submission) =>
            registry.set(supplierForm.submit, { ...submission, onDone: (said) => done.push(said) })
          )
        })
        form.mount()
        new FieldApi({ form, name: "name" }).mount()
        return form
      }
      const saved = withDone(good)
      yield* Effect.promise(() => saved.handleSubmit())
      expect(done).toEqual(["Acme Foam: 14 days, active, at revision 3"])

      const refused = withDone(supplierForm.blank({ ...base, name: "Taken" }))
      yield* Effect.promise(() => refused.handleSubmit())
      expect(refused.getFieldMeta("name")?.errorMap.onSubmit).toBe("Taken is another supplier's name.")
      expect(done).toEqual(["Acme Foam: 14 days, active, at revision 3"])
    })
  )
})

describe("Save pressed through the definition's atom", () => {
  it.effect(
    "checks what was typed, then runs the submit, with no promise left to the screen",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { form, registry } = mounted(good)
      registry.mount(supplierForm.press)
      registry.set(supplierForm.press, form)
      yield* AtomRegistry.getResult(registry, supplierForm.press)
      expect(form.state.isSubmitSuccessful).toBe(true)
      const submitted = registry.get(supplierForm.submit)
      assertTrue(AsyncResult.isSuccess(submitted))
    })
  )

  it.effect(
    "marks every problem and runs no submit when what was typed cannot be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { form, registry } = mounted(bad)
      registry.mount(supplierForm.press)
      registry.set(supplierForm.press, form)
      yield* AtomRegistry.getResult(registry, supplierForm.press)
      const said = form.state.errorMap.onDynamic
      assertDefined(said)
      expect(R.keys(said).length).toBe(4)
      const notSubmitted = registry.get(supplierForm.submit)
      assertTrue(AsyncResult.isInitial(notSubmitted))
    })
  )
})

describe("a refusal put back on the form", () => {
  const named = (name: string) => submitted(supplierForm.blank({ ...base, name }))

  it.effect(
    "puts a failure the definition mapped on the box it named",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { form } = yield* named("Taken")
      expect(form.getFieldMeta("name")?.errorMap.onSubmit).toBe("Taken is another supplier's name.")
      expect(form.state.errorMap.onSubmit).toBeUndefined()
      expect(form.state.isSubmitting).toBe(false)
    })
  )

  it.effect(
    "says the server's issue of the form when its box is not on screen, never dropping it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { form } = yield* named("Long")
      expect(form.state.errorMap.onSubmit).toEqual(plainSentence("Write the closed date again."))
    })
  )

  it.effect(
    "says any other failure of the form, in the app's words",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { form } = yield* named("Offline")
      expect(form.state.errorMap.onSubmit).toEqual(plainSentence("You are offline. Nothing was saved."))
    })
  )

  it.effect(
    "says a failure on our side of the form with its reference, which a refusal never has",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { form } = yield* named("Down")
      expect(form.state.errorMap.onSubmit).toEqual(
        FormSentence.make({ sentence: downSaid, reference: O.some(downReference) })
      )
      expect(supplierForm.refusal(Cause.fail(Down.make({ reference: downReference })))).toEqual(
        Problems.make({
          form: O.some(FormSentence.make({ sentence: downSaid, reference: O.some(downReference) })),
          fields: {}
        })
      )
    })
  )

  it.effect(
    "clears a refusal's sentence when the box is corrected",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { form } = yield* named("Taken")
      form.setFieldValue("name", "Acme Foam")
      expect(form.getFieldMeta("name")?.errorMap.onSubmit).toBeUndefined()
    })
  )

  it("reads the server's own issues by path", () => {
    const refused = BadRequest.make({ issues: [{ path: ["closedOn"], message: "Write the closed date again." }] })
    expect(supplierForm.refusal(Cause.fail(refused))).toEqual(
      Problems.make({ form: O.none(), fields: { closedOn: "Write the closed date again." } })
    )
  })

  it("says a defect of the form, handing the app's words the cause it came in", () => {
    expect(supplierForm.refusal(Cause.die("boom"))).toEqual(saidOfForm("Something went wrong: boom."))
  })

  it("says nothing of an interrupt: the person cancelled or left", () => {
    expect(supplierForm.refusal(Cause.interrupt())).toEqual(noProblems)
  })

  it("opens a form on a refusal, each reason on its box, cleared when the box is corrected", () => {
    const { form } = mounted(good)
    supplierForm.put(
      form,
      "onServer",
      Problems.make({ form: O.none(), fields: { name: "Acme Foam is another supplier's name." } })
    )
    expect(form.getFieldMeta("name")?.errorMap.onServer).toBe("Acme Foam is another supplier's name.")
    form.setFieldValue("name", "Acme Foam Ltd")
    expect(form.getFieldMeta("name")?.errorMap.onServer).toBeUndefined()
  })
})

describe("the atoms' side", () => {
  it("runs the submit as an atom that keeps its typed failure", () => {
    const { form, registry } = mounted(good)
    registry.set(supplierForm.submit, { values: supplierForm.blank({ ...base, name: "Taken" }), form })
    const result = registry.get(supplierForm.submit)
    assertTrue(AsyncResult.isFailure(result))
    assertSome(Cause.findErrorOption(result.cause), NameTaken.make({ taken: "Taken" }))
    expect(supplierForm.refusal(result.cause).fields).toEqual({ name: "Taken is another supplier's name." })
  })

  it("mirrors the form's store, so an atom reads what TanStack holds", () => {
    const registry = AtomRegistry.make()
    const { form } = mounted(good)
    const state = formState(form)
    const release = registry.mount(state)
    expect(registry.get(state).values.name).toBe("Acme Foam")
    form.setFieldValue("name", "Acme Foam Ltd")
    expect(registry.get(state).values.name).toBe("Acme Foam Ltd")
    expect(registry.get(state).isDirty).toBe(true)
    release()
  })
})
