/**
 * The item editor's complete state and the form it opens: a closed editor holds no optional pieces.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { discontinuedOn, isActive } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { costDigits } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { Uom } from "@inventory/catalog-contract/Item/values/Uom.value"
import { Category } from "@inventory/catalog-contract/values/Category.value"

/** Text fields of an edit form, including the blank starting value of each optional box. */
export class EditorForm extends S.Opaque<EditorForm, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.annotateKey({ description: "The name as typed" }),
    category: Category.annotateKey({ description: "The category selected in the form" }),
    uom: Uom.annotateKey({ description: "The unit selected in the form" }),
    unitCost: S.String.annotateKey({ description: "The unit cost as typed" }),
    quantityOnHand: S.String.annotateKey({ description: "The quantity as typed" }),
    isActive: S.Boolean.annotateKey({ description: "The active choice" }),
    lotTracked: S.Boolean.annotateKey({ description: "The lot tracking choice" }),
    description: S.String.pipe(
      S.annotateKey({ description: "The description, blank when the item has none" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    reorderPoint: S.String.pipe(
      S.annotateKey({ description: "The reorder point, blank when the item has none" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    firstReceivedOn: S.String.pipe(
      S.annotateKey({ description: "The received date, blank when the item has none" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    discontinuedOn: S.String.pipe(
      S.annotateKey({ description: "The discontinued date, blank when the item has none" }),
      S.withConstructorDefault(Effect.succeed(""))
    )
  }).annotate({ description: "The text and choices in one item's edit form" })
) {}
export declare namespace EditorForm {
  export interface Encoded {
    readonly name: string
    readonly category: Category.Encoded
    readonly uom: Uom.Encoded
    readonly unitCost: string
    readonly quantityOnHand: string
    readonly isActive: boolean
    readonly lotTracked: boolean
    readonly description: string
    readonly reorderPoint: string
    readonly firstReceivedOn: string
    readonly discontinuedOn: string
  }
}

/** Opens a complete form from a stored item without replacing any entered value. */
export const formOf = (item: StoredItem): EditorForm => {
  const initial = EditorForm.make({
    name: item.name,
    category: item.category,
    uom: item.uom,
    unitCost: costDigits(item.unitCost),
    quantityOnHand: `${item.quantityOnHand}`,
    isActive: isActive(item.stocking),
    lotTracked: item.lotTracked
  })
  const described = O.match(item.description, {
    onNone: () => initial,
    onSome: (description) => EditorForm.make({ ...initial, description })
  })
  const reordered = O.match(item.reorderPoint, {
    onNone: () => described,
    onSome: (point) => EditorForm.make({ ...described, reorderPoint: `${point}` })
  })
  const received = O.match(item.firstReceivedOn, {
    onNone: () => reordered,
    onSome: (firstReceivedOn) => EditorForm.make({ ...reordered, firstReceivedOn })
  })
  return O.match(discontinuedOn(item.stocking), {
    onNone: () => received,
    onSome: (discontinuedOn) => EditorForm.make({ ...received, discontinuedOn })
  })
}

export const EditorState = S.TaggedUnion({
  Closed: {},
  Open: {
    base: S.Opaque<StoredItem>()(StoredItem.annotateKey({ description: "The item and revision this form edits" })),
    form: EditorForm.annotateKey({ description: "All fields as entered" }).pipe(S.Opaque<EditorForm>()),
    problems: S.Record(S.String, S.String).annotateKey({ description: "Reasons to repair fields before saving" }),
    notice: S.Option(S.String).annotateKey({ description: "Why another person changed the item before this save" })
  }
}).annotate({ description: "An item editor is closed, or open with its required item and typed form" })
export type EditorState = typeof EditorState.Type
export declare namespace EditorState {
  export type Closed = Extract<EditorState, { readonly _tag: "Closed" }>
  export namespace Closed {
    export interface Encoded {
      readonly _tag: "Closed"
    }
  }
  export type Open = Extract<EditorState, { readonly _tag: "Open" }>
  export namespace Open {
    export interface Encoded {
      readonly _tag: "Open"
      readonly base: StoredItem.Encoded
      readonly form: EditorForm.Encoded
      readonly problems: Readonly<Record<string, string>>
      readonly notice: O.Option<string>
    }
  }
  export type Encoded = Closed.Encoded | Open.Encoded
}

export type OpenEditor = EditorState.Open
