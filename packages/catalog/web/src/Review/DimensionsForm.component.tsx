/**
 * The measurement boxes and unit choice for a dimensions cell.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"

import { Dimensions } from "@inventory/catalog-contract/Item/values/Dimensions.value"
import { readerWording } from "@inventory/client/Reader.atoms"
import { noProblems } from "@inventory/form/values/Problems.value"

import { dimensionsDraft } from "./CellDrafts.rules.ts"
import { CellFormActions } from "./CellFormActions.component.tsx"
import { readerDimensionsForm } from "./CellForms.atoms.ts"
import { ReviewScreen, reviewScreen } from "./ReviewScreen.catalog.ts"

/**
 * The dimension text to edit and the callback that receives the saved cell.
 *
 * @category models
 */
export type DimensionsFormProps = { readonly value: string; readonly onSave: (cell: string) => void }

/**
 * Length, width, height and their unit, saved as the cell's JSON once the three read; or no dimensions at all.
 *
 * @category constructors
 */
export function DimensionsForm(props: DimensionsFormProps) {
  const dimensionsForm = useAtomValue(readerDimensionsForm)
  const say = useAtomValue(readerWording).say(reviewScreen)
  const c = ReviewScreen.cases
  const form = dimensionsForm.useForm({
    initial: dimensionsDraft(props.value),
    problems: noProblems,
    onDone: props.onSave
  })
  const save = dimensionsForm.useSave(form)
  return (
    <form className="flex flex-col gap-3" onSubmit={save}>
      <div className="grid grid-cols-2 gap-3">
        <form.AppField name="length">
          {(field) => (
            <field.TextField label={say(c.Length.make({}))} inputMode="decimal" autoComplete="off" autoFocus touch />
          )}
        </form.AppField>
        <form.AppField name="width">
          {(field) => <field.TextField label={say(c.Width.make({}))} inputMode="decimal" autoComplete="off" touch />}
        </form.AppField>
        <form.AppField name="height">
          {(field) => <field.TextField label={say(c.Height.make({}))} inputMode="decimal" autoComplete="off" touch />}
        </form.AppField>
        <form.AppField name="unit">
          {(field) => (
            <field.ChoiceField label={say(c.KindUom.make({}))} choices={Dimensions.fields.unit.literals} touch />
          )}
        </form.AppField>
      </div>
      <CellFormActions subject="Dimensions" onSave={props.onSave} />
    </form>
  )
}
