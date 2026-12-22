/**
 * The library's tutorial (https://alchemy.run/domain/tutorial/part-1), followed part by part on this app's nouns, so
 * whoever learns the library from it finds each part here (the brief's row "The tutorial"). Part 1, model an
 * aggregate, is the import: a story stages a file on it and states the event. Part 2 reads it with a view: the
 * import's status and place, `ImportStatus`, declared at move 3. Part 3 follows the confirm event to
 * the writer. The real policy runs against a recording client so the story can check the key and inputs.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"

import * as Domain from "@alchemy.run/domain"
import type { StoryFailure } from "@alchemy.run/domain/Story"
import { Story } from "@alchemy.run/domain/Story"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Catalog } from "@inventory/catalog-domain/Catalog.model"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import { ImportStatus } from "@inventory/catalog-domain/Import/ImportStatus.view"
import * as ConfirmImport from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import * as StageImport from "@inventory/catalog-domain/Import/commands/StageImport.command"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { Upload } from "@inventory/catalog-domain/Upload/Upload.aggregate"
import * as UploadBegun from "@inventory/catalog-domain/Upload/events/UploadBegun.event"
import * as UploadFinished from "@inventory/catalog-domain/Upload/events/UploadFinished.event"

import { CreateItems } from "../src/Item/CreateItems.saga.ts"
import { WriteOnConfirm, WriteOnConfirmLive } from "../src/Item/WriteOnConfirm.policy.ts"
import { columnsByHeading } from "./columnTexts.ts"
import { runOf } from "./policyRun.ts"
import { CatalogHandlersAnyone } from "./session.ts"

const id = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c57")
// The upload the import is staged from, begun by `ana`: it has the import's id.
const upload = Upload.ref(id)
const begun = UploadBegun.Event.make({ organizationId: "org_prairie", by: "ana", rows: 25, pieces: 1 })
const ana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "ana",
  name: "Ana",
  role: "editor",
  agent: O.none()
})

it.effect(
  "Tutorial part 1: an aggregate with a story: an editor stages a file, and the import records it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    expect(A.isReadonlyArrayNonEmpty(Catalog.aggregates)).toBe(true)
    yield* Story.make(Catalog, { layer: CatalogHandlersAnyone })(
      Story.provide(CurrentActor, ana),
      Story.given(upload, begun),
      Story.when(
        StageImport.Command.make({ importId: id, fileName: "items.csv", rows: 25, columns: columnsByHeading })
      ),
      Story.then(upload, UploadFinished.Event.make({ by: "ana" })),
      Story.then(
        Import.ref(id),
        ImportStaged.Event.make({
          organizationId: "org_prairie",
          fileName: "items.csv",
          rows: 25,
          columns: columnsByHeading,
          by: "ana"
        })
      )
    )
  })
)

it.effect(
  "Tutorial part 2: a view reads the import: nothing before a file is staged, then open with its rows",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    const staged = ImportState.Open.make({ organizationId: "org_prairie", rows: 25, columns: columnsByHeading })
    yield* Story.make(Catalog, { layer: CatalogHandlersAnyone })(
      Story.provide(CurrentActor, ana),
      Story.view(ImportStatus, Import.ref(id), Story.none),
      Story.given(upload, begun),
      Story.when(
        StageImport.Command.make({ importId: id, fileName: "items.csv", rows: 25, columns: columnsByHeading })
      ),
      Story.then(upload, UploadFinished.Event.make({ by: "ana" })),
      Story.then(
        Import.ref(id),
        ImportStaged.Event.make({
          organizationId: "org_prairie",
          fileName: "items.csv",
          rows: 25,
          columns: columnsByHeading,
          by: "ana"
        })
      ),
      // The view holds what the import itself holds: open, at no change yet, every count at zero.
      Story.view(ImportStatus, Import.ref(id), (state) => expect(state).toEqual(staged)),
      Story.state(Import.ref(id), (state) => expect(state).toEqual(staged)),
      // And it emits the event it applied, unchanged: a screen follows these.
      Story.emitted(ImportStatus, Import.ref(id), (entries) =>
        expect(A.map(entries, (entry) => entry.event)).toEqual([
          ImportStaged.Event.make({
            organizationId: "org_prairie",
            fileName: "items.csv",
            rows: 25,
            columns: columnsByHeading,
            by: "ana"
          })
        ])
      )
    )
  })
)

/** Keep the policy and its source in the story, with the writer at the edge of the model. */
class ConfirmStory extends Domain.Model("ConfirmStory", { aggregates: [Import], policies: [WriteOnConfirm] }) {}

type CreateItemsShape = Context.Service.Shape<typeof CreateItems>
type Start = Parameters<CreateItemsShape["start"]>
type Started = ReturnType<CreateItemsShape["start"]>

it.effect(
  "Tutorial part 3: the policy starts the item writer when an import is confirmed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    expect(Catalog.definitions.policies).toContain(WriteOnConfirm)
    const confirmId = ConfirmId.make("00000000-0000-4000-8000-000000000032")
    const counts = { created: 2, updated: 0, already: 0, notImported: 0 }
    const starts = yield* Ref.make<ReadonlyArray<Start>>([])
    const pending = runOf(confirmId)
    const record: {
      (payload: Start[1]): (self: Start[0]) => Started
      (self: Start[0], payload: Start[1]): Started
    } = dual(2, (self: Start[0], payload: Start[1]) =>
      Ref.update(starts, A.append<Start>([self, payload])).pipe(Effect.as(pending))
    )
    const writer = Layer.sync(CreateItems, () => {
      const start: CreateItemsShape["start"] = record
      const get: CreateItemsShape["get"] = () => pending
      return CreateItems.of({ start, get })
    })
    const layer = WriteOnConfirmLive.pipe(Layer.provide(writer))
    yield* Story.make(ConfirmStory, { layer })(
      Story.provide(CurrentActor, ana),
      Story.given(
        Import.ref(id),
        ImportStaged.Event.make({
          organizationId: ana.organizationId,
          fileName: "items.csv",
          rows: 2,
          columns: columnsByHeading,
          by: ana.memberId
        })
      ),
      Story.when(
        ConfirmImport.Command.make({
          importId: id,
          planId: confirmId,
          seen: 0,
          planAt: 0,
          shown: "reviewed",
          plan: "reviewed",
          ...counts
        }),
        { commandId: confirmId }
      ),
      Story.then(
        Import.ref(id),
        ImportConfirmed.Event.make({ change: 1, plan: confirmId, by: ana.memberId, ...counts })
      )
    )
    const recordedStarts = yield* Ref.get(starts)
    expect(recordedStarts).toEqual([
      [
        `${ana.organizationId}/${confirmId}`,
        { importId: id, organizationId: ana.organizationId, confirmId, by: ana.memberId }
      ]
    ])
  })
)
