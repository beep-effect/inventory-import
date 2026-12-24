/**
 * The item editor's form, declared from schemas: a codec for each box, read with the import's own readers in the
 * sentences the editor has always said, the one rule over two boxes, and the values they become. The revision is not
 * a box: the editor adds the revision of the item it is open on as it saves, so a save answered meanwhile is the base
 * of the next. The one thing not to break: a box is read as the import reads a file's cell, so an edit cannot store
 * what a file could not.
 *
 * @packageDocumentation
 */

import type * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import * as English from "@beep/locale/English"
import type { WordsShape } from "@beep/locale/Words"

import { ItemEdit, maxDescriptionLength } from "@inventory/catalog-contract/Item/Item.read"
import { maxAisleLabelLength } from "@inventory/catalog-contract/Item/values/AisleLabel.value"
import { Count } from "@inventory/catalog-contract/Item/values/Count.value"
import { IsoDate } from "@inventory/catalog-contract/Item/values/IsoDate.value"
import { maxNameLength } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { discontinuedOn, isActive, stockingOf } from "@inventory/catalog-contract/Item/values/Stocking.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { UnitCost, costDigits } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { Uom } from "@inventory/catalog-contract/Item/values/Uom.value"
import { Category } from "@inventory/catalog-contract/values/Category.value"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { readCount, readDate, readUnitCost } from "@inventory/catalog-domain/Review/CellReading.rules"
import { cellValue, isBlank } from "@inventory/catalog-domain/Review/CellRules.rules"
import type { NotSentElsewhere } from "@inventory/client/Member.runtime"
import { across, fieldCodec } from "@inventory/form/Form.rules"

import { catalogFormsFor } from "../Catalog/CatalogForms.runtime.ts"
import { $I } from "../internal/identity.ts"
import { EditorNumber, editorNumbers } from "./EditorNumber.catalog.ts"

const count = new Intl.NumberFormat("en-US")

/** A box that may be left empty: none when it is, read when something is typed, else the sentence. */
const emptyOr =
  <A>(reading: { readonly read: (text: string) => O.Option<A>; readonly sentence: string }) =>
  (text: string): Result.Result<O.Option<A>, string> =>
    isBlank(text)
      ? Result.succeed(O.none())
      : reading.read(text).pipe(
          Result.fromOption(() => reading.sentence),
          Result.map(O.some)
        )

/** What a box that may be empty shows: nothing for none. */
const shownOrBlank = <A>(value: O.Option<A>): string =>
  O.match(value, { onNone: () => "", onSome: (held) => `${held}` })

/**
 * What the name box says when it is empty.
 *
 * @category constants
 */
export const nameEmpty = "Name is empty. Every item needs a name."

/**
 * What the name box says of a name longer than an item's may be.
 *
 * @category constants
 */
export const nameTooLong = `Name is longer than ${maxNameLength} characters. Shorten it.`

/**
 * What the description box says of a description longer than an edit may hold: its length and the limit.
 *
 * @category formatting
 */
export const descriptionTooLong = (length: number): string =>
  `Description is ${count.format(length)} characters long. It can hold ${count.format(maxDescriptionLength)}: shorten it.`

/**
 * What the aisle label box says of a label longer than an item's may be: its length and the limit.
 *
 * @category formatting
 */
export const aisleLabelTooLong = (length: number): string =>
  `Aisle label is ${count.format(length)} characters long. It can hold ${count.format(maxAisleLabelLength)}: shorten it.`

/**
 * What the unit cost box says of what is not an amount.
 *
 * @category constants
 */
export const costUnread =
  "Unit cost is not an amount in dollars with up to 4 decimals. Write it as digits, for example 12.50."

/**
 * What the quantity box says when it is empty: it is never read as 0.
 *
 * @category constants
 */
export const quantityEmpty = "Quantity on hand is empty. Write it as digits, for example 120, or 0 when there is none."

/**
 * What the quantity box says of what is not a whole number.
 *
 * @category constants
 */
export const quantityUnread = "Quantity on hand is not a whole number. Write it as digits, for example 120."

/**
 * What the reorder point box says of what is not a whole number.
 *
 * @category constants
 */
export const reorderUnread = "Reorder point is not a whole number. Write it as digits, or leave it empty."

/**
 * What the first received box says of what is not a date.
 *
 * @category constants
 */
export const receivedUnread = "First received is not a date. Write it as year, month and day: 2026-03-04."

/**
 * What the discontinued box says of what is not a date.
 *
 * @category constants
 */
export const discontinuedUnread = "Discontinued on is not a date. Write it as year, month and day: 2026-03-04."

/**
 * What the Active switch says of an active item with a discontinued date.
 *
 * @category constants
 */
export const activeAndDiscontinued =
  "A discontinued item cannot be active. Switch Active off, or clear the discontinued date."

/** The name as typed, its spaces off, 1 to 120 characters. */
const NameField = fieldCodec(S.String)({
  read: (text) => {
    const name = cellValue(text)
    return Str.isEmpty(name)
      ? Result.fail(nameEmpty)
      : name.length > maxNameLength
        ? Result.fail(nameTooLong)
        : Result.succeed(name)
  },
  show: identity
})

/** The description as typed, its spaces off; none when the box is empty. */
const DescriptionField = fieldCodec(S.Option(S.String))({
  read: (text) => {
    const description = cellValue(text)
    return description.length > maxDescriptionLength
      ? Result.fail(descriptionTooLong(description.length))
      : Result.succeed(Str.isEmpty(description) ? O.none() : O.some(description))
  },
  show: shownOrBlank
})

/** The aisle label as typed, its spaces off; none when the box is empty. */
const AisleLabelField = fieldCodec(S.Option(S.String))({
  read: (text) => {
    const label = cellValue(text)
    return label.length > maxAisleLabelLength
      ? Result.fail(aisleLabelTooLong(label.length))
      : Result.succeed(Str.isEmpty(label) ? O.none() : O.some(label))
  },
  show: shownOrBlank
})

/** A cost typed as digits, read as the import reads a cell: the digits it holds. */
const CostField = fieldCodec(S.toType(UnitCost))({
  read: (text) => Result.fromOption(readUnitCost(text), () => costUnread),
  show: costDigits
})

/** The quantity on hand: an empty box is refused, never read as 0. */
const QuantityField = fieldCodec(Count)({
  read: (text) =>
    isBlank(text) ? Result.fail(quantityEmpty) : Result.fromOption(readCount(text), () => quantityUnread),
  show: (quantity) => `${quantity}`
})

/** The reorder point; none when the box is empty. */
const ReorderPointField = fieldCodec(S.Option(Count))({
  read: emptyOr({ read: readCount, sentence: reorderUnread }),
  show: shownOrBlank
})

/** The day the item was first received; none when the box is empty. */
const FirstReceivedField = fieldCodec(IsoDate.pipe(S.toType, S.Option))({
  read: emptyOr({ read: readDate, sentence: receivedUnread }),
  show: O.match({ onNone: () => "", onSome: DateTime.formatIsoDateUtc })
})

/** The day the item was discontinued; none when the box is empty. */
const DiscontinuedField = fieldCodec(IsoDate.pipe(S.toType, S.Option))({
  read: emptyOr({ read: readDate, sentence: discontinuedUnread }),
  show: O.match({ onNone: () => "", onSome: DateTime.formatIsoDateUtc })
})

/**
 * The item editor's boxes, each read as the import reads a cell
 *
 * **Details**
 *
 * Optional boxes stay blank for none, and a new item starts active and not lot-tracked.
 *
 * @see {@link ItemBoxes.Encoded} for fields such as `name` and `category`
 * @category models
 */
export class ItemBoxes extends S.Opaque<ItemBoxes, { readonly brand: unique symbol }>()(
  S.Struct({
    name: NameField.annotateKey({ description: "The name, as typed" }),
    category: Category.annotateKey({ description: "The category chosen" }),
    uom: Uom.annotateKey({ description: "The unit of measure chosen" }),
    unitCost: CostField.annotateKey({ description: "The unit cost, as digits" }),
    quantityOnHand: QuantityField.annotateKey({ description: "The quantity on hand, as digits" }),
    isActive: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the item is active" }),
      S.withConstructorDefault(Effect.succeed(true))
    ),
    lotTracked: S.Boolean.pipe(
      S.annotateKey({ description: "Whether stock is tracked by lot" }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    description: DescriptionField.annotateKey({ description: "The description, blank for none" }),
    reorderPoint: ReorderPointField.annotateKey({ description: "The reorder point, blank for none" }),
    firstReceivedOn: FirstReceivedField.annotateKey({ description: "The received date, blank for none" }),
    discontinuedOn: DiscontinuedField.annotateKey({ description: "The discontinued date, blank for none" }),
    aisleLabel: AisleLabelField.annotateKey({ description: "The aisle label, blank for none" })
  }).pipe($I.annotate("ItemBoxes", { description: "The item editor's boxes, each read as the import reads a cell" }))
) {
  static readonly encodeResult = S.encodeResult(this)
}

export declare namespace ItemBoxes {
  /**
   * What the item editor holds as typed: the text of each box and the choices as they are.
   *
   * @see {@link ItemBoxes} for the schema that checks fields such as `name` and `category`
   * @category models
   */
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
    readonly aisleLabel: string
  }
}

/**
 * The plain values one item should have after an edit, read from the editor's boxes
 *
 * **Details**
 *
 * The values an item has after an edit, without the revision it is made on and the SKU it names: what the editor's
 * boxes read into.
 *
 * @see {@link EditedItem.Encoded} for the edit fields without the revision and SKU
 * @category models
 */
export class EditedItem extends S.Opaque<EditedItem, { readonly brand: unique symbol }>()(
  ItemEdit.mapFields(Struct.omit(["revision", "sku"])).pipe(
    $I.annotate("EditedItem", {
      description: "The plain values one item should have after an edit, read from the editor's boxes"
    })
  )
) {}

export declare namespace EditedItem {
  /**
   * `EditedItem` as it is encoded: the edit on the wire, without its revision and its SKU.
   *
   * @see {@link EditedItem} for the schema that checks the edit fields without the revision and SKU
   * @category models
   */
  export interface Encoded extends Omit<ItemEdit.Encoded, "revision" | "sku"> {}
}

/**
 * The item editor's boxes read into an edit, with the active flag and discontinued date combined into stocking
 *
 * **Details**
 *
 * The encoded side is what the form holds. The edit uses the same schema the server checks.
 *
 * @category models
 */
const editValues = {
  decode: ({ isActive, discontinuedOn, ...read }: Pick<ItemBoxes, keyof ItemBoxes.Encoded>) =>
    EditedItem.makeEffect({ ...read, stocking: stockingOf({ isActive, discontinuedOn }) }),
  encode: ({ stocking, ...edited }: EditedItem) =>
    ItemBoxes.makeEffect({ ...edited, isActive: isActive(stocking), discontinuedOn: discontinuedOn(stocking) })
}

/**
 * The item editor's boxes read into an edit, with the active flag and discontinued date combined into stocking
 *
 * **Details**
 *
 * The form decodes {@link ItemBoxes} into an {@link EditedItem}.
 *
 * @see {@link ItemEditForm.Encoded} for the `ItemBoxes.Encoded` input for ItemEditForm
 * @category models
 */
export const ItemEditForm = ItemBoxes.pipe(
  S.decodeTo(S.toType(EditedItem), SchemaTransformation.transformEffect(editValues)),
  $I.annotate("ItemEditForm", {
    description:
      "The item editor's boxes read into an edit, with the active flag and discontinued date combined into stocking"
  })
)

export type ItemEditForm = typeof ItemEditForm.Type

export declare namespace ItemEditForm {
  /**
   * The values as typed in the editor, with the fields of {@link ItemBoxes.Encoded}.
   *
   * @see {@link ItemEditForm} for the schema that checks the `ItemBoxes.Encoded` input for ItemEditForm
   * @category models
   */
  export type Encoded = ItemBoxes.Encoded
}

/**
 * The rule over two boxes: read from what was typed, so it is said with the boxes' own problems.
 *
 * @category constants
 */
export const itemAcross = [
  across<ItemBoxes.Encoded>()("isActive", (typed) =>
    typed.isActive && !isBlank(typed.discontinuedOn) ? O.some(activeAndDiscontinued) : O.none()
  )
]

/**
 * The boxes a stored item opens with: each of its values written as its box shows it, the codec's own direction back.
 * Encoded through the boxes alone, not through the edit's schema, which would also check them: an item an import stored
 * with a description longer than an edit may hold still opens, and its box says so on Save.
 *
 * **Details**
 *
 * A stored cost of 12.50 opens in its edit box as “12.5”; the box holds the editable digits.
 *
 * @category converting
 */
export const encodeBoxesOf = (item: StoredItem): Result.Result<ItemBoxes.Encoded, S.SchemaError> =>
  ItemBoxes.encodeResult(
    ItemBoxes.make({
      name: item.name,
      description: item.description,
      category: item.category,
      uom: item.uom,
      unitCost: item.unitCost,
      quantityOnHand: item.quantityOnHand,
      reorderPoint: item.reorderPoint,
      isActive: isActive(item.stocking),
      lotTracked: item.lotTracked,
      firstReceivedOn: item.firstReceivedOn,
      discontinuedOn: discontinuedOn(item.stocking),
      aisleLabel: item.aisleLabel
    })
  )

/**
 * The opening values of a stored item, for use in an Effect.
 *
 * @category converting
 */
export const boxesOf = (item: StoredItem): Effect.Effect<ItemBoxes.Encoded, S.SchemaError> =>
  Effect.fromResult(encodeBoxesOf(item))

/**
 * Keeps a typed value only where it differs from the encoded value the editor opened with.
 *
 * @category combinators
 */
export const keepChangedBoxes: {
  /**
   * Data-last. Refreshing quantity the editor never changed.
   *
   * **Example** (Refreshing quantity the editor never changed)
   *
   * ```ts
   * import { keepChangedBoxes, itemEditForm } from "./ItemEdit.form.ts"
   * const opened = itemEditForm.blank({ name: "Bolts", category: "Components", uom: "BX", unitCost: "2", quantityOnHand: "5", isActive: true, lotTracked: false, description: "", reorderPoint: "", firstReceivedOn: "", discontinuedOn: "", aisleLabel: "" })
   *
   * keepChangedBoxes(opened, { ...opened, quantityOnHand: "8" })(opened).quantityOnHand // => "8"
   * ```
   */
  (opened: ItemBoxes.Encoded, latest: ItemBoxes.Encoded): (typed: ItemBoxes.Encoded) => ItemBoxes.Encoded
  /**
   * Data-first. Keeping the name typed before a concurrent save.
   *
   * **Example** (Keeping the name typed before a concurrent save)
   *
   * ```ts
   * import { keepChangedBoxes, itemEditForm } from "./ItemEdit.form.ts"
   * const opened = itemEditForm.blank({ name: "Bolts", category: "Components", uom: "BX", unitCost: "2", quantityOnHand: "5", isActive: true, lotTracked: false, description: "", reorderPoint: "", firstReceivedOn: "", discontinuedOn: "", aisleLabel: "" })
   *
   * keepChangedBoxes({ ...opened, name: "Bolts M6" }, opened, { ...opened, name: "Fasteners" }).name // => "Bolts M6"
   * ```
   */
  (typed: ItemBoxes.Encoded, opened: ItemBoxes.Encoded, latest: ItemBoxes.Encoded): ItemBoxes.Encoded
} = dual(3, (typed: ItemBoxes.Encoded, opened: ItemBoxes.Encoded, latest: ItemBoxes.Encoded): ItemBoxes.Encoded => {
  const keep = <K extends keyof ItemBoxes.Encoded>(box: K): ItemBoxes.Encoded[K] =>
    typed[box] === opened[box] ? latest[box] : typed[box]
  return {
    name: keep("name"),
    category: keep("category"),
    uom: keep("uom"),
    unitCost: keep("unitCost"),
    quantityOnHand: keep("quantityOnHand"),
    isActive: keep("isActive"),
    lotTracked: keep("lotTracked"),
    description: keep("description"),
    reorderPoint: keep("reorderPoint"),
    firstReceivedOn: keep("firstReceivedOn"),
    discontinuedOn: keep("discontinuedOn"),
    aisleLabel: keep("aisleLabel")
  }
})

/**
 * What a save of an item can fail with: encoding the edit, a command refusal, or a switch of member before delivery.
 *
 * @category models
 */
export type ItemSaveFailure =
  | Effect.Error<ReturnType<Context.Service.Shape<typeof CatalogMemberApi.Client>["EditItem"]>>
  | NotSentElsewhere
  | S.SchemaError

/**
 * An edit read from the form and the exact boxes submitted
 *
 * **Details**
 *
 * What the item editor's Save hands on: the values read, and what was typed, for "Edit again" if it is refused.
 *
 * @see {@link ItemSaving.Encoded} for the `edited` and `typed` fields
 * @category models
 */
export class ItemSaving extends S.Opaque<ItemSaving, { readonly brand: unique symbol }>()(
  S.Struct({ edited: EditedItem, typed: S.toEncoded(ItemBoxes) }).pipe(
    $I.annotate("ItemSaving", {
      description: "An edit read from the form and the exact boxes submitted"
    })
  )
) {}

export declare namespace ItemSaving {
  /**
   * The encoded form accepted by the `ItemSaving` schema, with `edited`, `typed`.
   *
   * @see {@link ItemSaving} for the schema that checks the `edited` and `typed` fields
   * @category models
   */
  export interface Encoded {
    readonly edited: EditedItem.Encoded
    readonly typed: ItemBoxes.Encoded
  }
}

/**
 * The item editor's form. Its submit only reads: the save is the editor's, shown at once and answered later
 * (`editItem`), so a refusal comes back after the form has closed and is put on its boxes when "Edit again" opens it.
 * Its failure is that save's, written by hand, so `refusal` reads the save's cause.
 *
 * @category constructors
 */
export const itemEditFormFor = (words: WordsShape) => {
  const say = words.say(editorNumbers)
  const schema =
    words.tag === English.words.tag
      ? ItemEditForm
      : ItemBoxes.mapFields((fields) => ({
          ...fields,
          unitCost: fieldCodec(S.toType(UnitCost))({
            read: (text) =>
              Result.fromOption(readUnitCost(text), () => say(EditorNumber.cases.Cost.make({ example: "8.5" }))),
            show: costDigits
          }),
          quantityOnHand: fieldCodec(Count)({
            read: (text) => Result.fromOption(readCount(text), () => say(EditorNumber.cases.Quantity.make({}))),
            show: String
          }),
          reorderPoint: fieldCodec(S.Option(Count))({
            read: emptyOr({ read: readCount, sentence: say(EditorNumber.cases.Reorder.make({})) }),
            show: shownOrBlank
          })
        })).pipe(
          S.decodeTo(
            S.toType(EditedItem),
            SchemaTransformation.transformEffect<EditedItem, Pick<ItemBoxes, keyof ItemBoxes.Encoded>>(editValues)
          )
        )
  return catalogFormsFor(words).make({
    schema,
    across: itemAcross,
    submit: dual(
      2,
      (
        edited: ItemEditForm,
        { values }: { readonly values: ItemEditForm.Encoded }
      ): Effect.Effect<ItemSaving, ItemSaveFailure> => Effect.succeed(ItemSaving.make({ edited, typed: values }))
    )
  })
}

/**
 * The item editor form with English field validation.
 *
 * @category constants
 */
export const itemEditForm = itemEditFormFor(English.words)
