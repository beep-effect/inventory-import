/**
 * One item's life as stories on the model in memory: an import's confirm creates it, a second create adds nothing, a
 * later import replaces it only on the version its plan saw, and a take-back removes what its import created and puts
 * back what it replaced, each only while the item is as that import left it. An item changed since is kept and the
 * answer says so. A person's edit changes the record and the aisle label only on the version it names, and is refused
 * `ItemChanged`, carrying the item as it is, on any other. No rule of the model holds that a valid create, replace,
 * restore, removal or edit is taken; these stories do, and `StoryCoverage.test.ts` fails on a command or a rejection
 * of the item that none of them names.
 *
 * The one thing not to break: a story fails on a rejection no `rejected` names and on an event no `then` names, so a
 * step that must record nothing is followed by a `then` with no event.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { Story } from "@alchemy.run/domain/Story"

import { ModelItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ItemFilter } from "@inventory/catalog-contract/Item/values/ItemFilter.value"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { ItemSort } from "@inventory/catalog-contract/Item/values/ItemSort.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Catalog } from "@inventory/catalog-domain/Catalog.model"
import { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import { ItemNotFound } from "@inventory/catalog-domain/Item/Item.rejection"
import { editVersion } from "@inventory/catalog-domain/Item/ItemEdit.rules"
import * as CreateItem from "@inventory/catalog-domain/Item/commands/CreateItem.command"
import * as EditItem from "@inventory/catalog-domain/Item/commands/EditItem.command"
import { ItemChanged } from "@inventory/catalog-domain/Item/commands/EditItem.command"
import * as RemoveItem from "@inventory/catalog-domain/Item/commands/RemoveItem.command"
import * as ReplaceItem from "@inventory/catalog-domain/Item/commands/ReplaceItem.command"
import { ChangedSince } from "@inventory/catalog-domain/Item/commands/ReplaceItem.command"
import * as RestoreItem from "@inventory/catalog-domain/Item/commands/RestoreItem.command"
import * as ItemCreated from "@inventory/catalog-domain/Item/events/ItemCreated.event"
import * as ItemEdited from "@inventory/catalog-domain/Item/events/ItemEdited.event"
import * as ItemRemoved from "@inventory/catalog-domain/Item/events/ItemRemoved.event"
import * as ItemReplaced from "@inventory/catalog-domain/Item/events/ItemReplaced.event"
import * as ItemRestored from "@inventory/catalog-domain/Item/events/ItemRestored.event"
import { CreateVersion } from "@inventory/catalog-domain/Item/values/CreateVersion.value"
import { CreatedOn } from "@inventory/catalog-domain/Item/values/CreatedOn.value"
import { EditAudit } from "@inventory/catalog-domain/Item/values/EditAudit.value"

import { ItemFacets } from "../src/Item/ItemFacets.query.ts"
import { itemKeyOf } from "../src/Item/ItemText.schema.ts"
import { ItemsBySku } from "../src/Item/ItemsBySku.query.ts"
import { ItemsPage } from "../src/Item/ItemsPage.query.ts"
import { CatalogHandlersAnyone } from "./session.ts"
import { recordOf, valuesOf } from "./support.ts"

const story = Story.make(Catalog, { layer: CatalogHandlersAnyone })

const ana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "ana",
  name: "Ana",
  role: "editor",
  agent: O.none()
})
const dana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "dana",
  name: "Dana",
  role: "admin",
  agent: O.none()
})
const priya: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "priya",
  name: "Priya",
  role: "viewer",
  agent: O.none()
})
// An admin of the second organization: a role is no key to another organization's items.
const elena: Actor = Actor.make({
  organizationId: "org_northline",
  memberId: "elena",
  name: "Elena",
  role: "admin",
  agent: O.none()
})

// Two imports of Prairie: the first creates the bolt, the second replaces it.
const first = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
const second = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c56")
const third = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c57")

const prairie = { organizationId: "org_prairie", sku: "BLT-0042" }
const bolt = Item.ref(itemKeyOf(prairie))
// The same SKU in the second organization is another item.
const northline = { organizationId: "org_northline", sku: "BLT-0042" }
const theirBolt = Item.ref(itemKeyOf(northline))

// Whole records as the imports store them. An edit supplies only the mutable values.
const firstValues = { name: "Steel Bolt", unitCost: "3", quantityOnHand: 4 }
const thirdValues = { ...firstValues, name: "Steel Bolt M8 zinc", unitCost: "3.4" }
const asFirst = recordOf({ ...firstValues, sku: prairie.sku })
const asSecond = recordOf({ ...firstValues, sku: prairie.sku, name: "Steel Bolt M8", unitCost: "3.25" })
const asThird = recordOf({ ...thirdValues, sku: prairie.sku })

/** The first import's create of the bolt, from row 7 of its file, as version `v1`. */
const create = CreateItem.Command.make({
  ...prairie,
  fields: asFirst,
  version: "v1",
  importId: first,
  confirm: "confirm-1",
  row: 7,
  part: 0
})
/** What that create records when `by` sends it. */
const created = (by: Actor) =>
  ItemCreated.Event.make({
    organizationId: "org_prairie",
    createdBy: by.memberId,
    importId: first,
    confirm: "confirm-1",
    row: 7,
    part: 0,
    fields: asFirst,
    version: "v1"
  })
/** The second import's replace of the bolt, whose plan saw it at `v1`, as version `v2`. */
const replace = ReplaceItem.Command.make({
  ...prairie,
  expect: "v1",
  fields: asSecond,
  version: "v2",
  importId: second,
  confirm: "confirm-2"
})
/** What that replace records when `by` sends it: the new record, and the first import's put aside. */
const replaced = (by: Actor) =>
  ItemReplaced.Event.make({
    importId: second,
    confirm: "confirm-2",
    fields: asSecond,
    version: "v2",
    was: asFirst,
    wasVersion: "v1",
    by: by.memberId
  })
/** The take-back of the second import: put back what its replace put aside, if the bolt is still at `v2`. */
const restore = RestoreItem.Command.make({
  ...prairie,
  after: "v2",
  fields: asFirst,
  version: "v1",
  importId: second
})
/** The take-back of the first import: remove the bolt, if it is still at `v1`. */
const remove = RemoveItem.Command.make({ ...prairie, after: "v1", importId: first })

// The record after a person's edit of the first import's bolt: a new name and cost.
const editedValues = { ...firstValues, name: "Steel Bolt, zinc plated", unitCost: "3.1" }
const asEdited = recordOf({ ...editedValues, sku: prairie.sku })
/** A person's edit of the bolt they saw at `v1`: a new record, kept in aisle A-12, under its own command id. */
const edit = EditItem.Command.make({
  ...prairie,
  expect: "v1",
  values: valuesOf(editedValues),
  aisle: "A-12"
})
const firstPress = { commandId: "press/1/0" }
const firstEdit = editVersion({ ...firstPress, version: 1 })
const nextPress = { commandId: "press/2/0" }
const nextEdit = editVersion({ ...nextPress, version: 2 })
/** What that edit records when `by` sends it. */
const edited = (by: Actor) =>
  ItemEdited.Event.make({
    fields: asEdited,
    aisle: "A-12",
    version: firstEdit,
    by: by.memberId,
    audit: O.some(EditAudit.make({ operator: by.operator }))
  })
/** The bolt after that edit. */
const storedAsEdited = {
  status: "Stored",
  organizationId: "org_prairie",
  createdBy: "ana",
  fields: asEdited,
  aisle: "A-12",
  version: firstEdit
} as const

/** The bolt as the first import created it. */
const storedAsFirst = {
  status: "Stored",
  organizationId: "org_prairie",
  createdBy: "ana",
  fields: asFirst,
  aisle: "",
  version: "v1"
} as const

it.effect("a confirm's row creates its item: the record, its version, whose it is and where it came from", () =>
  story(
    Story.provide(CurrentActor, ana),
    Story.when(create),
    Story.then(bolt, created(ana)),
    Story.replied({ outcome: "Created" } as const),
    Story.state(bolt, storedAsFirst)
  )
)

it.effect(
  "a second create of a stored SKU records nothing and answers AlreadyThere, the same import's or another's",
  () =>
    story(
      Story.provide(CurrentActor, ana),
      Story.when(create),
      Story.then(bolt, created(ana)),
      // The same file imported again, by someone else.
      Story.provide(CurrentActor, dana),
      Story.when(
        CreateItem.Command.make({
          ...prairie,
          fields: asSecond,
          version: "v2",
          importId: second,
          confirm: "confirm-2",
          row: 3,
          part: 0
        })
      ),
      Story.then(bolt),
      Story.replied({ outcome: "AlreadyThere" } as const),
      Story.state(bolt, storedAsFirst)
    )
)

it.effect("the same SKU in another organization is another item", () =>
  story(
    Story.provide(CurrentActor, ana),
    Story.when(create),
    Story.then(bolt, created(ana)),
    Story.provide(CurrentActor, elena),
    Story.when(
      CreateItem.Command.make({
        ...northline,
        fields: asSecond,
        version: "n1",
        importId: third,
        confirm: "confirm-n",
        row: 2,
        part: 0
      })
    ),
    Story.then(
      theirBolt,
      ItemCreated.Event.make({
        organizationId: "org_northline",
        createdBy: "elena",
        importId: third,
        confirm: "confirm-n",
        row: 2,
        part: 0,
        fields: asSecond,
        version: "n1"
      })
    ),
    Story.replied({ outcome: "Created" } as const),
    Story.state(bolt, storedAsFirst)
  )
)

it.effect("a viewer creates, replaces, restores and removes nothing", () =>
  story(
    Story.provide(CurrentActor, priya),
    Story.when(create),
    Story.rejected(NotPermitted.make({ required: "editor" })),
    Story.then(bolt),
    Story.provide(CurrentActor, ana),
    Story.when(create),
    Story.then(bolt, created(ana)),
    Story.provide(CurrentActor, priya),
    Story.when(replace),
    Story.rejected(NotPermitted.make({ required: "editor" })),
    Story.when(restore),
    Story.rejected(NotPermitted.make({ required: "editor" })),
    Story.when(remove),
    Story.rejected(NotPermitted.make({ required: "editor" })),
    Story.when(edit),
    Story.rejected(NotPermitted.make({ required: "editor" })),
    Story.then(bolt),
    Story.state(bolt, storedAsFirst)
  )
)

it.effect("a member of another organization is answered as for an item that is not there, whatever they send", () =>
  story(
    // A create that names Prairie's key makes no item of Prairie's, stored there already or not.
    Story.provide(CurrentActor, elena),
    Story.when(create),
    Story.rejected(ItemNotFound.make({})),
    Story.then(bolt),
    Story.state(bolt, { status: "Absent" }),
    Story.provide(CurrentActor, ana),
    Story.when(create),
    Story.then(bolt, created(ana)),
    Story.provide(CurrentActor, elena),
    Story.when(create),
    Story.rejected(ItemNotFound.make({})),
    Story.when(replace),
    Story.rejected(ItemNotFound.make({})),
    Story.when(restore),
    Story.rejected(ItemNotFound.make({})),
    Story.when(remove),
    Story.rejected(ItemNotFound.make({})),
    Story.when(edit),
    Story.rejected(ItemNotFound.make({})),
    Story.then(bolt),
    Story.state(bolt, storedAsFirst),
    Story.state(theirBolt, { status: "Absent" })
  )
)

it.effect("an edit of a legacy item with two preferred vendors returns the intact record", () => {
  const preferred = { vendorName: "Acme", vendorSku: null, unitCost: "4.1", leadTimeDays: null, isPreferred: true }
  const fields = recordOf({
    ...firstValues,
    sku: prairie.sku,
    vendors: [preferred, { ...preferred, vendorName: "Second" }]
  })
  return story(
    Story.given(bolt, ItemCreated.Event.make(Struct.assign(created(ana), { fields }))),
    Story.provide(CurrentActor, dana),
    Story.when(edit, firstPress),
    Story.rejected(ItemChanged.make({ fields, aisle: "", version: "v1" })),
    Story.then(bolt)
  )
})

it.effect("an item that was never created is not replaced, and its restore and its removal answer Kept", () =>
  story(
    Story.provide(CurrentActor, ana),
    Story.when(replace),
    Story.rejected(ItemNotFound.make({})),
    // A take-back that finds no item is accepted and writes nothing.
    Story.when(restore),
    Story.then(bolt),
    Story.replied({ outcome: "Kept" } as const),
    Story.when(remove),
    Story.then(bolt),
    Story.replied({ outcome: "Kept" } as const),
    Story.state(bolt, { status: "Absent" })
  )
)

it.effect("a later import replaces the item on the version its plan saw, and the event keeps what it put aside", () =>
  story(
    Story.provide(CurrentActor, ana),
    Story.when(create),
    Story.then(bolt, created(ana)),
    Story.provide(CurrentActor, dana),
    Story.when(replace),
    Story.then(bolt, replaced(dana)),
    // Who created it stays: Ana.
    Story.state(bolt, {
      status: "Stored",
      organizationId: "org_prairie",
      createdBy: "ana",
      fields: asSecond,
      version: "v2"
    })
  )
)

it.effect("a replace whose plan saw another version is refused ChangedSince, naming the version there now", () =>
  story(
    Story.provide(CurrentActor, ana),
    Story.when(create),
    Story.then(bolt, created(ana)),
    Story.when(replace),
    Story.then(bolt, replaced(ana)),
    // A third import planned while the bolt was still at v1.
    Story.when(
      ReplaceItem.Command.make({
        ...prairie,
        expect: "v1",
        fields: asThird,
        version: "v3",
        importId: third,
        confirm: "confirm-3"
      })
    ),
    Story.rejected(ChangedSince.make({ version: "v2" })),
    Story.then(bolt),
    Story.state(bolt, { fields: asSecond, version: "v2" })
  )
)

it.effect(
  "created, replaced by a second import, the second taken back: the item is the first import's again, and the first can still remove it",
  () =>
    story(
      Story.provide(CurrentActor, ana),
      Story.when(create),
      Story.then(bolt, created(ana)),
      Story.when(replace),
      Story.then(bolt, replaced(ana)),
      // While the second import stands the first cannot remove the item: it is no longer as the first left it.
      Story.when(remove),
      Story.then(bolt),
      Story.replied({ outcome: "Kept" } as const),
      Story.when(restore),
      Story.then(bolt, ItemRestored.Event.make({ importId: second, fields: asFirst, version: "v1" })),
      Story.replied({ outcome: "Restored" } as const),
      Story.state(bolt, storedAsFirst),
      Story.when(remove),
      Story.then(bolt, ItemRemoved.Event.make({ importId: first })),
      Story.replied({ outcome: "Removed" } as const),
      Story.state(bolt, { status: "Removed", organizationId: "org_prairie" })
    )
)

it.effect("a restore of an item changed since its replace records nothing and answers Kept", () =>
  story(
    Story.provide(CurrentActor, ana),
    Story.when(create),
    Story.then(bolt, created(ana)),
    Story.when(replace),
    Story.then(bolt, replaced(ana)),
    // A third import replaces it again: the second's take-back no longer finds the item as it left it.
    Story.when(
      ReplaceItem.Command.make({
        ...prairie,
        expect: "v2",
        fields: asThird,
        version: "v3",
        importId: third,
        confirm: "confirm-3"
      })
    ),
    Story.then(
      bolt,
      ItemReplaced.Event.make({
        importId: third,
        confirm: "confirm-3",
        fields: asThird,
        version: "v3",
        was: asSecond,
        wasVersion: "v2",
        by: "ana"
      })
    ),
    Story.when(restore),
    Story.then(bolt),
    Story.replied({ outcome: "Kept" } as const),
    Story.state(bolt, { fields: asThird, version: "v3" })
  )
)

it.effect(
  "two replaces are taken back in turn, the latest first, each putting back the record and version before it",
  () =>
    story(
      Story.provide(CurrentActor, ana),
      Story.when(create),
      Story.then(bolt, created(ana)),
      Story.when(replace),
      Story.then(bolt, replaced(ana)),
      Story.when(
        ReplaceItem.Command.make({
          ...prairie,
          expect: "v2",
          fields: asThird,
          version: "v3",
          importId: third,
          confirm: "confirm-3"
        })
      ),
      Story.then(
        bolt,
        ItemReplaced.Event.make({
          importId: third,
          confirm: "confirm-3",
          fields: asThird,
          version: "v3",
          was: asSecond,
          wasVersion: "v2",
          by: "ana"
        })
      ),
      Story.when(
        RestoreItem.Command.make({ ...prairie, after: "v3", fields: asSecond, version: "v2", importId: third })
      ),
      Story.then(bolt, ItemRestored.Event.make({ importId: third, fields: asSecond, version: "v2" })),
      Story.replied({ outcome: "Restored" } as const),
      Story.when(restore),
      Story.then(bolt, ItemRestored.Event.make({ importId: second, fields: asFirst, version: "v1" })),
      Story.replied({ outcome: "Restored" } as const),
      Story.state(bolt, storedAsFirst)
    )
)

it.effect(
  "a removed item comes back only by a new create, and a late removal naming the old version keeps the new one",
  () =>
    story(
      Story.provide(CurrentActor, ana),
      Story.when(create),
      Story.then(bolt, created(ana)),
      Story.when(remove),
      Story.then(bolt, ItemRemoved.Event.make({ importId: first })),
      Story.replied({ outcome: "Removed" } as const),
      // Removed, it is not there for a replace; a restore and a second removal are accepted and write nothing.
      Story.when(replace),
      Story.rejected(ItemNotFound.make({})),
      Story.when(restore),
      Story.then(bolt),
      Story.replied({ outcome: "Kept" } as const),
      Story.when(remove),
      Story.then(bolt),
      Story.replied({ outcome: "Kept" } as const),
      Story.state(bolt, { status: "Removed", organizationId: "org_prairie" }),
      // The same file imported again, by Dana: a new create, a new version, a new creator.
      Story.provide(CurrentActor, dana),
      Story.when(
        CreateItem.Command.make({
          ...prairie,
          fields: asFirst,
          version: "v4",
          importId: third,
          confirm: "confirm-3",
          row: 7,
          part: 0
        })
      ),
      Story.then(
        bolt,
        ItemCreated.Event.make({
          organizationId: "org_prairie",
          createdBy: "dana",
          importId: third,
          confirm: "confirm-3",
          row: 7,
          part: 0,
          fields: asFirst,
          version: "v4"
        })
      ),
      Story.replied({ outcome: "Created" } as const),
      // A copy of the first import's removal, arriving late, names v1: the item is at v4 and stays.
      Story.when(remove),
      Story.then(bolt),
      Story.replied({ outcome: "Kept" } as const),
      Story.state(bolt, {
        status: "Stored",
        organizationId: "org_prairie",
        createdBy: "dana",
        fields: asFirst,
        version: "v4"
      })
    )
)

it.effect(
  "an edit on the version the person saw changes the record, the aisle label and the version, and says who",
  () =>
    story(
      Story.provide(CurrentActor, ana),
      Story.when(create),
      Story.then(bolt, created(ana)),
      Story.provide(CurrentActor, dana),
      Story.when(edit, firstPress),
      Story.then(bolt, edited(dana)),
      // Who created it stays: Ana.
      Story.state(bolt, storedAsEdited)
    )
)

it.effect("an edit returns a fresh non-import version and a no-op keeps it", () => {
  expect(firstEdit).toMatch(/^edit\//)
  expect(firstEdit).not.toBe(edit.expect)
  expect(S.decodeUnknownOption(CreateVersion)(firstEdit)).toEqual(O.none())
  return story(
    Story.provide(CurrentActor, ana),
    Story.when(create),
    Story.then(bolt, created(ana)),
    Story.when(edit, firstPress),
    Story.then(bolt, edited(ana)),
    Story.replied({ wrote: true, version: firstEdit }),
    Story.when(edit),
    Story.then(bolt),
    Story.replied({ wrote: false, version: firstEdit }),
    Story.state(bolt, storedAsEdited)
  )
})

it.effect("a different send on an old version with the same cost and aisle writes nothing", () =>
  story(
    Story.provide(CurrentActor, ana),
    Story.when(create),
    Story.then(bolt, created(ana)),
    Story.when(edit, firstPress),
    Story.then(bolt, edited(ana)),
    Story.when(
      EditItem.Command.make({
        ...prairie,
        expect: "v1",
        aisle: "A-12",
        values: valuesOf({ ...editedValues, unitCost: "3.10" })
      })
    ),
    Story.then(bolt),
    Story.state(bolt, storedAsEdited)
  )
)

it.effect(
  "an edit made on a version someone has changed since is refused ItemChanged, carrying the item as it is",
  () =>
    story(
      Story.provide(CurrentActor, ana),
      Story.when(create),
      Story.then(bolt, created(ana)),
      Story.when(edit, firstPress),
      Story.then(bolt, edited(ana)),
      // Dana was still looking at v1 when she changed the cost.
      Story.provide(CurrentActor, dana),
      Story.when(
        EditItem.Command.make({
          ...prairie,
          expect: "v1",
          values: valuesOf(thirdValues),
          aisle: ""
        })
      ),
      Story.rejected(ItemChanged.make({ fields: asEdited, aisle: "A-12", version: firstEdit })),
      Story.then(bolt),
      Story.state(bolt, storedAsEdited),
      // Made again on what is there, it is taken; an edit may take the aisle label away.
      Story.when(
        EditItem.Command.make({
          ...prairie,
          expect: firstEdit,
          values: valuesOf(thirdValues),
          aisle: ""
        }),
        nextPress
      ),
      Story.then(
        bolt,
        ItemEdited.Event.make({
          fields: asThird,
          aisle: "",
          version: nextEdit,
          by: "dana",
          audit: O.some(EditAudit.make({ operator: dana.operator }))
        })
      ),
      Story.state(bolt, { status: "Stored", createdBy: "ana", fields: asThird, aisle: "", version: nextEdit })
    )
)

it.effect("an item that was never created, or that a take-back removed, is not edited", () =>
  story(
    Story.provide(CurrentActor, ana),
    Story.when(edit),
    Story.rejected(ItemNotFound.make({})),
    Story.then(bolt),
    Story.state(bolt, { status: "Absent" }),
    Story.when(create),
    Story.then(bolt, created(ana)),
    Story.when(remove),
    Story.then(bolt, ItemRemoved.Event.make({ importId: first })),
    Story.replied({ outcome: "Removed" } as const),
    Story.when(edit),
    Story.rejected(ItemNotFound.make({})),
    Story.then(bolt),
    Story.state(bolt, { status: "Removed", organizationId: "org_prairie" })
  )
)

it.effect(
  "an edited item is kept by the take-back of the import that created it, and is not replaced on the old version",
  () =>
    story(
      Story.provide(CurrentActor, ana),
      Story.when(create),
      Story.then(bolt, created(ana)),
      Story.when(edit, firstPress),
      Story.then(bolt, edited(ana)),
      // The first import's take-back names v1: the item is no longer as that import left it.
      Story.when(remove),
      Story.then(bolt),
      Story.replied({ outcome: "Kept" } as const),
      // A second import planned while the bolt was at v1.
      Story.when(replace),
      Story.rejected(ChangedSince.make({ version: firstEdit })),
      Story.then(bolt),
      Story.state(bolt, storedAsEdited)
    )
)

it.effect("a later import's replace of an edited item, and its take-back, leave the aisle label the edit gave", () =>
  story(
    Story.provide(CurrentActor, ana),
    Story.when(create),
    Story.then(bolt, created(ana)),
    Story.when(edit, firstPress),
    Story.then(bolt, edited(ana)),
    Story.when(
      ReplaceItem.Command.make({
        ...prairie,
        expect: firstEdit,
        fields: asSecond,
        version: "v2",
        importId: second,
        confirm: "confirm-2"
      })
    ),
    Story.then(
      bolt,
      ItemReplaced.Event.make({
        importId: second,
        confirm: "confirm-2",
        fields: asSecond,
        version: "v2",
        was: asEdited,
        wasVersion: firstEdit,
        by: "ana"
      })
    ),
    Story.state(bolt, { fields: asSecond, aisle: "A-12", version: "v2" }),
    Story.when(
      RestoreItem.Command.make({ ...prairie, after: "v2", fields: asEdited, version: firstEdit, importId: second })
    ),
    Story.then(bolt, ItemRestored.Event.make({ importId: second, fields: asEdited, version: firstEdit })),
    Story.replied({ outcome: "Restored" } as const),
    Story.state(bolt, storedAsEdited)
  )
)

/** A create of a whole record for the Items page's stories, and the event it records when `by` sends it. */
const pageItem = (input: {
  readonly organizationId: string
  readonly sku: string
  readonly name: string
  readonly unitCost: string
  readonly row: number
}) => {
  const fields = recordOf({ sku: input.sku, name: input.name, unitCost: input.unitCost, quantityOnHand: 10 })
  const version = `confirm-q/${input.row}/0`
  return {
    ref: Item.ref(itemKeyOf(input)),
    command: CreateItem.Command.make({
      organizationId: input.organizationId,
      sku: input.sku,
      fields,
      version,
      importId: first,
      confirm: "confirm-q",
      row: input.row,
      part: 0
    }),
    created: (by: Actor) =>
      ItemCreated.Event.make({
        organizationId: input.organizationId,
        createdBy: by.memberId,
        importId: first,
        confirm: "confirm-q",
        row: input.row,
        part: 0,
        fields,
        version
      })
  }
}

const steelBolt = pageItem({
  organizationId: "org_prairie",
  sku: "BLT-0042",
  name: "Steel Bolt",
  unitCost: "3.25",
  row: 2
})
const hexNut = pageItem({ organizationId: "org_prairie", sku: "NUT-0007", name: "Hex Nut", unitCost: "0.40", row: 3 })
const dowelPin = pageItem({
  organizationId: "org_northline",
  sku: "PIN-0004",
  name: "Dowel Pin",
  unitCost: "1.10",
  row: 2
})

/** The first page of ten, sorted by name, narrowed by `filters`. */
const byName = (filters: ReadonlyArray<ItemFilter>): ItemQuery =>
  ItemQuery.make({
    page: 1,
    perPage: 10,
    sorting: [ItemSort.make({ id: "name", desc: false })],
    filters,
    joinOperator: "and",
    search: ""
  })

it.effect("the Items page's queries answer the signed-in organization's items, from the rows ItemRows wrote", () =>
  story(
    Story.provide(CurrentActor, ana),
    Story.when(steelBolt.command),
    Story.then(steelBolt.ref, steelBolt.created(ana)),
    Story.replied({ outcome: "Created" } as const),
    Story.when(hexNut.command),
    Story.then(hexNut.ref, hexNut.created(ana)),
    Story.replied({ outcome: "Created" } as const),
    Story.provide(CurrentActor, elena),
    Story.when(dowelPin.command),
    Story.then(dowelPin.ref, dowelPin.created(elena)),
    Story.replied({ outcome: "Created" } as const),
    Story.provide(CurrentActor, ana),
    // By name, Hex Nut first; the other organization's pin is in no answer of Ana's.
    Story.query(ItemsPage, byName([]), (page) => {
      assertTrue(ModelItemPage.is(page))
      expect(A.map(page.data, (item) => item.version)).toEqual([hexNut.command.version, steelBolt.command.version])
      expect([A.map(page.data, (item) => item.sku), page.total, page.pageCount]).toEqual([
        ["NUT-0007", "BLT-0042"],
        2,
        1
      ])
    }),
    // A filter on the cost: only the bolt costs more than a dollar.
    Story.query(
      ItemsPage,
      byName([ItemFilter.make({ id: "unitCost", value: "1", variant: "number", operator: "gt" })]),
      (page) => {
        expect([A.map(page.data, (item) => item.sku), page.total]).toEqual([["BLT-0042"], 1])
      }
    ),
    Story.query(ItemFacets, {}, (facets) => {
      expect([facets.total, facets.uom]).toEqual([2, [{ value: "EA", count: 2 }]])
    }),
    // By SKU, a page of one at a time: the cursor is the last SKU of the page.
    Story.query(
      ItemsBySku,
      {},
      (page) => {
        expect([A.map(page.entries, (item) => item.sku), page.cursor]).toEqual([["BLT-0042"], "BLT-0042"])
      },
      { take: 1 }
    ),
    Story.query(
      ItemsBySku,
      {},
      (page) => {
        expect([A.map(page.entries, (item) => item.sku), page.cursor]).toEqual([["NUT-0007"], null])
      },
      { take: 1, after: "BLT-0042" }
    ),
    Story.provide(CurrentActor, elena),
    Story.query(ItemsBySku, {}, (page) => {
      expect(A.map(page.entries, (item) => item.sku)).toEqual(["PIN-0004"])
    })
  )
)

/** The date the seed's bolt was stored on before the model held items. */
const storedOn = DateTime.makeUnsafe("2026-01-05T09:00:00Z")
/** The seed's create of a bolt stored before the model, carrying that date. */
const seededBolt = CreateItem.Command.make({
  organizationId: steelBolt.command.organizationId,
  sku: steelBolt.command.sku,
  fields: steelBolt.command.fields,
  version: steelBolt.command.version,
  importId: first,
  confirm: "confirm-q",
  row: 2,
  part: 0,
  createdOn: CreatedOn.cases.On.make({ at: storedOn })
})

it.effect("a seeded create keeps the date its item was stored on, and the Items page shows it", () =>
  story(
    Story.provide(CurrentActor, ana),
    Story.when(seededBolt),
    Story.then(
      steelBolt.ref,
      ItemCreated.Event.make({
        organizationId: "org_prairie",
        createdBy: "ana",
        importId: first,
        confirm: "confirm-q",
        row: 2,
        part: 0,
        fields: steelBolt.command.fields,
        version: steelBolt.command.version,
        createdOn: CreatedOn.cases.On.make({ at: storedOn })
      })
    ),
    Story.replied({ outcome: "Created" } as const),
    Story.query(ItemsPage, byName([]), (page) => {
      expect(A.map(page.data, (item) => [item.sku, DateTime.formatIso(item.createdAt), item.revision])).toEqual([
        ["BLT-0042", "2026-01-05T09:00:00.000Z", 1]
      ])
    })
  )
)
