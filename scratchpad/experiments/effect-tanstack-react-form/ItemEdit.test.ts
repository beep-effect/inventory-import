import { describe, expect, it } from "@effect/vitest"
import { ItemFormReading, readItemForm } from "@inventory/catalog-domain/Item/ItemEdit.rules"
import { FieldApi, FormApi } from "@tanstack/react-form"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import { formState, makeForms } from "./Form.ts"
import { ItemEditForm, itemAcross } from "./ItemEdit.form.ts"
import type { ItemValues } from "./ItemEdit.form.ts"

class NameTaken extends S.TaggedError<NameTaken, { readonly brand: unique symbol }>()("NameTaken", { taken: S.String }) {}
class BadRequest extends S.TaggedError<BadRequest, { readonly brand: unique symbol }>()("BadRequest", {
  issues: S.Array(S.Struct({ path: S.Array(S.String), message: S.String }))
}) {}
class Offline extends S.TaggedError<Offline, { readonly brand: unique symbol }>()("Offline", {}) {}

const forms = makeForms({
  say: (error) => (S.is(Offline)(error) ? "You are offline. Nothing was saved." : "Something went wrong."),
  issues: (error) => (S.is(BadRequest)(error) ? O.some(error.issues) : O.none())
})

const sent: Array<string> = []

const itemForm = forms.make({
  schema: ItemEditForm,
  across: itemAcross,
  submit: (edit, { values }): Effect.Effect<string, NameTaken | BadRequest | Offline> =>
    values.name === "Taken"
      ? Effect.fail(NameTaken.make({ taken: values.name }))
      : values.name === "Long"
        ? Effect.fail(BadRequest.make({ issues: [{ path: ["description"], message: "Shorten the description." }] }))
        : values.name === "Offline"
          ? Effect.fail(Offline.make({}))
          : Effect.sync(() => {
              sent.push(`${edit.name}: ${edit.quantityOnHand} at revision ${edit.revision}`)
              return edit.name
            }),
  refused: { NameTaken: (error) => [{ path: "name", message: `${error.taken} is another item's name.` }] }
})

const base = { revision: 3, name: "Oak Foam Insert", category: "packaging", uom: "EA", unitCost: "12.50", quantityOnHand: "120" } as const

const good = itemForm.blank(base)
const bad = itemForm.blank({
  ...base,
  name: " ",
  unitCost: "3.65555",
  quantityOnHand: "",
  reorderPoint: "1.5",
  firstReceivedOn: "03/04/2026",
  discontinuedOn: "2026-03-04"
})

const byHand = (form: ItemValues) => readItemForm({ form, revision: form.revision })

describe("a form opens from its schema", () => {
  it("fills every blank from the constructor defaults", () => {
    expect(good).toEqual({
      ...base,
      isActive: true,
      lotTracked: false,
      description: "",
      reorderPoint: "",
      firstReceivedOn: "",
      discontinuedOn: ""
    })
  })
})

describe("what a form is opened with", () => {
  it("must give every field that has no blank of its own: leaving one out does not compile", () => {
    // Never run: the type-checker reads it. The comment below fails `scratch:check` if the line starts to compile.
    const withoutAName = () =>
      // @ts-expect-error `name`, `category`, `uom`, `unitCost` and `quantityOnHand` have no blank.
      itemForm.blank({ revision: 3 })
    expect(withoutAName).toBeTypeOf("function")
  })
})

describe("the codec against readItemForm, the rule written by hand", () => {
  it("says the same sentence of every box, all at once, the rule across two boxes included", () => {
    const hand = byHand(bad)
    const read = itemForm.read(bad)
    expect(ItemFormReading.$is("Problems")(hand)).toBe(true)
    expect(Result.isFailure(read)).toBe(true)
    if (ItemFormReading.$is("Problems")(hand) && Result.isFailure(read)) {
      expect(read.failure.fields).toEqual(hand.problems)
      expect(R.keys(read.failure.fields).length).toBe(6)
      expect(R.has(read.failure.fields, "isActive")).toBe(true)
    }
  })

  it.effect("reads the same edit from boxes with nothing wrong", () =>
    Effect.gen(function* () {
      const hand = byHand(good)
      const read = itemForm.read(good)
      expect(ItemFormReading.$is("Edit")(hand)).toBe(true)
      expect(Result.isSuccess(read)).toBe(true)
      if (ItemFormReading.$is("Edit")(hand) && Result.isSuccess(read)) {
        const wire = S.encodeEffect(ItemEditForm.to)
        const fromCodec = yield* wire(read.success)
        const fromHand = yield* wire(hand.edit)
        expect(fromCodec).toEqual(fromHand)
      }
    })
  )
})

const mounted = (values: ItemValues) => {
  const form = new FormApi({
    ...itemForm.options(values),
    onSubmit: itemForm.onSubmit((typed) =>
      Effect.runPromiseExit(
        itemForm.run(typed).pipe(Effect.scoped, Effect.provideService(AtomRegistry.AtomRegistry, AtomRegistry.make()))
      )
    )
  })
  form.mount()
  // The boxes on screen: a refusal is put on a box the form has, as a rendered `form.Field` registers it.
  new FieldApi({ form, name: "name" }).mount()
  new FieldApi({ form, name: "unitCost" }).mount()
  return form
}

const submitted = Effect.fn("submitted")(function* (values: ItemValues) {
  const form = mounted(values)
  yield* Effect.promise(() => form.handleSubmit())
  return form
})

describe("TanStack Form with the codec as its validator", () => {
  it.effect("shows nothing while the form is filled in, every problem on Save, then follows what is typed", () =>
    Effect.gen(function* () {
      const form = mounted(bad)
      form.setFieldValue("unitCost", "abc")
      expect(form.state.errorMap.onDynamic).toBeUndefined()

      yield* Effect.promise(() => form.handleSubmit())
      const said = form.state.errorMap.onDynamic
      expect(R.keys(said ?? {}).length).toBe(6)
      expect(said?.["unitCost"]?.[0]?.message).toBe(
        "Unit cost is not an amount in dollars with up to 4 decimals. Write it as digits, for example 12.50."
      )

      form.setFieldValue("unitCost", "4")
      expect(form.state.errorMap.onDynamic?.["unitCost"]).toBeUndefined()
      expect(R.keys(form.state.errorMap.onDynamic ?? {}).length).toBe(5)
    })
  )

  it.effect("hands the submit the decoded edit, read once from what was typed", () =>
    Effect.gen(function* () {
      const form = yield* submitted(good)
      expect(form.state.isSubmitSuccessful).toBe(true)
      expect(A.last(sent)).toEqual(O.some("Oak Foam Insert: 120 at revision 3"))
    })
  )
})

describe("a refusal put back on the form", () => {
  const named = (name: string) => submitted(itemForm.blank({ ...base, name }))

  it.effect("puts a failure the definition mapped on the box it named", () =>
    Effect.gen(function* () {
      const form = yield* named("Taken")
      expect(form.getFieldMeta("name")?.errorMap.onSubmit).toBe("Taken is another item's name.")
      expect(form.state.errorMap.onSubmit).toBeUndefined()
      expect(form.state.isSubmitting).toBe(false)
    })
  )

  it.effect("says the server's issue of the form when its box is not on screen, never dropping it", () =>
    Effect.gen(function* () {
      const form = yield* named("Long")
      expect(form.state.errorMap.onSubmit).toBe("Shorten the description.")
    })
  )

  it.effect("says any other failure of the form, in the app's words", () =>
    Effect.gen(function* () {
      const form = yield* named("Offline")
      expect(form.state.errorMap.onSubmit).toBe("You are offline. Nothing was saved.")
    })
  )

  it.effect("clears a refusal's sentence when the box is corrected", () =>
    Effect.gen(function* () {
      const form = yield* named("Taken")
      form.setFieldValue("name", "Oak Foam Insert")
      expect(form.getFieldMeta("name")?.errorMap.onSubmit).toBeUndefined()
    })
  )

  it("reads the server's own issues by path", () => {
    const refused = BadRequest.make({ issues: [{ path: ["description"], message: "Shorten the description." }] })
    expect(itemForm.refusal(Cause.fail(refused))).toEqual({
      form: O.none(),
      fields: { description: "Shorten the description." }
    })
  })

  it("says a defect of the form too", () => {
    expect(itemForm.refusal(Cause.die("boom"))).toEqual({ form: O.some("Something went wrong."), fields: {} })
  })
})

describe("the atoms' side", () => {
  it("runs the submit as an atom that keeps its typed failure", () => {
    const registry = AtomRegistry.make()
    const release = registry.mount(itemForm.submit)
    registry.set(itemForm.submit, itemForm.blank({ ...base, name: "Taken" }))
    const result = registry.get(itemForm.submit)
    expect(AsyncResult.isFailure(result)).toBe(true)
    if (AsyncResult.isFailure(result)) {
      expect(itemForm.refusal(result.cause).fields).toEqual({ name: "Taken is another item's name." })
    }
    release()
  })

  it("mirrors the form's store, so an atom reads what TanStack holds", () => {
    const registry = AtomRegistry.make()
    const form = mounted(good)
    const state = formState(form)
    const release = registry.mount(state)
    expect(registry.get(state).values.name).toBe("Oak Foam Insert")
    form.setFieldValue("name", "Pine Foam Insert")
    expect(registry.get(state).values.name).toBe("Pine Foam Insert")
    expect(registry.get(state).isDirty).toBe(true)
    release()
  })
})
