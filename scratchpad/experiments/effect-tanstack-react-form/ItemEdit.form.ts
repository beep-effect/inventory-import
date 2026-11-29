/**
 * The item editor's form, declared from schemas: what its eleven boxes hold, the rules that read them (the import's
 * own readers, and `readItemForm`'s sentences), and the edit they become. `ItemEdit.test.ts` holds it equal to
 * `readItemForm`, the rule written by hand that it is to replace.
 *
 * @packageDocumentation
 */
import { ItemEdit, maxDescriptionLength, maxNameLength } from "@inventory/catalog-contract/Item/Item.read"
import { Uom } from "@inventory/catalog-contract/Item/values/Uom.value"
import { Category } from "@inventory/catalog-contract/values/Category.value"
import { readCount, readDate, readDecimal } from "@inventory/catalog-domain/Review/CellReading.rules"
import { cellValue, isBlank } from "@inventory/catalog-domain/Review/CellRules.rules"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

const blankText = S.String.pipe(S.withConstructorDefault(Effect.succeed("")))

const count = new Intl.NumberFormat("en-US")

/** One rule of the boxes: the box it is about, and its sentence when the box cannot be read. */
const rule = <Values>(box: keyof Values & string, problem: (values: Values) => O.Option<string>) =>
  S.makeFilter((values: Values) =>
    O.match(problem(values), { onNone: () => undefined, onSome: (issue) => ({ path: [box], issue }) })
  )

const unless = (holds: boolean, sentence: string): O.Option<string> => (holds ? O.none() : O.some(sentence))

/** A box that may be left empty: read when something is typed. */
const emptyOr = (text: string, read: (text: string) => O.Option<unknown>): boolean => isBlank(text) || O.isSome(read(text))

const boxes = S.Struct({
  revision: S.Int.annotateKey({ description: "The revision of the item the form was opened on" }),
  name: S.String.annotateKey({ description: "The name as typed" }),
  category: Category.annotateKey({ description: "The category selected" }),
  uom: Uom.annotateKey({ description: "The unit selected" }),
  unitCost: S.String.annotateKey({ description: "The unit cost as typed" }),
  quantityOnHand: S.String.annotateKey({ description: "The quantity as typed" }),
  isActive: S.Boolean.pipe(
    S.annotateKey({ description: "The active choice" }),
    S.withConstructorDefault(Effect.succeed(true))
  ),
  lotTracked: S.Boolean.pipe(
    S.annotateKey({ description: "The lot tracking choice" }),
    S.withConstructorDefault(Effect.succeed(false))
  ),
  description: blankText.annotateKey({ description: "The description, blank when the item has none" }),
  reorderPoint: blankText.annotateKey({ description: "The reorder point, blank when the item has none" }),
  firstReceivedOn: blankText.annotateKey({ description: "The received date, blank when the item has none" }),
  discontinuedOn: blankText.annotateKey({ description: "The discontinued date, blank when the item has none" })
})

type Boxes = typeof boxes.Type

/**
 * What the item editor's boxes hold, and every rule of them. Each rule is a check of the whole form that names its
 * box, so all of them are said at once, the one across two boxes (active and discontinued) included.
 */
export const ItemBoxes = boxes
  .check(
    rule<Boxes>("name", ({ name }) =>
      Str.isEmpty(cellValue(name))
        ? O.some("Name is empty. Every item needs a name.")
        : unless(cellValue(name).length <= maxNameLength, `Name is longer than ${maxNameLength} characters. Shorten it.`)
    ),
    rule<Boxes>("description", ({ description }) => {
      const length = cellValue(description).length
      return unless(
        length <= maxDescriptionLength,
        `Description is ${count.format(length)} characters long. It can hold ${count.format(maxDescriptionLength)}: shorten it.`
      )
    }),
    rule<Boxes>("unitCost", ({ unitCost }) =>
      unless(
        O.isSome(readDecimal(unitCost)),
        "Unit cost is not an amount in dollars with up to 4 decimals. Write it as digits, for example 12.50."
      )
    ),
    rule<Boxes>("quantityOnHand", ({ quantityOnHand }) =>
      isBlank(quantityOnHand)
        ? O.some("Quantity on hand is empty. Write it as digits, for example 120, or 0 when there is none.")
        : unless(
            O.isSome(readCount(quantityOnHand)),
            "Quantity on hand is not a whole number. Write it as digits, for example 120."
          )
    ),
    rule<Boxes>("reorderPoint", ({ reorderPoint }) =>
      unless(emptyOr(reorderPoint, readCount), "Reorder point is not a whole number. Write it as digits, or leave it empty.")
    ),
    rule<Boxes>("firstReceivedOn", ({ firstReceivedOn }) =>
      unless(
        emptyOr(firstReceivedOn, readDate),
        "First received is not a date. Write it as year, month and day: 2026-03-04."
      )
    ),
    rule<Boxes>("discontinuedOn", ({ discontinuedOn }) =>
      unless(
        emptyOr(discontinuedOn, readDate),
        "Discontinued on is not a date. Write it as year, month and day: 2026-03-04."
      )
    ),
    rule<Boxes>("isActive", ({ isActive, discontinuedOn }) =>
      unless(
        !(isActive && !isBlank(discontinuedOn)),
        "A discontinued item cannot be active. Switch Active off, or clear the discontinued date."
      )
    )
  )
  .annotate({ identifier: "ItemBoxes", description: "The text and choices in one item's edit form" })
export type ItemBoxes = typeof ItemBoxes.Type

const orNull = <A>(text: string, read: (text: string) => O.Option<A>): A | null =>
  isBlank(text) ? null : O.getOrNull(read(text))

const stocking = (isActive: boolean, discontinuedOn: string | null): ItemEdit.Encoded["stocking"] =>
  discontinuedOn === null ? { kind: isActive ? "active" : "inactive" } : { kind: "discontinued", on: discontinuedOn }

/**
 * The boxes read into the edit that is sent. The rules above have passed when this runs, so each reader finds its
 * value; the edit's own schema then checks what was read, as the server will.
 */
export const ItemEditForm = ItemBoxes.pipe(
  S.decodeTo(
    ItemEdit,
    SchemaTransformation.transform({
      decode: (typed: ItemBoxes): ItemEdit.Encoded => {
        const description = cellValue(typed.description)
        const discontinuedOn = orNull(typed.discontinuedOn, readDate)
        return {
          revision: typed.revision,
          name: cellValue(typed.name),
          description: Str.isEmpty(description) ? null : description,
          category: typed.category,
          uom: typed.uom,
          unitCost: O.getOrElse(readDecimal(typed.unitCost), () => typed.unitCost),
          quantityOnHand: O.getOrElse(readCount(typed.quantityOnHand), () => Number.NaN),
          reorderPoint: orNull(typed.reorderPoint, readCount),
          stocking: stocking(typed.isActive, discontinuedOn),
          lotTracked: typed.lotTracked,
          firstReceivedOn: orNull(typed.firstReceivedOn, readDate)
        }
      },
      encode: (edit: ItemEdit.Encoded): ItemBoxes => ({
        revision: edit.revision,
        name: edit.name,
        description: edit.description ?? "",
        category: edit.category,
        uom: edit.uom,
        unitCost: edit.unitCost,
        quantityOnHand: `${edit.quantityOnHand}`,
        reorderPoint: edit.reorderPoint === null ? "" : `${edit.reorderPoint}`,
        isActive: edit.stocking.kind === "active",
        lotTracked: edit.lotTracked,
        firstReceivedOn: edit.firstReceivedOn ?? "",
        discontinuedOn: edit.stocking.kind === "discontinued" ? edit.stocking.on : ""
      })
    })
  )
)
