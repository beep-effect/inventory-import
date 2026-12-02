---
type: History
title: "The two-form test for row 37"
description: The test that proves each form of one definition ends with its own result when two are saved at once, written for part 34's concurrent submit and carried to row 37.
from: goals/quality-shortlist-build
---

# The two-form test for row 37

Part 34 (#671) built a concurrent shared submit atom for `@inventory/form`'s finding 10, with this test. The test
passed. Then the concurrent atom was dropped: it stopped `Atom.Reset` letting go of an attempt on its way
([decision](../decisions/2026-12-01-the-shared-form-submit-stays-one-run-at-a-time.md)). Row 37 gives each mounted
form its own submit and press atoms (`submitOf(form)`), so the test goes there. It is written for
`packages/foundation/ui-system/form/test/Form.test.ts`, using that file's `forms`, `supplierForm`, `base`, `good`,
`NameTaken` and `mount`, and it needs `import * as Deferred from "effect/Deferred"` and
`import * as Exit from "effect/Exit"`.

With per-form atoms, each `registry.set(definition.submit, …)` below becomes a write to that form's own atom, and
the test also checks each form's own `waiting`.

As written for the shared atom, it fails without `{ concurrent: true }`: the second Save interrupts the first, so
`interrupted` holds "Taken" and the refused form gets no refusal.

```ts
  it.effect(
    "ends two forms of one definition saved at once each with its own result, neither interrupted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const gate = Deferred.makeUnsafe<void>()
      const interrupted: Array<string> = []
      const definition = forms.make({
        schema: SupplierForm,
        submit: dual(
          2,
          (supplier: SupplierForm, { values }: { readonly values: SupplierValues }): Effect.Effect<string, NameTaken> =>
            Deferred.await(gate).pipe(
              Effect.andThen(
                values.name === "Taken" ? Effect.fail(NameTaken.make({ taken: values.name })) : Effect.succeed(supplier.name)
              ),
              Effect.onInterrupt(() => Effect.sync(() => interrupted.push(values.name)))
            )
        ),
        refused: { NameTaken: (error) => [{ path: "name", message: `${error.taken} is another supplier's name.` }] }
      })
      const registry = yield* Effect.acquireRelease(
        Effect.sync(() => AtomRegistry.make()),
        (registry) => Effect.sync(() => registry.dispose())
      )
      yield* AtomRegistry.mount(registry, definition.submit)
      const draft = (values: SupplierValues) => {
        const form = new FormApi({ ...definition.options(values) })
        const name = new FieldApi({ form, name: "name" })
        return { form, name, values }
      }
      const refused = draft(supplierForm.blank({ ...base, name: "Taken" }))
      const accepted = draft(good)
      for (const open of [refused, accepted]) {
        yield* mount(() => open.form.mount())
        yield* mount(() => open.name.mount())
      }
      const doneRefused = vi.fn()
      const doneAccepted = vi.fn()
      registry.set(definition.submit, { values: refused.values, form: refused.form, onDone: doneRefused })
      registry.set(definition.submit, { values: accepted.values, form: accepted.form, onDone: doneAccepted })
      Deferred.doneUnsafe(gate, Exit.void)
      yield* Effect.promise(() =>
        vi.waitFor(() => {
          expect(doneAccepted).toHaveBeenCalledExactlyOnceWith("Acme Foam")
          expect(refused.form.getFieldMeta("name")?.errorMap.onServer).toBe("Taken is another supplier's name.")
        })
      )
      expect(doneRefused).not.toHaveBeenCalled()
      expect(accepted.form.getFieldMeta("name")?.errorMap.onServer).toBeUndefined()
      expect(accepted.form.state.errorMap.onServer).toBeUndefined()
      expect(interrupted).toStrictEqual([])
    })
  )
```
