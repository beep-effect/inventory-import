/**
 * A small file of items and three members, for the tests over the in-memory twins: no sample file, no database.
 *
 * @packageDocumentation
 */

import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import * as English from "@beep/locale/English"
import { ReaderLocale } from "@beep/locale/ReaderLocale"
import { UnknownValue } from "@beep/schema/Wire"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type { UploadNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { TakeBackRequest } from "@inventory/catalog-contract/Import/Press.payload"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { UploadChunk } from "@inventory/catalog-contract/Staging/Upload.payload"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { UploadHead } from "@inventory/catalog-contract/Staging/values/UploadHead.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import type { ItemPages } from "@inventory/catalog-domain/Item/ItemPages.port"
import type { ItemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import * as CreateItem from "@inventory/catalog-domain/Item/commands/CreateItem.command"
import type { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import { columnLetter } from "@inventory/catalog-domain/Reading/SheetLayout.rules"
import { emptyText } from "@inventory/catalog-domain/Review/CellReading.rules"
import type { Forbidden } from "@inventory/kernel/AccessError"
import { CurrentActor } from "@inventory/kernel/Actor"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { Role } from "@inventory/kernel/Role"
import { StorageUnavailable } from "@inventory/kernel/Storage"

const member: {
  (name: string, role: Role, organization: string): (id: string) => Member
  (id: string, name: string, role: Role, organization: string): Member
} = dual(4, (id: string, name: string, role: Role, organization: string): Member =>
  Member.make({
    id: MemberId.make(id),
    name,
    role,
    organizationId: OrganizationId.make(organization),
    organizationName: organization === "org_prairie" ? "Example Works (test)" : "Sample Supply Co. (test)"
  })
)

export const dana = member("mem_dana", "Dana Whitfield", "admin", "org_prairie")
export const marcus = member("mem_marcus", "Marcus Oyelaran", "editor", "org_prairie")
export const priya = member("mem_priya", "Priya Raman", "viewer", "org_prairie")
export const elena = member("mem_elena", "Elena Sokolova", "admin", "org_northline")

/** Runs an effect as `who`. */
export const as =
  (who: Member) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, Exclude<R, CurrentActor | ReaderLocale>> =>
    Effect.provideContext(
      effect,
      Context.make(CurrentActor, who).pipe(
        Context.add(
          ReaderLocale,
          ReaderLocale.of({ reader: English.formatters.reader, formatters: English.formatters })
        )
      )
    )

const headings = ["sku", "name", "description", "category", "uom", "unit_cost", "quantity_on_hand"] as const

/** One row of the test file: its cells by heading; a heading left out is an empty cell. */
export type Line = Partial<Record<(typeof headings)[number], string>>

/**
 * A staged CSV of `lines` under `headings`, the first data row being row 2: what a test stages instead of a file. A
 * heading a line leaves out is an empty cell, as a CSV row that stops short reads.
 */
export const stagedTableOf = <H extends string>(input: {
  readonly fileName: string
  readonly headings: ReadonlyArray<H>
  readonly lines: ReadonlyArray<Partial<Record<H, string>>>
}): StagedTable => {
  const blank = R.fromIterableWith(input.headings, (heading) => [heading, emptyText] as const)
  return StagedTable.make({
    fileName: input.fileName,
    kind: "Csv",
    sheet: O.none(),
    headerRowNumber: 1,
    columns: A.map(input.headings, (label, index) => StagedColumn.make({ index, letter: columnLetter(index), label })),
    notes: [],
    rows: A.map(input.lines, (line, index) => {
      const cells = { ...blank, ...line }
      return {
        rowNumber: index + 2,
        cells: A.map(input.headings, (heading) => StagedCell.make({ text: cells[heading], shown: O.none() }))
      }
    })
  })
}

/** A staged file with the given rows under the seven headings, the first data row being row 2. */
export const tableOf = (input: { readonly fileName: string; readonly lines: ReadonlyArray<Line> }): StagedTable =>
  stagedTableOf({ ...input, headings })

/** Five rows: three that are ready, one with no name (cannot import), one whose category is not a category. */
export const fiveLines: ReadonlyArray<Line> = [
  {
    sku: "AAA-0001",
    name: "Oak Crate",
    description: "Oak crate for general use.",
    category: "packaging",
    uom: "EA",
    unit_cost: "12.50",
    quantity_on_hand: "10"
  },
  { sku: "AAA-0002", name: "Steel Bolt", category: "components", uom: "BX", unit_cost: "3", quantity_on_hand: "200" },
  {
    sku: "AAA-0003",
    name: "Nylon Rope",
    category: "raw-materials",
    uom: "M",
    unit_cost: "0.75",
    quantity_on_hand: "40"
  },
  {
    sku: "AAA-0004",
    name: "",
    description: "Copper plate for general use.",
    category: "raw-materials",
    uom: "KG",
    unit_cost: "8",
    quantity_on_hand: "5"
  },
  { sku: "AAA-0005", name: "Brass Hook", category: "Misc", uom: "EA", unit_cost: "1.20", quantity_on_hand: "7" }
]

let uploads = 0

// The keys the uploads of this run have taken.
const taken = MutableHashSet.empty<UploadKey>()

// An upload key drawn from the contract's schema that no upload of this run has taken: the same draws on every run,
// seeded by the count of uploads so far.
const nextUploadKey = Effect.fnUntraced(function* (
  seed: number
): Effect.fn.Return<UploadKey, Cause.NoSuchElementError> {
  const drawn = yield* Arbitrary.sampleEffect(Arbitrary.schema(UploadKey), { count: 64, seed }).pipe(Effect.orDie)
  const key = yield* Effect.fromOption(A.findFirst(drawn, (one) => !MutableHashSet.has(taken, one)))
  MutableHashSet.add(taken, key)
  return key
})

/** Stages `table` through the upload endpoints, as the screen does, and answers the import it became. */
export const stage = Effect.fnUntraced(function* (
  table: StagedTable
): Effect.fn.Return<
  ImportView,
  FileProblem | Forbidden | Cause.NoSuchElementError | UploadNotFound | StorageUnavailable,
  Effect.Services<typeof importsEndpoints> | CurrentActor
> {
  const imports = yield* importsEndpoints
  const { rows, ...head } = table
  uploads += 1
  const key = yield* nextUploadKey(uploads)
  const begun = yield* (
    imports
      .beginUpload({
        payload: {
          key,
          head: UploadHead.make(head),
          rowCount: rows.length,
          chunkCount: 1
        }
      })
      // The key was drawn for this table alone: a refusal of it is a broken test.
      .pipe(Effect.catchTag("UploadKeyReused", Effect.die))
  )
  const { id } = yield* Effect.fromResult(begun)
  const put = yield* imports.putChunk({ params: { id }, payload: UploadChunk.make({ seq: 0, rows }) })
  yield* Effect.fromResult(put)
  const finished = yield* imports.finishUpload({ params: { id } })
  return yield* Effect.fromResult(finished)
})

/**
 * A new press of Confirm, spread into `ConfirmRequest.make`: its own id, and what it names of the import. The
 * model over the twins reads neither `seen` nor `shown`, so only the id matters here.
 */
export const confirmPress = () => ({ commandId: ConfirmId.make(SecureRandom.uuidV4Unsafe()), seen: 0, shown: "" })

/** A new press of Take back, over the twins. */
export const takeBackPress = (): TakeBackRequest =>
  TakeBackRequest.make({ commandId: SecureRandom.uuidV4Unsafe(), seen: 0 })

/** `ItemRows`' store behind a gate, and the two moves of the gate. */
export type HeldItemRows = {
  /** The store and its records, as `itemRowsMemory` gives them, behind the gate, and the pages read from them. */
  readonly layer: Layer.Layer<ItemRowStore | ItemPages | ItemRowsMemory>
  /** Shuts the gate: each write of `ItemRows` is refused as storage unavailable, so the projection does not advance. */
  readonly hold: Effect.Effect<void>
  /** Opens the gate: the next write goes through. */
  readonly letThrough: Effect.Effect<void>
}

/**
 * `ItemRows` held back on demand, for a test of what waits for it. A refused batch is handed again only when the
 * organization's next item event reaches the projection: after `letThrough`, send `nudgeOf` the organization.
 */
export const heldItemRows = Effect.fnUntraced(function* (): Effect.fn.Return<HeldItemRows> {
  const open = yield* Ref.make(true)
  const layer = ItemRowStore.pipe(
    Effect.service,
    Effect.map((inner) => {
      const write: Context.Service.Shape<typeof ItemRowStore>["write"] = dual(
        2,
        (writes: ReadonlyArray<ItemRowWrite>, organization: string): Effect.Effect<void, StorageUnavailable> =>
          open.pipe(
            Ref.get,
            Effect.flatMap((through) =>
              through ? inner.write(writes, organization) : Effect.fail(StorageUnavailable.make({ during: "Write" }))
            )
          )
      )
      return ItemRowStore.of({ ...inner, write })
    }),
    Layer.effect(ItemRowStore),
    Layer.provideMerge(itemRowsMemory)
  )
  return { layer, hold: Ref.set(open, false), letThrough: Ref.set(open, true) }
})

/**
 * The creation of an item of the organization no import wrote, made from `item` under its own SKU: its event reaches
 * `ItemRows` under the organization's key, so a batch the gate refused is handed again.
 */
export const nudgeOf = Effect.fnUntraced(function* (input: {
  readonly organizationId: string
  readonly item: ItemFields
}): Effect.fn.Return<CreateItem.Command> {
  const sku = "ZZZ-0001"
  const fields = yield* ItemFields.FromJson.encodeEffect(ItemFields.make(Struct.assign(input.item, { sku }))).pipe(
    Effect.orDie
  )
  return CreateItem.Command.make({
    organizationId: input.organizationId,
    sku,
    fields,
    version: "nudge",
    importId: ImportId.make("00000000-0000-4000-8000-0000000000ff"),
    confirm: "nudge",
    row: 1,
    part: 0
  })
})

/**
 * Every item of the acting member's organization, by SKU, as the import store holds them: what `GET /items` answered
 * before that read became the catalog's model's `ItemsBySku`.
 */
export const storedOfActor = Effect.fn("test.storedOfActor")(function* (): Effect.fn.Return<
  ReadonlyArray<StoredItem>,
  StorageUnavailable,
  CurrentActor | ImportStore
> {
  const actor = yield* CurrentActor
  const store = yield* ImportStore
  return yield* store.items(actor.organizationId)
})

/**
 * An item's whole record as a create carries it, the text the Items page's queries read back: a component
 * counted in each, at the cost and quantity given.
 */
const recordFields = (input: {
  readonly sku: string
  readonly name: string
  readonly unitCost: string
  readonly quantityOnHand: number
}): ItemFields.Encoded => ({
  sku: input.sku,
  name: input.name,
  description: null,
  category: "Components",
  uom: "EA",
  unitCost: input.unitCost,
  quantityOnHand: input.quantityOnHand,
  reorderPoint: null,
  stocking: { kind: "Active" },
  lotTracked: false,
  tags: [],
  firstReceivedOn: null,
  dimensions: null,
  vendors: []
})

/** A complete stored record, including the fields an edit cannot send. */
export const recordOf = (
  input: Parameters<typeof recordFields>[0] & { readonly vendors?: ItemFields.Encoded["vendors"] }
): string =>
  Effect.runSync(
    UnknownValue.FromJson.encodeEffect(Struct.assign(recordFields(input), Struct.pick(input, ["vendors"])))
  )

/** The corresponding edit, which names the item separately. */
export const valuesOf = (input: Omit<Parameters<typeof recordFields>[0], "sku">): string => {
  const values = Struct.omit(recordFields({ ...input, sku: "BLT-0042" }), ["sku", "tags", "dimensions", "vendors"])
  return Effect.runSync(UnknownValue.FromJson.encodeEffect(values))
}
