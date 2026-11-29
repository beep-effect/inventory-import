/** The item editor's eleven boxes on TanStack Form, drawn from the form defined in `ItemEditor.atoms.ts`. */
import { useAtomSet, useAtomValue } from "@effect/atom-react"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"
import { FieldGroup } from "@inventory/ui/components/field"
import { uoms } from "@inventory/catalog-contract/Item/values/Uom.value"
import { categories } from "@inventory/catalog-contract/values/Category.value"
import * as O from "effect/Option"
import * as R from "effect/Record"
import { formState } from "./Form.ts"
import type { Problems } from "./Form.ts"
import { Editor, editor, itemForm, openOn, refused, saving, stored } from "./ItemEditor.atoms.ts"
import type { ItemValues } from "./ItemEdit.form.ts"

const closed = Editor.cases.Closed.make({})

const EditForm = (props: { readonly initial: ItemValues; readonly problems: Problems }) => {
  const form = itemForm.useForm({ initial: props.initial, problems: props.problems })
  const setEditor = useAtomSet(editor)
  // Read through an atom, not from TanStack's hook: the bridge the experiment asks about.
  const changed = useAtomValue(formState(form), (state) => state.isDirty)
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.AppForm>
        <FieldGroup>
          <form.FormProblem title="Not saved" />
          <form.AppField name="name">{(field) => <field.TextField label="Name" />}</form.AppField>
          <div className="grid grid-cols-2 gap-4">
            <form.AppField name="category">
              {(field) => <field.ChoiceField label="Category" choices={categories} />}
            </form.AppField>
            <form.AppField name="uom">
              {(field) => <field.ChoiceField label="Unit of measure" choices={uoms} />}
            </form.AppField>
            <form.AppField name="unitCost">
              {(field) => <field.TextField label="Unit cost" inputMode="decimal" />}
            </form.AppField>
            <form.AppField name="quantityOnHand">
              {(field) => <field.TextField label="Quantity on hand" inputMode="numeric" />}
            </form.AppField>
            <form.AppField name="reorderPoint">
              {(field) => <field.TextField label="Reorder point" inputMode="numeric" />}
            </form.AppField>
            <form.AppField name="firstReceivedOn">
              {(field) => <field.TextField label="First received" hint="Year, month and day" />}
            </form.AppField>
            <form.AppField name="discontinuedOn">
              {(field) => <field.TextField label="Discontinued on" hint="Year, month and day" />}
            </form.AppField>
          </div>
          <form.AppField name="isActive">{(field) => <field.SwitchField label="Active" />}</form.AppField>
          <form.AppField name="lotTracked">{(field) => <field.SwitchField label="Lot tracked" />}</form.AppField>
          <form.AppField name="description">{(field) => <field.LongTextField label="Description" />}</form.AppField>
        </FieldGroup>
        <div className="flex items-center justify-end gap-2">
          <span className="mr-auto text-sm text-muted-foreground" data-testid="changed">
            {changed ? "Changed, not saved" : "Nothing changed"}
          </span>
          <Button type="button" variant="outline" onClick={() => setEditor(closed)}>
            Cancel
          </Button>
          <form.SubmitButton>Save item</form.SubmitButton>
        </div>
      </form.AppForm>
    </form>
  )
}

const Stored = (props: { readonly item: ItemValues }) => (
  <dl className="grid grid-cols-[10rem_1fr] gap-x-4 gap-y-1 text-sm tabular-nums" data-testid="stored">
    <dt className="text-muted-foreground">Name</dt>
    <dd>{props.item.name}</dd>
    <dt className="text-muted-foreground">Category, unit</dt>
    <dd>
      {props.item.category}, {props.item.uom}
    </dd>
    <dt className="text-muted-foreground">Unit cost</dt>
    <dd>{props.item.unitCost}</dd>
    <dt className="text-muted-foreground">Quantity on hand</dt>
    <dd>{props.item.quantityOnHand}</dd>
    <dt className="text-muted-foreground">Reorder point</dt>
    <dd>{props.item.reorderPoint === "" ? "Not set" : props.item.reorderPoint}</dd>
    <dt className="text-muted-foreground">Description</dt>
    <dd>{props.item.description === "" ? "Not set" : props.item.description}</dd>
    <dt className="text-muted-foreground">Revision</dt>
    <dd>{props.item.revision}</dd>
  </dl>
)

export const ItemEditorScreen = () => {
  const item = useAtomValue(stored)
  const state = useAtomValue(editor)
  const setEditor = useAtomSet(editor)
  const onItsWay = useAtomValue(saving)
  const refusal = useAtomValue(refused)
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 p-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold">effect-tanstack-react-form</h1>
        <p className="text-sm text-muted-foreground">
          The server here refuses the name Taken, a description with an angle bracket, and a quantity over 100,000.
        </p>
      </header>
      <section className="flex flex-col gap-3">
        <Stored item={item} />
        <p className="text-sm text-muted-foreground" data-testid="saving">
          {onItsWay ? "Saving" : "Stored"}
        </p>
        {O.match(refusal, {
          onNone: () => null,
          onSome: ({ typed, cause }) => {
            const problems = itemForm.refusal(cause)
            return (
              <Alert variant="destructive">
                <AlertTitle>{typed.name} was not saved.</AlertTitle>
                <AlertDescription>
                  {O.getOrElse(problems.form, () => `${R.size(problems.fields)} box needs a change.`)}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setEditor(Editor.cases.Open.make({ initial: typed, problems }))}
                  >
                    Edit again
                  </Button>
                </AlertDescription>
              </Alert>
            )
          }
        })}
      </section>
      {Editor.match(state, {
        Closed: () => (
          <div>
            <Button onClick={() => setEditor(openOn(item))}>Edit item</Button>
          </div>
        ),
        Open: ({ initial, problems }) => <EditForm initial={initial} problems={problems} />
      })}
    </main>
  )
}
