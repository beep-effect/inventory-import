/**
 * The vendor lines a person can add, correct or remove in a reviewed cell.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { PlusIcon, Trash2Icon } from "lucide-react"

import { readerWording } from "@inventory/client/Reader.atoms"
import { formStateOf } from "@inventory/form/Form.atoms"
import { noProblems } from "@inventory/form/values/Problems.value"
import { Button } from "@inventory/ui/components/button"
import { FieldError, FieldLegend, FieldSet } from "@inventory/ui/components/field"
import { Label } from "@inventory/ui/components/label"
import { RadioGroup, RadioGroupItem } from "@inventory/ui/components/radio-group"

import { vendorsDraft } from "./CellDrafts.rules.ts"
import { CellFormActions } from "./CellFormActions.component.tsx"
import { readerVendorsForm } from "./CellForms.atoms.ts"
import { firstSentence } from "./CellForms.rules.ts"
import { ReviewScreen, reviewScreen } from "./ReviewScreen.catalog.ts"
import { maxVendors } from "./Vendors.form.ts"
import type { VendorDraft } from "./values/VendorDraft.value.ts"
import { emptyVendor } from "./values/VendorDraft.value.ts"

/**
 * The vendor cell to edit and the callback that receives the saved text.
 *
 * @category models
 */
export type VendorsFormProps = { readonly value: string; readonly onSave: (cell: string) => void }

/** The line marked preferred, as the radio group names it: its place, or "" when none is. */
const preferredOf = (lines: ReadonlyArray<VendorDraft.Encoded>): string =>
  O.match(
    A.findFirstIndex(lines, (line) => line.preferred),
    { onNone: () => "", onSome: (at) => `${at}` }
  )

/**
 * Up to three vendors, each with a name, its SKU, a unit cost and a lead time, one of them preferred; or none.
 *
 * @category constructors
 */
export function VendorsForm(props: VendorsFormProps) {
  const vendorsForm = useAtomValue(readerVendorsForm)
  const say = useAtomValue(readerWording).say(reviewScreen)
  const c = ReviewScreen.cases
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
            <RadioGroup aria-label={say(c.PreferredVendor.make({}))} value={preferred} onValueChange={choose}>
              {A.map(lines.state.value, (_, at) => (
                <div key={at} className="border-b pb-3">
                  <FieldSet>
                    <FieldLegend variant="label">{say(c.VendorNumber.make({ number: at + 1 }))}</FieldLegend>
                    <div className="grid grid-cols-2 gap-2">
                      <form.AppField name={`vendors[${at}].name`}>
                        {(field) => <field.TextField label={say(c.FieldName.make({}))} autoComplete="off" touch />}
                      </form.AppField>
                      <form.AppField name={`vendors[${at}].sku`}>
                        {(field) => <field.TextField label={say(c.VendorSku.make({}))} autoComplete="off" touch />}
                      </form.AppField>
                      <form.AppField name={`vendors[${at}].cost`}>
                        {(field) => (
                          <field.TextField
                            label={say(c.FieldUnitCost.make({}))}
                            inputMode="decimal"
                            autoComplete="off"
                            touch
                          />
                        )}
                      </form.AppField>
                      <form.AppField name={`vendors[${at}].lead`}>
                        {(field) => (
                          <field.TextField
                            label={say(c.LeadTime.make({}))}
                            inputMode="numeric"
                            autoComplete="off"
                            touch
                          />
                        )}
                      </form.AppField>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <Label className="min-h-8 max-md:min-h-11">
                        <RadioGroupItem value={`${at}`} />
                        {say(c.Preferred.make({}))}
                      </Label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="max-md:h-11"
                        onClick={() => lines.removeValue(at)}
                      >
                        <Trash2Icon aria-hidden />
                        {say(c.RemoveVendor.make({ number: at + 1 }))}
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
                {say(c.AddVendor.make({}))}
              </Button>
            )}
          </>
        )}
      </form.AppField>
      <CellFormActions subject="Vendors" onSave={props.onSave} />
    </form>
  )
}
