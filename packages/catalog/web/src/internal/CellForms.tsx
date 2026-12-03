/**
 * The two cells of an item that hold JSON, fixed in a small form instead of as raw text: the dimensions popover and
 * the vendors popover, each drawn from its form (`Dimensions.form.ts`, `Vendors.form.ts`) with `@inventory/form`'s
 * fields. Save writes the cell back as the brief's own JSON through the panel's `save`; Remove writes an empty cell.
 * The one thing not to break: nothing is saved that the domain's readers (`readDimensions`, `readVendors`) would
 * refuse, and their sentence is what the person reads, under the box it is about.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"

import { PlusIcon, Trash2Icon } from "lucide-react"

import { Dimensions } from "@inventory/catalog-contract/Item/values/Dimensions.value"
import { formStateOf } from "@inventory/form/Form.atoms"
import { noProblems } from "@inventory/form/values/Problems.value"
import { Button } from "@inventory/ui/components/button"
import { FieldError, FieldLegend, FieldSet } from "@inventory/ui/components/field"
import { Label } from "@inventory/ui/components/label"
import { RadioGroup, RadioGroupItem } from "@inventory/ui/components/radio-group"

import { dimensionsForm } from "../Dimensions.form.ts"
import { maxVendors, vendorsForm } from "../Vendors.form.ts"
import type { VendorDraft } from "./cellDrafts.ts"
import { dimensionsDraft, emptyVendor, vendorsDraft } from "./cellDrafts.ts"

type CellFormProps = { readonly value: string; readonly onSave: (cell: string) => void }

const cellSubjects = { Dimensions: "dimensions", Vendors: "vendors" }

function CellFormActions(props: {
  readonly subject: keyof typeof cellSubjects
  readonly onSave: CellFormProps["onSave"]
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="submit" variant="secondary" size="sm" className="max-md:h-11">
        {"Save " + cellSubjects[props.subject]}
      </Button>
      <Button type="button" variant="outline" size="sm" className="max-md:h-11" onClick={() => props.onSave("")}>
        {"Remove " + cellSubjects[props.subject]}
      </Button>
    </div>
  )
}

/** Length, width, height and their unit, saved as the cell's JSON once the three read; or no dimensions at all. */
export function DimensionsForm(props: CellFormProps) {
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
          {(field) => <field.TextField label="Length" inputMode="decimal" autoComplete="off" autoFocus touch />}
        </form.AppField>
        <form.AppField name="width">
          {(field) => <field.TextField label="Width" inputMode="decimal" autoComplete="off" touch />}
        </form.AppField>
        <form.AppField name="height">
          {(field) => <field.TextField label="Height" inputMode="decimal" autoComplete="off" touch />}
        </form.AppField>
        <form.AppField name="unit">
          {(field) => <field.ChoiceField label="Unit" choices={Dimensions.fields.unit.literals} touch />}
        </form.AppField>
      </div>
      <CellFormActions subject="Dimensions" onSave={props.onSave} />
    </form>
  )
}

/** The line marked preferred, as the radio group names it: its place, or "" when none is. */
const preferredOf = (lines: ReadonlyArray<VendorDraft.Encoded>): string =>
  O.match(
    A.findFirstIndex(lines, (line) => line.preferred),
    { onNone: () => "", onSome: (at) => `${at}` }
  )

/** The first sentence TanStack holds for a field: a rule's issue or a refusal's sentence. */
const firstSentence = (errors: ReadonlyArray<unknown>): O.Option<string> =>
  A.findFirst(errors, (error) =>
    P.isString(error)
      ? O.some(error)
      : P.hasProperty(error, "message") && P.isString(error.message)
        ? O.some(error.message)
        : O.none()
  )

/** Up to three vendors, each with a name, its SKU, a unit cost and a lead time, one of them preferred; or none. */
export function VendorsForm(props: CellFormProps) {
  const found = vendorsDraft(props.value)
  const form = vendorsForm.useForm({
    initial: A.isReadonlyArrayEmpty(found) ? {} : { vendors: found },
    problems: noProblems,
    onDone: props.onSave
  })
  const save = vendorsForm.useSave(form)
  const preferred = useAtomValue(formStateOf(form), (state) => preferredOf(state.values.vendors))
  const choose = (next: string) =>
    A.forEach(form.state.values.vendors, (_, at) => form.setFieldValue(`vendors[${at}].preferred`, `${at}` === next))
  return (
    <form className="flex flex-col gap-3" onSubmit={save}>
      <form.AppField name="vendors" mode="array">
        {(lines) => (
          <>
            <RadioGroup aria-label="Preferred vendor" value={preferred} onValueChange={choose}>
              {A.map(lines.state.value, (_, at) => (
                <div key={at} className="border-b pb-3">
                  <FieldSet>
                    <FieldLegend variant="label">Vendor {at + 1}</FieldLegend>
                    <div className="grid grid-cols-2 gap-2">
                      <form.AppField name={`vendors[${at}].name`}>
                        {(field) => <field.TextField label="Name" autoComplete="off" touch />}
                      </form.AppField>
                      <form.AppField name={`vendors[${at}].sku`}>
                        {(field) => <field.TextField label="Vendor SKU" autoComplete="off" touch />}
                      </form.AppField>
                      <form.AppField name={`vendors[${at}].cost`}>
                        {(field) => <field.TextField label="Unit cost" inputMode="decimal" autoComplete="off" touch />}
                      </form.AppField>
                      <form.AppField name={`vendors[${at}].lead`}>
                        {(field) => (
                          <field.TextField label="Lead time (days)" inputMode="numeric" autoComplete="off" touch />
                        )}
                      </form.AppField>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <Label className="min-h-8 max-md:min-h-11">
                        <RadioGroupItem value={`${at}`} />
                        Preferred
                      </Label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="max-md:h-11"
                        onClick={() => lines.removeValue(at)}
                      >
                        <Trash2Icon aria-hidden />
                        Remove vendor {at + 1}
                      </Button>
                    </div>
                  </FieldSet>
                </div>
              ))}
            </RadioGroup>
            {O.match(firstSentence(lines.state.meta.errors), {
              onNone: () => null,
              onSome: (sentence) => <FieldError>{sentence}</FieldError>
            })}
            {lines.state.value.length >= maxVendors ? null : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="max-md:h-11"
                onClick={() => lines.handleChange(A.append(form.state.values.vendors, emptyVendor))}
              >
                <PlusIcon aria-hidden />
                Add a vendor
              </Button>
            )}
          </>
        )}
      </form.AppField>
      <CellFormActions subject="Vendors" onSave={props.onSave} />
    </form>
  )
}
