/**
 * One staged import on a memory host of its own, with a member's client for each of two editors: what the tests of a
 * member's act as a browser sends it start from.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import type { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { Catalog } from "@inventory/catalog-domain/Catalog.model"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"

import { columnsByHeading } from "./columnTexts.ts"
import { memoryOnTestClock } from "./memory.ts"
import { CatalogHandlersAnyone, sessionAs } from "./session.ts"

/** The import every test here acts on. */
export const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c56")
const ana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "ana",
  name: "Ana",
  role: "editor",
  agent: O.none()
})
const ben: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "ben",
  name: "Ben",
  role: "editor",
  agent: O.none()
})

/** Ben's press on row 2, from a screen that shows no decision there and the given matching. */
export const pressOn = (madeOn: number) => ({
  importId,
  row: RowId.make("row-2"),
  step: "b1",
  sawGroup: 0,
  covered: false,
  asItReads: false,
  opening: 0,
  saw: 0,
  sawUndone: 0,
  flags: '{"out":true}',
  madeOn,
  label: "Decide",
  redoes: O.none(),
  notice: ""
})

/**
 * The model on a memory host of its own with a file of three rows staged, every field as its heading gives it; a
 * member's client for `ana` and one for `ben`, the record of every commit, and a read of the import's status.
 */
export const staged = Effect.gen(function* () {
  const memory = yield* memoryOnTestClock
  const model = yield* Layer.build(Catalog.layer(CatalogHandlersAnyone).pipe(Layer.provide(memory.layer)))
  const memberAs = (session: Layer.Layer<Session>) =>
    Layer.build(
      CatalogMemberApi.layerClientInProcess.pipe(Layer.provide(Layer.merge(session, Layer.succeedContext(model))))
    ).pipe(Effect.map((built) => Context.get(built, CatalogMemberApi.Client)))
  const server = yield* Layer.build(
    CatalogServerApi.layerClientInProcess.pipe(Layer.provide(Layer.merge(sessionAs(ana), Layer.succeedContext(model))))
  )
  yield* Context.get(server, CatalogServerApi.Client)
    .BeginUpload({ uploadId: importId, rows: 3, pieces: 1 })
    .pipe(Effect.orDie)
  yield* Context.get(server, CatalogServerApi.Client)
    .StageImport({ importId, fileName: "items.csv", rows: 3, columns: columnsByHeading }, { consistency: "strong" })
    .pipe(Effect.catchTag("NotUploading", Effect.die))
  const asAna = yield* memberAs(sessionAs(ana))
  const asBen = yield* memberAs(sessionAs(ben))
  return {
    asAna,
    asBen,
    status: () => asAna.ImportStatus.get(importId, {}),
    commits: () => memory.control.commits.length
  }
})
