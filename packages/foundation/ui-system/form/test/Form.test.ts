/**
 * The layer's tests, on the supplier fixture: a form opens from its schema, reads every problem at once, is validated
 * by TanStack Form on its house rule, and puts a refusal back on the box it is about. The item editor's own tests
 * were moved to the catalog (goals/forms, step 6).
 *
 * @packageDocumentation
 */

import { describe, expect, expectTypeOf, it } from "@effect/vitest"
import {
  assertDefined,
  assertExitFailure,
  assertExitSuccess,
  assertFailure,
  assertNone,
  assertSome,
  assertSuccess,
  assertTrue
} from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as TestSchema from "effect/testing/TestSchema"

import { FieldApi, FormApi } from "@tanstack/react-form"
import { vi } from "vitest"

import { throwInTest } from "@beep/test-throw"

import { formStateOf } from "@inventory/form/Form.atoms"
import type { ErrorsHolder, FieldProblem } from "@inventory/form/Form.rules"
import { across, boxPath, formSentence, plainSentence, problemsOf } from "@inventory/form/Form.rules"
import type { FormDefinition } from "@inventory/form/Form.runtime"
import { SaveStopped, Unreadable, makeForms } from "@inventory/form/Form.runtime"
import { FormSentence } from "@inventory/form/values/FormSentence.value"
import { NormalizedFieldProblem } from "@inventory/form/values/NormalizedFieldProblem.value"
import { Problems, hasProblems, noProblems, saidOfForm } from "@inventory/form/values/Problems.value"

import { $I } from "../src/internal/identity.ts"
import type { SupplierValues } from "./fixtures/Supplier.form.ts"
import {
  Supplier,
  SupplierForm,
  emptySupplierName,
  longSupplierName,
  maxNameLength,
  supplierAcross
} from "./fixtures/Supplier.form.ts"

class NameTaken extends S.TaggedError<NameTaken, { readonly brand: unique symbol }>($I.id("NameTaken"))(
  "NameTaken",
  { taken: S.String.annotateKey({ description: "The name another supplier uses" }) },
  { description: "The supplier name was already in use" }
) {}

class BadRequest extends S.TaggedError<BadRequest, { readonly brand: unique symbol }>($I.id("BadRequest"))(
  "BadRequest",
  {
    issues: S.Array(
      S.Struct({
        path: S.Array(S.String.annotateKey({ description: "A segment of the box path" })).annotateKey({
          description: "The box the refusal is about"
        }),
        message: S.String.annotateKey({ description: "What to change in the box" })
      }).annotateKey({ description: "A refusal about one box" })
    ).annotateKey({ description: "Every refusal the server reports by box" })
  },
  { description: "The server refused the supplier and gave issues by path" }
) {
  static readonly is = S.is(BadRequest)
}

class Offline extends S.TaggedError<Offline, { readonly brand: unique symbol }>($I.id("Offline"))(
  "Offline",
  {},
  { description: "The supplier could not be sent while offline" }
) {
  static readonly is = S.is(Offline)
}

class Down extends S.TaggedError<Down, { readonly brand: unique symbol }>($I.id("Down"))(
  "Down",
  { reference: S.String.annotateKey({ description: "The reference for a failure on our side" }) },
  { description: "The submit may have failed on our side" }
) {
  static readonly is = S.is(Down)
}

const downSaid = "It may not have gone through. Reload the page to see what is stored."
const downReference = "7c6fb59b0e2d4a1f9c3b5d7e8f0a1b2c"

const forms = makeForms({
  say: (cause) =>
    cause.pipe(
      Cause.findErrorOption,
      O.match({
        onSome: (error) =>
          Down.is(error)
            ? { sentence: downSaid, reference: O.some(error.reference) }
            : plainSentence(Offline.is(error) ? "You are offline. Nothing was saved." : "Something went wrong."),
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
  issues: (error) => (BadRequest.is(error) ? O.some(error.issues) : O.none())
})

const supplierStandingWords = { Active: "active", Inactive: "inactive", Closed: "Closed" } as const

const supplierForm = forms.make({
  schema: SupplierForm,
  across: supplierAcross,
  submit: dual(
    2,
    (
      supplier: SupplierForm,
      { values }: { readonly values: SupplierValues }
    ): Effect.Effect<string, NameTaken | BadRequest | Offline | Down> =>
      values.name === "Taken"
        ? Effect.fail(NameTaken.make({ taken: values.name }))
        : values.name === "Long"
          ? Effect.fail(
              BadRequest.make({
                issues: [
                  { path: ["name"], message: "Write the supplier name again." },
                  { path: ["closedOn"], message: "Write the closed date again." },
                  { path: ["country"], message: "Choose the country again." }
                ]
              })
            )
          : values.name === "Offline"
            ? Effect.fail(Offline.make({}))
            : values.name === "Down"
              ? Effect.fail(Down.make({ reference: downReference }))
              : Effect.succeed(
                  `${supplier.name}: ${supplier.leadDays} days, ${supplierStandingWords[supplier.standing]}, at revision ${supplier.revision}`
                )
  ),
  refused: { NameTaken: (error) => [{ path: "name", message: `${error.taken} is another supplier's name.` }] }
})

const base = { revision: 3, name: "Acme Foam", country: "US", leadDays: "14" } as const

const supplierDetails = { ...base, leadDays: 14 }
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

  it("opens an invalid blank with only the required opening values", () => {
    const values = supplierForm.blank({ revision: 3, country: "US" })
    expect(values).toEqual({ revision: 3, country: "US", name: "", leadDays: "", closedOn: "", active: true })
    assertFailure(
      supplierForm.read(values),
      Problems.make({
        fields: { name: badSaid.name, leadDays: "Lead time is empty. Write it as digits, for example 14." }
      })
    )
  })

  it("requires each opening value without a default and permits omitting the others", () => {
    type Initial = Parameters<typeof supplierForm.blank>[0]
    expectTypeOf<{ readonly revision: number }>().not.toExtend<Initial>()
    expectTypeOf<{ readonly country: "US" }>().not.toExtend<Initial>()
    expectTypeOf<{ readonly revision: number; readonly country: "US" }>().toExtend<Initial>()
    expectTypeOf<FieldProblem<SupplierValues>["path"]>().toExtend<keyof SupplierValues>()
    expectTypeOf<"missing">().not.toExtend<FieldProblem<SupplierValues>["path"]>()
    expectTypeOf<"supplier.name">().toExtend<FieldProblem<{ readonly supplier: SupplierValues }>["path"]>()
  })
})

describe("what was typed, read", () => {
  it("says every problem at once, the rule across two fields with the fields' own", () => {
    assertFailure(supplierForm.read(bad), Problems.make({ fields: badSaid }))
  })

  it("says a rule across two fields when each field reads on its own", () => {
    assertFailure(
      supplierForm.read(supplierForm.blank({ ...base, closedOn: "2026-03-04" })),
      Problems.make({ fields: { active: badSaid.active } })
    )
  })

  it("reads boxes with nothing wrong into the record that is sent", () => {
    assertSuccess(supplierForm.read(good), Supplier.cases.Active.make(supplierDetails))
    assertSuccess(
      supplierForm.read(supplierForm.blank({ ...base, active: false, closedOn: "2026-03-04" })),
      Supplier.cases.Closed.make({
        ...supplierDetails,
        closedOn: Supplier.cases.Closed.fields.closedOn.make(O.some(DateTime.makeUnsafe("2026-03-04")))
      })
    )
  })
})

describe("the definition as a Standard Schema", () => {
  const validate = supplierForm.validator["~standard"].validate

  it("gives the record when nothing is wrong", () => {
    expect(validate(good)).toEqual({
      value: Supplier.cases.Active.make(supplierDetails)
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

  it("keeps the schema identifier out of a field's wrong-type message", () => {
    const SupplierCode = S.String.pipe($I.annotate("SupplierCode", { description: "The supplier code" }))
    type Coded = { readonly code: string }
    const validateCode = forms.make({
      schema: S.Struct({ code: SupplierCode }),
      submit: dual(2, (_payload: Coded, _context: { readonly values: Coded }) => Effect.void)
    }).validator["~standard"].validate
    expect(validateCode({ code: 42 })).toEqual({ issues: [{ path: ["code"], message: "Expected string" }] })
  })

  it("uses underlying types at the paths of wrong fields and unmatched choices", () => {
    const name = S.String.pipe($I.annotate("Name", { description: "A name." }))
    const standing = S.Literals(["Open", "Closed"]).pipe(
      $I.annotate("Standing", { description: "The supplier standing." })
    )
    const readStanding = S.decodeUnknownResult(standing.annotate(emptySupplierName))
    const tag = S.Literal("Open").pipe($I.annotate("Tag", { description: "An open standing tag." }))
    const validateFields = forms.make({
      schema: S.Struct({
        name,
        count: S.Finite.pipe($I.annotate("Count", { description: "A finite count." })),
        tag,
        standing,
        choice: S.Union([name, S.Finite]),
        nested: S.Struct({ standing }),
        list: S.Array(standing),
        record: S.Union([S.Struct({ tag }), S.Finite]),
        tuple: S.Union([S.Tuple([tag]), S.Finite]),
        lazy: S.Union([S.suspend(() => name), S.Finite]),
        plain: S.String,
        explained: name.annotate(emptySupplierName),
        explainedChoice: standing.annotate(emptySupplierName),
        override: name.check(
          S.makeFilter((value) => {
            const result = readStanding(value)
            return Result.match(result, { onFailure: (error) => error.issue, onSuccess: () => undefined })
          }, longSupplierName)
        ),
        checked: name.check(S.isMinLength(1, emptySupplierName))
      }),
      submit: dual(2, (_payload: unknown, _context: { readonly values: unknown }) => Effect.void)
    }).validator["~standard"].validate
    expect(
      validateFields({
        name: 42,
        count: "x",
        tag: "x",
        standing: "x",
        choice: true,
        nested: { standing: "x" },
        list: ["Open", "x"],
        record: true,
        tuple: true,
        lazy: true,
        plain: 42,
        explained: 42,
        explainedChoice: "x",
        override: "x",
        checked: ""
      })
    ).toEqual({
      issues: [
        { path: ["name"], message: "Expected string" },
        { path: ["count"], message: "Expected number" },
        { path: ["tag"], message: 'Expected "Open"' },
        { path: ["standing"], message: 'Expected "Open" | "Closed"' },
        { path: ["choice"], message: "Expected string | number" },
        { path: ["nested", "standing"], message: 'Expected "Open" | "Closed"' },
        { path: ["list", 1], message: 'Expected "Open" | "Closed"' },
        { path: ["record"], message: 'Expected { readonly "tag": "Open", ... } | number' },
        { path: ["tuple"], message: 'Expected readonly [ "Open", ... ] | number' },
        { path: ["lazy"], message: "Expected string" },
        { path: ["plain"], message: "Expected string" },
        { path: ["explained"], message: emptySupplierName.message },
        { path: ["explainedChoice"], message: emptySupplierName.message },
        { path: ["override"], message: longSupplierName.message },
        { path: ["checked"], message: emptySupplierName.message }
      ]
    })
  })

  it("reads rules only from the form's own shape", () => {
    const rule = vi.fn(() => O.some(badSaid.active))
    const guarded = forms.make({
      schema: SupplierForm,
      across: [across<SupplierValues>()("active", rule)],
      submit: dual(2, (_supplier: SupplierForm, _context: { readonly values: SupplierValues }) => Effect.void)
    }).validator["~standard"].validate
    const validated = guarded(42)
    assertTrue(P.hasProperty(validated, "issues") && A.isArray(validated.issues))
    expect(validated.issues).toHaveLength(1)
    expect(rule).not.toHaveBeenCalled()
    expect(guarded(good)).toEqual({ issues: [{ path: ["active"], message: badSaid.active }] })
    expect(rule).toHaveBeenCalledExactlyOnceWith(good)
  })
})

describe("issues as problems", () => {
  it("names a box as TanStack Form does", () => {
    expect(boxPath(["vendors", 0, "name"])).toBe("vendors[0].name")
    expect(boxPath([{ key: "vendors" }, { key: 1 }])).toBe("vendors[1]")
    expect(boxPath([])).toBe("")
  })

  it("shares the empty problems value", () => {
    expect(problemsOf([])).toBe(noProblems)
  })

  it("keeps the first sentence of each box, and the first of no box as the form's", () => {
    const problems = problemsOf([
      { message: "Reload the page." },
      { path: ["name"], message: "Shorten the name." },
      { path: ["name"], message: "Name is taken." },
      { path: [], message: "Try again." },
      { path: ["vendors", 0, "name"], message: "Write the vendor name." }
    ])
    expect(problems).toEqual(
      Problems.make({
        form: FormSentence.makeOption({ sentence: "Reload the page." }),
        fields: { name: "Shorten the name.", "vendors[0].name": "Write the vendor name." }
      })
    )
    expect(hasProblems(problems)).toBe(true)
    expect(hasProblems(saidOfForm("Try again."))).toBe(true)
    expect(hasProblems(noProblems)).toBe(false)
  })

  it("recognizes problems that are only on fields", () => {
    expect(hasProblems(Problems.make({ fields: { name: "Check the name." } }))).toBe(true)
  })
})

const mount = (open: () => () => void): Effect.Effect<void, never, Scope.Scope> =>
  Effect.acquireRelease(Effect.sync(open), (release) => Effect.sync(release))

/** A form with two boxes and its submit atom mounted for the owning test. */
const mounted = <A, E>(definition: FormDefinition<typeof SupplierForm, A, E>) => {
  type Options = { readonly values: SupplierValues; readonly onDone?: (result: A) => void }
  const draft = (options: Options & { readonly registry: AtomRegistry.AtomRegistry }) => {
    const form = new FormApi({
      ...definition.options(options.values),
      onSubmit: definition.onSubmit((submission) =>
        options.registry.set(definition.submitOf(form), {
          ...submission,
          ...O.match(O.fromUndefinedOr(options.onDone), {
            onNone: () => ({}),
            onSome: (onDone) => ({ onDone })
          })
        })
      )
    })
    return { form, name: new FieldApi({ form, name: "name" }), leadDays: new FieldApi({ form, name: "leadDays" }) }
  }
  return Effect.fn("mounted")(function* (
    options: Options
  ): Effect.fn.Return<ReturnType<typeof draft> & { readonly registry: AtomRegistry.AtomRegistry }, never, Scope.Scope> {
    const registry = yield* Effect.acquireRelease(
      Effect.sync(() => AtomRegistry.make()),
      (registry) => Effect.sync(() => registry.dispose())
    )
    const { form, name, leadDays } = draft({ ...options, registry })
    yield* AtomRegistry.mount(registry, definition.submitOf(form))
    yield* mount(() => form.mount())
    yield* mount(() => name.mount())
    yield* mount(() => leadDays.mount())
    return { form, registry, name, leadDays }
  })
}

const opened = mounted(supplierForm)
type Mounted = Effect.Success<ReturnType<typeof opened>>

const submitted = Effect.fn("submitted")(function* (
  values: SupplierValues
): Effect.fn.Return<Mounted, never, Scope.Scope> {
  const open = yield* opened({ values })
  yield* Effect.promise(() => open.form.handleSubmit())
  return open
})

describe("TanStack Form with the definition as its validator", () => {
  it.effect(
    "shows nothing while the form is filled in, every problem on Save, then follows what is typed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { form } = yield* opened({ values: bad })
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
    "hands the submit the complete decoded record and original draft once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const date = "2026-03-04"
      const values = supplierForm.blank({ ...base, country: "CA", active: false, closedOn: date })
      const submit = vi.fn((_supplier: Supplier, _context: { readonly values: SupplierValues }) =>
        Effect.succeed("Saved")
      )
      const definition = forms.make({ schema: SupplierForm, submit: dual(2, submit) })
      const { form, registry } = yield* mounted(definition)({ values })
      yield* Effect.promise(() => form.handleSubmit())
      expect(form.state.isSubmitSuccessful).toBe(true)
      expect(submit).toHaveBeenCalledExactlyOnceWith(
        Supplier.cases.Closed.make({
          ...supplierDetails,
          country: "CA",
          closedOn: Supplier.cases.Closed.fields.closedOn.make(O.some(DateTime.makeUnsafe(date)))
        }),
        { values }
      )
      expect(submit.mock.calls[0]?.[1].values).toBe(form.state.values)
      const result = registry.get(definition.submitOf(form))
      assertTrue(AsyncResult.isSuccess(result))
      expect(result.value).toBe("Saved")
    })
  )

  it.effect(
    "hands what the submit returned to the screen's onDone once it succeeded, and nothing after a refusal",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const done: Array<string> = []
      const onDone = (said: string): void => {
        done.push(said)
      }
      const { form: saved } = yield* opened({ values: good, onDone })
      yield* Effect.promise(() => saved.handleSubmit())
      expect(done).toEqual(["Acme Foam: 14 days, active, at revision 3"])

      const { form: refused } = yield* opened({ values: supplierForm.blank({ ...base, name: "Taken" }), onDone })
      yield* Effect.promise(() => refused.handleSubmit())
      expect(refused.getFieldMeta("name")?.errorMap.onServer).toBe("Taken is another supplier's name.")
      expect(done).toEqual(["Acme Foam: 14 days, active, at revision 3"])
    })
  )
})

describe("Save pressed through the definition's atom", () => {
  it.effect(
    "checks what was typed, then runs the submit, with no promise left to the screen",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { form, registry } = yield* opened({ values: good })
      yield* AtomRegistry.mount(registry, supplierForm.pressOf(form))
      registry.set(supplierForm.pressOf(form), form)
      yield* AtomRegistry.getResult(registry, supplierForm.pressOf(form))
      expect(form.state.isSubmitSuccessful).toBe(true)
      const submitted = registry.get(supplierForm.submitOf(form))
      assertTrue(AsyncResult.isSuccess(submitted))
    })
  )

  it.effect(
    "marks every problem and runs no submit when what was typed cannot be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { form, registry } = yield* opened({ values: bad })
      yield* AtomRegistry.mount(registry, supplierForm.pressOf(form))
      registry.set(supplierForm.pressOf(form), form)
      yield* AtomRegistry.getResult(registry, supplierForm.pressOf(form))
      const said = form.state.errorMap.onDynamic
      assertDefined(said)
      expect(R.keys(said).length).toBe(4)
      const notSubmitted = registry.get(supplierForm.submitOf(form))
      assertTrue(AsyncResult.isInitial(notSubmitted))
    })
  )
})

describe("a refusal put back on the form", () => {
  const named = (name: string) => submitted(supplierForm.blank({ ...base, name }))

  it.effect(
    "puts a failure the definition mapped on the box it named",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { form } = yield* named("Taken")
      expect(form.getFieldMeta("name")?.errorMap.onServer).toBe("Taken is another supplier's name.")
      expect(form.state.errorMap.onServer).toBeUndefined()
      expect(form.state.isSubmitting).toBe(false)
    })
  )

  it.effect(
    "says the server's issue of the form when its box is not on screen, never dropping it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { form } = yield* named("Long")
      expect(form.getFieldMeta("name")?.errorMap.onServer).toBe("Write the supplier name again.")
      expect(form.state.errorMap.onServer).toEqual(
        plainSentence("Write the closed date again. Choose the country again.")
      )
    })
  )

  it("says the sentences of absent boxes after the form's own, which keeps its reference", () => {
    const setErrorMap = vi.fn<ErrorsHolder["setErrorMap"]>()
    const form: ErrorsHolder = { fieldInfo: { name: { instance: {} } }, setErrorMap }
    supplierForm.put(
      form,
      "onSubmit",
      Problems.make({
        form: FormSentence.makeOption({ sentence: "Try again.", reference: O.some(downReference) }),
        fields: { closedOn: "Check the date.", name: "Check the name.", country: "Check the country." }
      })
    )
    expect(setErrorMap.mock.calls).toStrictEqual([
      [
        {
          onSubmit: {
            form: FormSentence.make({
              sentence: "Try again. Check the date. Check the country.",
              reference: O.some(downReference)
            }),
            fields: { name: "Check the name." }
          }
        }
      ]
    ])
  })

  it("says the sentence of a box that is no longer drawn of the form, not on the box", () => {
    const setErrorMap = vi.fn<ErrorsHolder["setErrorMap"]>()
    const form: ErrorsHolder = { fieldInfo: { name: { instance: {} }, closedOn: { instance: null } }, setErrorMap }
    supplierForm.put(form, "onServer", Problems.make({ fields: { closedOn: "Write the closed date again." } }))
    expect(setErrorMap.mock.calls).toStrictEqual([
      [{ onServer: { form: plainSentence("Write the closed date again."), fields: {} } }]
    ])
  })

  it.effect(
    "says a refusal of a box the person closed of the form, as TanStack keeps the box's entry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { form } = yield* opened({ values: good })
      const closedOn = new FieldApi({ form, name: "closedOn" })
      closedOn.mount()()
      supplierForm.put(form, "onServer", Problems.make({ fields: { closedOn: "Write the closed date again." } }))
      expect(form.state.errorMap.onServer).toEqual(plainSentence("Write the closed date again."))
      expect(form.getFieldMeta("closedOn")?.errorMap.onServer).toBeUndefined()
    })
  )

  it("says the app's sentence when the server's issues or the tag's mapping are empty", () => {
    const refusedNowhere = forms.make({
      schema: SupplierForm,
      submit: dual(
        2,
        (_supplier: SupplierForm, _context: { readonly values: SupplierValues }): Effect.Effect<void, NameTaken> =>
          Effect.void
      ),
      refused: { NameTaken: () => [] }
    })
    expect(supplierForm.refusal(Cause.fail(BadRequest.make({ issues: [] })))).toEqual(
      saidOfForm("Something went wrong.")
    )
    expect(refusedNowhere.refusal(Cause.fail(NameTaken.make({ taken: "Acme Foam" })))).toEqual(
      saidOfForm("Something went wrong.")
    )
  })

  it.effect(
    "says any other failure of the form, in the app's words",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { form } = yield* named("Offline")
      expect(form.state.errorMap.onServer).toEqual(plainSentence("You are offline. Nothing was saved."))
    })
  )

  it.effect(
    "says a failure on our side of the form with its reference, which a refusal never has",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { form } = yield* named("Down")
      expect(form.state.errorMap.onServer).toEqual(
        FormSentence.make({ sentence: downSaid, reference: O.some(downReference) })
      )
      expect(supplierForm.refusal(Cause.fail(Down.make({ reference: downReference })))).toEqual(
        Problems.make({
          form: FormSentence.makeOption({ sentence: downSaid, reference: O.some(downReference) })
        })
      )
    })
  )

  it.effect(
    "clears a refusal's sentence when the box is corrected",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { form } = yield* named("Taken")
      form.setFieldValue("name", "Acme Foam")
      expect(form.getFieldMeta("name")?.errorMap.onServer).toBeUndefined()
    })
  )

  it.effect(
    "keeps a submit's refusal through both blurs and clears it on correction",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { form, name, leadDays } = yield* named("Taken")
      const errors = () => form.getFieldMeta("name")?.errors
      const message = "Taken is another supplier's name."
      expect(errors()).toStrictEqual([message])
      name.handleBlur()
      expect(errors()).toStrictEqual([message])
      leadDays.handleBlur()
      expect(errors()).toStrictEqual([message])
      name.handleChange("Acme Foam")
      expect(errors()).toStrictEqual([])
    })
  )

  it("reads the server's own issues by path", () => {
    const refused = BadRequest.make({ issues: [{ path: ["closedOn"], message: "Write the closed date again." }] })
    expect(supplierForm.refusal(Cause.fail(refused))).toEqual(
      Problems.make({ fields: { closedOn: "Write the closed date again." } })
    )
  })

  it("prefers server paths to a tag mapping and leaves an unsaid failure empty", () => {
    const definition = makeForms({
      say: () => O.none(),
      issues: (error) => (BadRequest.is(error) ? O.some(error.issues) : O.none())
    }).make({
      schema: SupplierForm,
      submit: dual(
        2,
        (
          _supplier: SupplierForm,
          _context: { readonly values: SupplierValues }
        ): Effect.Effect<never, BadRequest | Offline> => Effect.fail(BadRequest.make({ issues: [] }))
      ),
      refused: { BadRequest: () => [{ path: "name", message: "Write the supplier name again." }] }
    })
    const error = BadRequest.make({ issues: [{ path: ["country"], message: "Choose the country again." }] })
    expect(definition.refusal(Cause.fail(error))).toEqual(
      Problems.make({ fields: { country: "Choose the country again." } })
    )
    expect(definition.refusal(Cause.fail(Offline.make({})))).toBe(noProblems)
  })

  it("says a defect of the form, handing the app's words the cause it came in", () => {
    expect(supplierForm.refusal(Cause.die("boom"))).toEqual(saidOfForm("Something went wrong: boom."))
  })

  it("says nothing of an interrupt: the person cancelled or left", () => {
    expect(supplierForm.refusal(Cause.interrupt())).toEqual(noProblems)
  })

  it.effect(
    "keeps a reopened refusal through both blurs and clears it on correction",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { form, name, leadDays } = yield* opened({ values: good })
      const message = "Acme Foam is another supplier's name."
      supplierForm.put(form, "onServer", Problems.make({ fields: { name: message } }))
      expect(form.getFieldMeta("name")?.errorMap.onServer).toBe(message)
      name.handleBlur()
      expect(form.getFieldMeta("name")?.errorMap.onServer).toBe(message)
      leadDays.handleBlur()
      expect(form.getFieldMeta("name")?.errorMap.onServer).toBe(message)
      name.handleChange("Acme Foam Ltd")
      expect(form.getFieldMeta("name")?.errorMap.onServer).toBeUndefined()
    })
  )
})

describe("the atoms' side", () => {
  it.effect(
    "runs the submit as an atom that keeps its typed failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { form, registry } = yield* opened({ values: good })
      registry.set(supplierForm.submitOf(form), { values: supplierForm.blank({ ...base, name: "Taken" }), form })
      const result = registry.get(supplierForm.submitOf(form))
      assertTrue(AsyncResult.isFailure(result))
      assertSome(Cause.findErrorOption(result.cause), NameTaken.make({ taken: "Taken" }))
      expect(supplierForm.refusal(result.cause).fields).toEqual({ name: "Taken is another supplier's name." })
    })
  )

  it.effect(
    "protects a direct atom write of an unreadable draft",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const submit = vi.fn(() => Effect.void)
      const onDone = vi.fn()
      const definition = forms.make({
        schema: SupplierForm,
        submit: dual(2, (_supplier: SupplierForm, _context: { readonly values: SupplierValues }) => submit())
      })
      const { form, registry } = yield* mounted(definition)({ values: good })
      const values = definition.blank({ ...base, name: "", leadDays: "1.5" })
      const put = vi.spyOn(form, "setErrorMap")
      registry.set(definition.submitOf(form), { values, form, onDone })
      const result = registry.get(definition.submitOf(form))
      assertTrue(AsyncResult.isFailure(result))
      assertSome(
        Cause.findErrorOption(result.cause),
        Unreadable.make({
          problems: Problems.make({ fields: { name: badSaid.name, leadDays: badSaid.leadDays } })
        })
      )
      expect(form.getFieldMeta("name")?.errorMap.onServer).toBe(badSaid.name)
      expect(form.getFieldMeta("leadDays")?.errorMap.onServer).toBe(badSaid.leadDays)
      expect(put.mock.calls).toStrictEqual([
        [{ onServer: { fields: { name: badSaid.name, leadDays: badSaid.leadDays } } }]
      ])
      expect(submit).not.toHaveBeenCalled()
      expect(onDone).not.toHaveBeenCalled()
    })
  )

  it.effect(
    "mirrors each form's own store when two forms start with equal drafts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { form, registry } = yield* opened({ values: good })
      const { form: other } = yield* opened({ values: good })
      const state = formStateOf(form)
      const otherState = formStateOf(other)
      // One atom for each form, the same on every read, so a screen that reads it as it draws keeps one subscription.
      expect(formStateOf(form)).toBe(state)
      expect(otherState).not.toBe(state)
      yield* AtomRegistry.mount(registry, state)
      yield* AtomRegistry.mount(registry, otherState)
      expect(registry.get(state).values).toEqual(good)
      expect(registry.get(otherState).values).toEqual(good)

      form.setFieldValue("name", "Acme Foam Ltd")
      expect(registry.get(state).values).toEqual({ ...good, name: "Acme Foam Ltd" })
      expect(registry.get(state).isDirty).toBe(true)
      expect(registry.get(otherState).values).toEqual(good)
      expect(registry.get(otherState).isDirty).toBe(false)

      other.setFieldValue("leadDays", "21")
      expect(registry.get(otherState).values).toEqual({ ...good, leadDays: "21" })
      expect(registry.get(otherState).isDirty).toBe(true)
      expect(registry.get(state).values).toEqual({ ...good, name: "Acme Foam Ltd" })
    })
  )
})

describe("two forms of one definition", () => {
  /** A definition whose submit waits on `gate`, refuses the name "Taken", and writes down a run that was interrupted. */
  const gated = ({
    gate,
    interrupted
  }: {
    readonly gate: Deferred.Deferred<void>
    readonly interrupted: (name: string) => void
  }) =>
    forms.make({
      schema: SupplierForm,
      submit: dual(
        2,
        (supplier: SupplierForm, { values }: { readonly values: SupplierValues }): Effect.Effect<string, NameTaken> =>
          Deferred.await(gate).pipe(
            Effect.andThen(
              values.name === "Taken"
                ? Effect.fail(NameTaken.make({ taken: values.name }))
                : Effect.succeed(supplier.name)
            ),
            Effect.onInterrupt(() => Effect.sync(() => interrupted(values.name)))
          )
      ),
      refused: { NameTaken: (error) => [{ path: "name", message: `${error.taken} is another supplier's name.` }] }
    })
  type Gated = ReturnType<typeof gated>

  /** One draft's own TanStack form. */
  const formOf = ({ definition, values }: { readonly definition: Gated; readonly values: SupplierValues }) =>
    new FormApi({ ...definition.options(values) })

  /** A draft: its own TanStack form, and what was typed in it. */
  interface Draft {
    readonly form: ReturnType<typeof formOf>
    readonly values: SupplierValues
  }

  /** The gated definition, two drafts of it, and the registry their submit atoms are mounted in. */
  interface TwoForms {
    readonly gate: Deferred.Deferred<void>
    readonly interrupted: ReadonlyArray<string>
    readonly definition: Gated
    readonly registry: AtomRegistry.AtomRegistry
    readonly refused: Draft
    readonly accepted: Draft
  }

  /** Two drafts of the gated definition, each with its own TanStack form, mounted with their own submit atoms. */
  const twoForms = Effect.fnUntraced(function* (): Effect.fn.Return<TwoForms, never, Scope.Scope> {
    const gate = yield* Deferred.make<void>()
    const interrupted: Array<string> = []
    const definition = gated({ gate, interrupted: (name) => interrupted.push(name) })
    const registry = yield* Effect.acquireRelease(
      Effect.sync(() => AtomRegistry.make()),
      (registry) => Effect.sync(() => registry.dispose())
    )
    const draft = Effect.fnUntraced(function* (values: SupplierValues): Effect.fn.Return<Draft, never, Scope.Scope> {
      const form = formOf({ definition, values })
      yield* mount(() => form.mount())
      yield* mount(() => new FieldApi({ form, name: "name" }).mount())
      yield* AtomRegistry.mount(registry, definition.submitOf(form))
      return { form, values }
    })
    const refused = yield* draft(supplierForm.blank({ ...base, name: "Taken" }))
    const accepted = yield* draft(good)
    return { gate, interrupted, definition, registry, refused, accepted }
  })

  it.effect(
    "ends two forms saved at once each with its own result and its own waiting, neither interrupted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { gate, interrupted, definition, registry, refused, accepted } = yield* twoForms()
      const doneRefused = vi.fn()
      const doneAccepted = vi.fn()
      registry.set(definition.submitOf(refused.form), { ...refused, onDone: doneRefused })
      registry.set(definition.submitOf(accepted.form), { ...accepted, onDone: doneAccepted })
      expect([
        registry.get(definition.submitOf(refused.form)).waiting,
        registry.get(definition.submitOf(accepted.form)).waiting
      ]).toEqual([true, true])
      yield* Deferred.succeed(gate, undefined)
      const refusedExit = yield* Effect.exit(
        AtomRegistry.getResult(registry, definition.submitOf(refused.form), { suspendOnWaiting: true })
      )
      const acceptedExit = yield* Effect.exit(
        AtomRegistry.getResult(registry, definition.submitOf(accepted.form), { suspendOnWaiting: true })
      )
      assertExitFailure(refusedExit, Cause.fail(NameTaken.make({ taken: "Taken" })))
      assertExitSuccess(acceptedExit, "Acme Foam")
      expect(doneAccepted).toHaveBeenCalledExactlyOnceWith("Acme Foam")
      expect(doneRefused).not.toHaveBeenCalled()
      expect(refused.form.getFieldMeta("name")?.errorMap.onServer).toBe("Taken is another supplier's name.")
      expect(accepted.form.getFieldMeta("name")?.errorMap.onServer).toBeUndefined()
      expect(accepted.form.state.errorMap.onServer).toBeUndefined()
      expect(interrupted).toStrictEqual([])
    })
  )

  it.effect(
    "lets go of one form's attempt on Reset, and the other form's goes on to its end",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { gate, interrupted, definition, registry, refused, accepted } = yield* twoForms()
      const doneAccepted = vi.fn()
      registry.set(definition.submitOf(refused.form), refused)
      registry.set(definition.submitOf(accepted.form), { ...accepted, onDone: doneAccepted })
      registry.set(definition.submitOf(refused.form), Atom.Reset)
      expect(interrupted).toStrictEqual(["Taken"])
      const letGo = registry.get(definition.submitOf(refused.form))
      assertTrue(AsyncResult.isInitial(letGo), "The refused form's attempt is let go")
      expect(registry.get(definition.submitOf(accepted.form)).waiting).toBe(true)
      yield* Deferred.succeed(gate, undefined)
      const acceptedExit = yield* Effect.exit(
        AtomRegistry.getResult(registry, definition.submitOf(accepted.form), { suspendOnWaiting: true })
      )
      assertExitSuccess(acceptedExit, "Acme Foam")
      expect(doneAccepted).toHaveBeenCalledExactlyOnceWith("Acme Foam")
      expect(refused.form.getFieldMeta("name")?.errorMap.onServer).toBeUndefined()
    })
  )
})

describe("a Save that goes wrong", () => {
  const broken = new Error("The handler threw.")

  it.effect(
    "says a Save whose own submit rejected of the form, dying with what it rejected with",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { registry } = yield* opened({ values: good })
      // TanStack's submit rejects when the handler it was given throws.
      const form = new FormApi({ ...supplierForm.options(good), onSubmit: () => throwInTest(broken) })
      yield* mount(() => form.mount())
      yield* AtomRegistry.mount(registry, supplierForm.pressOf(form))
      registry.set(supplierForm.pressOf(form), form)
      yield* Effect.exit(AtomRegistry.getResult(registry, supplierForm.pressOf(form)))
      const pressed = registry.get(supplierForm.pressOf(form))
      assertTrue(AsyncResult.isFailure(pressed))
      assertSuccess(Cause.findDefect(pressed.cause), SaveStopped.make({ cause: broken }))
      expect(form.state.errorMap.onServer).toEqual(plainSentence("Something went wrong."))
    })
  )

  it.effect(
    "makes a rule that throws a defect of the submit, said on the form, never an exception out of the write",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const definition = forms.make({
        schema: SupplierForm,
        across: [across<SupplierValues>()("active", () => throwInTest(broken))],
        submit: dual(2, (_supplier: SupplierForm, _context: { readonly values: SupplierValues }) => Effect.void)
      })
      const { form, registry } = yield* mounted(definition)({ values: good })
      registry.set(definition.submitOf(form), { values: good, form })
      const result = registry.get(definition.submitOf(form))
      assertTrue(AsyncResult.isFailure(result))
      assertSuccess(Cause.findDefect(result.cause), broken)
      expect(form.state.errorMap.onServer).toEqual(plainSentence("Something went wrong."))
    })
  )

  it.effect(
    "makes a submit that throws as it is made a defect of the submit, said on the form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const definition = forms.make({
        schema: SupplierForm,
        submit: dual(2, (_supplier: SupplierForm, _context: { readonly values: SupplierValues }): Effect.Effect<void> =>
          throwInTest(broken)
        )
      })
      const { form, registry } = yield* mounted(definition)({ values: good })
      registry.set(definition.submitOf(form), { values: good, form })
      const result = registry.get(definition.submitOf(form))
      assertTrue(AsyncResult.isFailure(result))
      assertSuccess(Cause.findDefect(result.cause), broken)
      expect(form.state.errorMap.onServer).toEqual(plainSentence("Something went wrong."))
    })
  )

  it.effect(
    "keeps a stored submit a success when the screen's onDone throws, and reports the throw once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const say = vi.fn((_cause: Cause.Cause<unknown>) => O.some(plainSentence("Something went wrong.")))
      const definition = makeForms({ say, issues: () => O.none() }).make({
        schema: SupplierForm,
        submit: dual(2, (_supplier: SupplierForm, _context: { readonly values: SupplierValues }) =>
          Effect.succeed("Saved")
        )
      })
      const onDone = (): void => throwInTest(broken)
      const { form, registry } = yield* mounted(definition)({ values: good, onDone })
      yield* Effect.promise(() => form.handleSubmit())
      const result = registry.get(definition.submitOf(form))
      assertTrue(AsyncResult.isSuccess(result))
      expect(result.value).toBe("Saved")
      expect(form.state.errorMap.onServer).toBeUndefined()
      expect(say).toHaveBeenCalledOnce()
      const [said] = say.mock.calls
      assertDefined(said)
      assertSuccess(Cause.findDefect(said[0]), broken)
    })
  )

  it.effect(
    "writes nothing to the form when its submit is cancelled",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const definition = forms.make({
        schema: SupplierForm,
        submit: dual(2, (_supplier: SupplierForm, _context: { readonly values: SupplierValues }) => Effect.interrupt)
      })
      const { form, registry } = yield* mounted(definition)({ values: good })
      const put = vi.spyOn(form, "setErrorMap")
      registry.set(definition.submitOf(form), { values: good, form })
      const result = registry.get(definition.submitOf(form))
      assertTrue(AsyncResult.isFailure(result) && Cause.hasInterruptsOnly(result.cause))
      expect(put).not.toHaveBeenCalled()
    })
  )

  it("runs the rules over two boxes when a box fails its own check", () => {
    type Coded = { readonly code: string; readonly note: string }
    const validate = forms.make({
      schema: S.Struct({ code: S.NonEmptyString, note: S.String }),
      across: [across<Coded>()("note", (values) => (Str.isEmpty(values.note) ? O.some("Write a note.") : O.none()))],
      submit: dual(2, (_coded: Coded, _context: { readonly values: Coded }) => Effect.void)
    }).validator["~standard"].validate
    expect(validate({ code: "", note: "" })).toMatchObject({
      issues: [{ path: ["code"] }, { path: ["note"], message: "Write a note." }]
    })
  })
})

describe("form schemas", () => {
  it("generates valid sentences, problems, unreadable submissions, and supplier payloads and forms", () => {
    new TestSchema.Asserts(FormSentence).arbitrary().verifyGeneration({ seed: 1 })
    new TestSchema.Asserts(Problems).arbitrary().verifyGeneration({ seed: 1 })
    new TestSchema.Asserts(NormalizedFieldProblem).arbitrary().verifyGeneration({ seed: 1 })
    new TestSchema.Asserts(Unreadable).arbitrary().verifyGeneration({ seed: 1 })
    new TestSchema.Asserts(Supplier).arbitrary().verifyGeneration({ seed: 1 })
    new TestSchema.Asserts(SupplierForm).arbitrary().verifyGeneration({ seed: 1 })
  })

  it.prop("generates a closure date exactly when the supplier is closed", [Supplier], ([supplier]) => {
    expect(O.isSome(supplier.closedOn)).toBe(supplier.standing === "Closed")
  })

  it.effect.prop(
    "encodes generated closed suppliers with a date-only draft",
    [Supplier.cases.Closed],
    Effect.fnUntraced(function* ([supplier]): Effect.fn.Return<void, S.SchemaError> {
      const draft = yield* S.encodeEffect(SupplierForm)(supplier)
      expect(draft.closedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      const decoded = yield* S.decodeEffect(SupplierForm)(draft)
      expect(decoded).toEqual(supplier)
    })
  )

  it("keeps constructor defaults out of decoding", () => {
    expect(FormSentence.make({ sentence: "Try again." })).toEqual({ sentence: "Try again.", reference: O.none() })
    expect(Problems.make({})).toEqual({ form: O.none(), fields: {} })
    assertNone(FormSentence.decodeUnknownOption({ sentence: "Try again." }))
    assertNone(Problems.decodeUnknownOption({ fields: {} }))
    assertNone(Problems.decodeUnknownOption({ form: O.none() }))
  })

  it("documents the defaulted keys", () => {
    expect(S.resolveAnnotationsKey(FormSentence.fields.reference)?.description).toBe(
      "The reference of a failure on our side, if any"
    )
    expect(S.resolveAnnotationsKey(Problems.fields.form)?.description).toBe("What is wrong that no one box holds")
    expect(S.resolveAnnotationsKey(Problems.fields.fields)?.description).toBe(
      "What to change in a box, by the box's path"
    )
  })

  it("documents the unreadable error and its problems key", () => {
    expect(S.resolveAnnotations(Unreadable)?.description).toBe("A submission whose draft could not be read")
    expect(S.resolveAnnotationsKey(Unreadable.fields.problems)?.description).toBe("Why the draft could not be read")
  })

  it("documents the refusal issue and path segment as collection elements", () => {
    const issue = BadRequest.fields.issues.value
    expect(S.resolveAnnotationsKey(issue)?.description).toBe("A refusal about one box")
    expect(S.resolveAnnotationsKey(issue.fields.path.value)?.description).toBe("A segment of the box path")
  })

  it("rejects contradictory standing and date pairs", () => {
    const closed = { ...supplierDetails, standing: "Closed", closedOn: O.none() } as const
    const date = O.some(DateTime.makeUnsafe("2026-03-04"))
    assertNone(S.decodeOption(Supplier)(closed))
    assertNone(Supplier.cases.Closed.fields.closedOn.makeOption(closed.closedOn))
    assertNone(S.decodeUnknownOption(Supplier.cases.Active)({ ...supplierDetails, standing: "Active" }))
    assertNone(S.decodeUnknownOption(Supplier.cases.Inactive)({ ...supplierDetails, standing: "Inactive" }))
    assertNone(S.decodeOption(Supplier.cases.Active)({ ...supplierDetails, standing: "Active", closedOn: date }))
    assertNone(S.decodeOption(Supplier.cases.Inactive)({ ...supplierDetails, standing: "Inactive", closedOn: date }))
    expect(Supplier.cases.Active.make(supplierDetails).closedOn).toEqual(O.none())
    expect(Supplier.cases.Inactive.make(supplierDetails).closedOn).toEqual(O.none())
  })

  it("rejects negative lead time in a supplier payload", () => {
    assertNone(S.decodeOption(Supplier)({ ...supplierDetails, standing: "Active", leadDays: -1, closedOn: O.none() }))
  })

  it.effect("round-trips whole lead days through the text field", () =>
    new TestSchema.Asserts(SupplierForm.from.fields.leadDays).verifyRoundTripEffect({ seed: 1 })
  )

  it.effect("round-trips valid names through the text field", () =>
    new TestSchema.Asserts(SupplierForm.from.fields.name).verifyRoundTripEffect({ seed: 1 })
  )

  it.effect(
    "encodes each supplier standing as a complete draft and preserves the closure date",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(SupplierForm)
      const active = Supplier.cases.Active.make(supplierDetails)
      const inactive = Supplier.cases.Inactive.make(supplierDetails)
      const closed = Supplier.cases.Closed.make({
        ...supplierDetails,
        closedOn: Supplier.cases.Closed.fields.closedOn.make(O.some(DateTime.makeUnsafe("2026-03-04")))
      })
      const closedDraft = { ...base, active: false, closedOn: "2026-03-04" }
      yield* asserts.encoding().succeedEffect(active, { ...base, active: true, closedOn: "" })
      yield* asserts.encoding().succeedEffect(inactive, { ...base, active: false, closedOn: "" })
      yield* asserts.encoding().succeedEffect(closed, closedDraft)
      yield* asserts.decoding().succeedEffect({ ...base, active: false, closedOn: "" }, inactive)
      yield* asserts.decoding().succeedEffect(closedDraft, closed)
    })
  )

  it("preserves the overlong-name sentence when reading draft text", () => {
    const values = supplierForm.blank({ ...base, name: Str.repeat(maxNameLength + 1)("x") })
    assertFailure(
      supplierForm.read(values),
      Problems.make({
        fields: { name: `Name is longer than ${maxNameLength} characters. Shorten it.` }
      })
    )
  })

  it.effect(
    "shows numbers and optional dates as field text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { leadDays, closedOn } = SupplierForm.from.fields
      yield* new TestSchema.Asserts(leadDays).encoding().succeedEffect(14, "14")
      yield* new TestSchema.Asserts(closedOn).encoding().succeedEffect(O.none(), "")
      yield* new TestSchema.Asserts(closedOn)
        .encoding()
        .succeedEffect(O.some(DateTime.makeUnsafe("2026-03-04")), "2026-03-04")
    })
  )

  it("documents the draft text fields in encoded JSON Schema", () => {
    expect(R.values(S.toJsonSchemaDocument(SupplierForm).definitions)).toContainEqual(
      expect.objectContaining({
        properties: expect.objectContaining({
          name: { allOf: expect.arrayContaining([{ description: "The name" }]) },
          leadDays: { allOf: expect.arrayContaining([{ description: "The lead time, as digits" }]) },
          closedOn: { allOf: expect.arrayContaining([{ description: "The closed date, as typed" }]) }
        })
      })
    )
  })

  it.effect(
    "reads leap day and blank draft dates and rejects calendar rollover",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(SupplierForm.from.fields.closedOn)
      const leapDay = O.some(DateTime.makeUnsafe("2024-02-29"))
      yield* asserts.decoding().succeedEffect("2024-02-29", leapDay)
      yield* asserts.encoding().succeedEffect(leapDay, "2024-02-29")
      yield* asserts.decoding().succeedEffect("", O.none())
      yield* asserts
        .decoding()
        .failEffect("2026-02-31", "Closed on is not a date. Write it as year, month and day: 2026-03-04.")
    })
  )

  it("keeps the fixture Encoded types equal to the schemas", () => {
    expectTypeOf<SupplierForm.Encoded>().toEqualTypeOf<typeof SupplierForm.Encoded>()
    expectTypeOf<Supplier.Encoded>().toEqualTypeOf<typeof Supplier.Encoded>()
  })
})

describe("what a raw error says of the whole form", () => {
  it("reads the first issue a form-level validator said of no box, as TanStack groups them", () => {
    assertSome(
      formSentence({ "": [{ message: "Choose one standing." }, "Try again."], name: [{ message: "Check the name." }] }),
      plainSentence("Choose one standing.")
    )
    assertNone(formSentence({ name: [{ message: "Check the name." }] }))
  })

  it("keeps a FormSentence, reads text or an error's message as a plain sentence, and says nothing of anything else", () => {
    const said = FormSentence.make({ sentence: "That did not go through.", reference: O.some("ref-1") })
    assertSome(formSentence(said), said)
    assertSome(formSentence("Check the name."), plainSentence("Check the name."))
    assertSome(formSentence(new Error("The server refused it.")), plainSentence("The server refused it."))
    assertNone(formSentence(42))
    assertNone(formSentence(undefined))
  })
})
