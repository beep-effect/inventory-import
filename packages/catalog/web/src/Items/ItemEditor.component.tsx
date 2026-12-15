/**
 * The item editor's dialog and its trigger in the Items table. The form reads the boxes and the editor's atoms
 * show the save in the row while the server answers.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { PencilIcon } from "lucide-react"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { uoms } from "@inventory/catalog-contract/Item/values/Uom.value"
import { categories, categoryWords } from "@inventory/catalog-contract/values/Category.value"
import { Code } from "@inventory/ui/Code.component"
import { NotSet } from "@inventory/ui/NotSet.component"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@inventory/ui/components/dialog"
import { FieldGroup } from "@inventory/ui/components/field"

import { itemEditorOf, keepDraftOf, openEditorOf, readerItemForm, saveEditorOf, saveOutOf } from "./ItemEditor.atoms.ts"
import * as ItemEditorState from "./ItemEditor.state.ts"
import { costOf, dimensionsText } from "./ItemText.rules.ts"

/** What only an import writes, shown and not changed here: the tags, the dimensions and every vendor. */
function ItemEditorFromTheFile(props: { readonly item: StoredItem }) {
  const { item } = props
  return (
    <dl className="flex flex-col gap-2 text-sm">
      <div className="flex gap-2">
        <dt className="w-24 shrink-0 text-muted-foreground">Tags</dt>
        <dd>{A.isReadonlyArrayEmpty(item.tags) ? <NotSet /> : A.join(item.tags, ", ")}</dd>
      </div>
      <div className="flex gap-2">
        <dt className="w-24 shrink-0 text-muted-foreground">Dimensions</dt>
        <dd className="tabular-nums">
          {O.match(item.dimensions, { onNone: () => <NotSet />, onSome: (size) => <>{dimensionsText(size)}</> })}
        </dd>
      </div>
      <div className="flex gap-2">
        <dt className="w-24 shrink-0 text-muted-foreground">Vendors</dt>
        <dd className="min-w-0 flex-1">
          {A.isReadonlyArrayEmpty(item.vendors) ? (
            <NotSet />
          ) : (
            <ul className="flex flex-col gap-1">
              {A.map(item.vendors, (vendor, index) => (
                <li key={`${vendor.vendorName}:${index}`}>
                  <span className="font-medium">{vendor.vendorName}</span>
                  {vendor.isPreferred ? " · preferred" : ""}
                  <span className="block text-muted-foreground tabular-nums">
                    {costOf(vendor.unitCost)}
                    {O.match(vendor.leadTimeDays, { onNone: () => "", onSome: (days) => ` · ${days} days` })}
                    {O.match(vendor.vendorSku, {
                      onNone: () => null,
                      onSome: (code) => (
                        <>
                          {" · "}
                          <Code>{code}</Code>
                        </>
                      )
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </dd>
      </div>
    </dl>
  )
}

/** The editor's boxes, opened on a stored item or on what the person typed before a refusal. */
function ItemEditorDialog({ base, initial, problems, notice }: ItemEditorState.State.Open) {
  const itemEditForm = useAtomValue(readerItemForm)
  const save = useAtomSet(saveEditorOf(base.id))
  const remember = useAtomSet(keepDraftOf(base.id))
  const form = itemEditForm.useForm({ initial, problems, onDone: save, onChange: remember })
  const onSubmit = itemEditForm.useSave(form)
  const waiting = useAtomValue(itemEditForm.submitOf(form), (state) => state.waiting)

  return (
    <form noValidate onSubmit={onSubmit}>
      <DialogHeader>
        <DialogTitle>Edit {base.name}</DialogTitle>
        <DialogDescription>
          SKU <Code>{base.sku}</Code> stays as it is. An item you change stays if its import is taken back.
        </DialogDescription>
      </DialogHeader>
      <form.AppForm>
        <FieldGroup className="my-4">
          {O.match(notice, {
            onNone: () => null,
            onSome: (notice) => (
              <Alert>
                <AlertTitle>Changed by someone else</AlertTitle>
                <AlertDescription>{notice}</AlertDescription>
              </Alert>
            )
          })}
          <form.AppField name="name">{(field) => <field.TextField label="Name" />}</form.AppField>
          <div className="grid grid-cols-2 gap-4">
            <form.AppField name="category">
              {(field) => (
                <field.ChoiceField
                  label="Category"
                  choices={categories}
                  labelOf={(category) => categoryWords[category]}
                />
              )}
            </form.AppField>
            <form.AppField name="uom">
              {(field) => <field.ChoiceField label="Unit of measure" choices={uoms} />}
            </form.AppField>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <form.AppField name="unitCost">
              {(field) => <field.TextField label="Unit cost ($)" inputMode="decimal" />}
            </form.AppField>
            <form.AppField name="quantityOnHand">
              {(field) => <field.TextField label="Qty on hand" inputMode="numeric" />}
            </form.AppField>
            <form.AppField name="reorderPoint">
              {(field) => <field.TextField label="Reorder point" inputMode="numeric" placeholder="Not set" />}
            </form.AppField>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <form.AppField name="firstReceivedOn">
              {(field) => <field.TextField label="First received" type="date" />}
            </form.AppField>
            <form.AppField name="discontinuedOn">
              {(field) => <field.TextField label="Discontinued" type="date" />}
            </form.AppField>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <form.AppField name="aisleLabel">
              {(field) => <field.TextField label="Aisle label" placeholder="Not set" />}
            </form.AppField>
            <form.AppField name="shelfCode">
              {(field) => <field.TextField label="Shelf code" placeholder="Not set" />}
            </form.AppField>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <form.AppField name="isActive">{(field) => <field.SwitchField label="Active" />}</form.AppField>
            <form.AppField name="lotTracked">{(field) => <field.SwitchField label="Lot tracked" />}</form.AppField>
          </div>
          <form.AppField name="description">
            {(field) => <field.LongTextField label="Description" rows={2} />}
          </form.AppField>
          <ItemEditorFromTheFile item={base} />
          <form.FormProblem title="Not saved" />
        </FieldGroup>
        <DialogFooter>
          <form.SubmitButton waiting={waiting}>Save</form.SubmitButton>
        </DialogFooter>
      </form.AppForm>
    </form>
  )
}

/** The item a trigger opens, and whether its save is on its way. */
type EditTriggerInput = { readonly item: StoredItem; readonly saving: boolean }

/** The phone card's Edit button, which reads Saving while the item's save is on its way. */
const editButton = ({ item, saving }: EditTriggerInput) => (
  <DialogTrigger render={<Button variant="outline" size="touch" disabled={saving} data-edit-item={item.id} />}>
    {saving ? "Saving" : "Edit"}
    <span className="sr-only"> {item.name}</span>
  </DialogTrigger>
)

/** The row's pencil, which reads Saving while the item's save is on its way. */
const pencilButton = ({ item, saving }: EditTriggerInput) => (
  <DialogTrigger
    render={
      <Button
        variant="ghost"
        size="icon-xs"
        title={`${saving ? "Saving" : "Edit"} ${item.name}`}
        disabled={saving}
        data-edit-item={item.id}
      />
    }
  >
    {saving ? <span className="text-xs">Saving</span> : <PencilIcon aria-hidden />}
    <span className="sr-only">{saving ? ` ${item.name}` : `Edit ${item.name}`}</span>
  </DialogTrigger>
)

/** The button that opens the editor, by the trigger a place asks for. */
const editTrigger = { Button: editButton, Icon: pencilButton }

/**
 * Changes an item from a pencil in its row or an Edit button on its phone card.
 *
 * @category models
 */
export type ItemEditorProps = { readonly item: StoredItem; readonly trigger: "Icon" | "Button" }

/**
 * Open an item’s edit form from its table row.
 *
 * @category constructors
 */
export function ItemEditor(props: ItemEditorProps) {
  const itemId = props.item.id
  const editor = useAtomValue(itemEditorOf(itemId))
  const setEditor = useAtomSet(itemEditorOf(itemId))
  const open = useAtomSet(openEditorOf(itemId))
  const saving = useAtomValue(saveOutOf(itemId))

  return (
    <Dialog
      open={ItemEditorState.State.guards.Open(editor)}
      onOpenChange={(next) => {
        if (next) open(props.item)
        else setEditor(ItemEditorState.Message.cases.Closed.make({}))
      }}
    >
      {editTrigger[props.trigger]({ item: props.item, saving })}
      {ItemEditorState.State.match(editor, {
        Closed: () => null,
        Open: (open) => (
          <DialogContent className="max-h-screen overflow-y-auto">
            <ItemEditorDialog {...open} />
          </DialogContent>
        )
      })}
    </Dialog>
  )
}
