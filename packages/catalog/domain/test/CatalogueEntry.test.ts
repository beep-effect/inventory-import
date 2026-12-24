/**
 * What may leave the catalog after an import or a take-back.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"

import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import {
  CatalogueAction,
  CatalogueEntry,
  CatalogueKey
} from "@inventory/catalog-domain/Import/values/CatalogueEntry.value"
import { ImportNotice } from "@inventory/catalog-domain/Import/values/ImportNotice.value"
import { OrganizationId } from "@inventory/kernel/Ids"

import { confirmStock } from "./confirmFixture.ts"

const owner = {
  organizationId: OrganizationId.make("org_prairie"),
  importId: ImportId.make("00000000-0000-4000-8000-000000000018")
}
const key = CatalogueKey.make({ ...owner, change: 1 })
const next = CatalogueKey.make({ ...owner, change: 2 })

it.effect(
  "keeps each accepted version of the same SKU in order and leaves no room for the staged row or author",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const fields = A.head(confirmStock).pipe(O.getOrThrow, fieldsOf)
    const result = ImportNotice.cases.ImportIn.make({ created: 1, updated: 1, already: 2, notImported: 3 })
    const actions = [
      CatalogueAction.cases.Created.make({ version: "plan/2/0", fields }),
      CatalogueAction.cases.Updated.make({ version: "plan/3/0", fields })
    ]
    const file = yield* CatalogueEntry.encodeEffect(CatalogueEntry.make({ key, result, actions }))
    expect(A.map(file.actions, (action) => action._tag)).toEqual(["Created", "Updated"])
    expect(file.actions).toMatchObject([
      { version: "plan/2/0", fields: { sku: fields.sku } },
      { version: "plan/3/0", fields: { sku: fields.sku } }
    ])
    expect(CatalogueEntry.decodeUnknownOption({ ...file, actions: A.take(file.actions, 1) })).toEqual(O.none())
    const read = CatalogueEntry.decodeUnknownOption({ ...file, by: "Ana", rows: ["original row"] })
    const saved = yield* read.pipe(O.getOrThrow, CatalogueEntry.encodeEffect)
    expect(saved).toEqual(file)
  })
)

it("keeps a zero-write result under its own positive change", () => {
  const result = ImportNotice.cases.ImportIn.make({ created: 0, updated: 0, already: 1, notImported: 2 })
  const empty = { key, result, actions: [] }
  expect(CatalogueEntry.decodeUnknownOption(empty)).toEqual(O.some(CatalogueEntry.make(empty)))
  expect(CatalogueEntry.decodeUnknownOption({ ...empty, key: { ...owner, change: 0 } })).toEqual(O.none())
})

it("records a restore before its removal and distinguishes both reasons for keeping an item", () => {
  const result = ImportNotice.cases.ImportTakenBack.make({ removed: 1, restored: 1, kept: 1, keptReplaced: 1 })
  const actions = [
    CatalogueAction.cases.Restored.make({ sku: "AAA-0001", after: "plan/3/0", version: "plan/2/0" }),
    CatalogueAction.cases.Removed.make({ sku: "AAA-0001", after: "plan/2/0" }),
    CatalogueAction.cases.Kept.make({ sku: "AAA-0002", after: "plan/4/0", why: "CreatedChangedSince" }),
    CatalogueAction.cases.Kept.make({ sku: "AAA-0003", after: "plan/5/0", why: "ReplacedChangedSince" })
  ]
  const file = { key: next, result, actions }
  expect(CatalogueEntry.decodeUnknownOption(file)).toEqual(O.some(CatalogueEntry.make(file)))
  expect(CatalogueEntry.decodeUnknownOption({ ...file, result: { ...result, kept: 2, keptReplaced: 0 } })).toEqual(
    O.none()
  )
})
