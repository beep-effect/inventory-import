/**
 * Exercise the catalog rewrites on two organizations, apart from host storage and projection cleanup.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"

import * as Domain from "@alchemy.run/domain"
import { Story } from "@alchemy.run/domain/Story"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ForgetGroup } from "@inventory/catalog-domain/Group/ForgetGroup.rewrite"
import { Group } from "@inventory/catalog-domain/Group/Group.aggregate"
import * as GroupDecided from "@inventory/catalog-domain/Group/events/GroupDecided.event"
import { ForgetImport } from "@inventory/catalog-domain/Import/ForgetImport.rewrite"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { ForgetItem } from "@inventory/catalog-domain/Item/ForgetItem.rewrite"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import * as ItemCreated from "@inventory/catalog-domain/Item/events/ItemCreated.event"
import { ForgetRow } from "@inventory/catalog-domain/Row/ForgetRow.rewrite"
import { Row } from "@inventory/catalog-domain/Row/Row.aggregate"
import * as RowDecided from "@inventory/catalog-domain/Row/events/RowDecided.event"
import { ForgetUpload } from "@inventory/catalog-domain/Upload/ForgetUpload.rewrite"
import { Upload } from "@inventory/catalog-domain/Upload/Upload.aggregate"
import * as UploadBegun from "@inventory/catalog-domain/Upload/events/UploadBegun.event"

import { itemKeyOf } from "../src/Item/ItemText.schema.ts"
import { columnsByHeading } from "./columnTexts.ts"

class CatalogDeparture extends Domain.Model("CatalogDeparture", {
  aggregates: [Upload, Import, Row, Group, Item],
  rewrites: [ForgetUpload, ForgetImport, ForgetRow, ForgetGroup, ForgetItem]
}) {}
const story = Story.make(CatalogDeparture)
const sample = ({ organizationId, importId }: { readonly organizationId: string; readonly importId: ImportId }) => {
  const upload = Upload.ref(importId)
  const life = Import.ref(importId)
  const row = Row.ref(`${importId}/row-1`)
  const group = Group.ref(`${importId}/g1`)
  const item = Item.ref(itemKeyOf({ organizationId, sku: "BLT-0042" }))
  const file = { organizationId, by: "ana", rows: 2 }
  const act = { organizationId, importId, by: "ana", madeOn: 0 }
  const given = [
    Story.given(upload, UploadBegun.Event.make({ ...file, pieces: 1 })),
    Story.given(life, ImportStaged.Event.make({ ...file, columns: columnsByHeading, fileName: "items.csv" })),
    Story.given(row, RowDecided.Event.make({ ...act, change: 1, step: "s1", flags: '{"kept":true}', label: "Keep" })),
    Story.given(
      group,
      GroupDecided.Event.make({
        ...act,
        change: 2,
        step: "g1",
        rows: '[["row-1","row-2"]]',
        count: 2,
        label: "Accept",
        patch: '[{"kind":"Accept","column":"unitCost","lift":false}]',
        under: 0
      })
    ),
    Story.given(
      item,
      ItemCreated.Event.make({
        organizationId,
        importId,
        createdBy: "ana",
        confirm: "confirm-1",
        row: 1,
        part: 0,
        fields: '{"sku":"BLT-0042","name":"Bolt"}',
        version: "v1"
      })
    )
  ] as const
  const present = [
    Story.state(upload, { organizationId, rows: 2 }),
    Story.state(life, { organizationId, rows: 2 }),
    Story.state(row, { organizationId, importId }),
    Story.state(group, { organizationId, importId }),
    Story.state(item, { organizationId, version: "v1" })
  ] as const
  return { upload, life, row, group, item, given, present }
}

it.effect("deletes one organization's histories and preserves the same row, step and SKU in another", () => {
  const first = sample({
    organizationId: "org_prairie",
    importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
  })
  const second = sample({
    organizationId: "org_harbor",
    importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c56")
  })
  return story(
    ...first.given,
    ...second.given,
    ...first.present,
    ...second.present,
    Story.rewrite(first.row, ForgetRow.make({})),
    Story.rewrite(first.group, ForgetGroup.make({})),
    Story.rewrite(first.item, ForgetItem.make({})),
    Story.rewrite(first.upload, ForgetUpload.make({})),
    Story.rewrite(first.life, ForgetImport.make({})),
    Story.state(first.row, (state) => expect(state).toEqual(Row.definition.initial)),
    Story.state(first.group, (state) => expect(state).toEqual(Group.definition.initial)),
    Story.state(first.item, (state) => expect(state).toEqual(Item.definition.initial)),
    Story.state(first.upload, (state) => expect(state).toEqual(Upload.definition.initial)),
    Story.state(first.life, (state) => expect(state).toEqual(Import.definition.initial)),
    ...second.present
  )
})
