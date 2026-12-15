/**
 * The library's tutorial (https://alchemy.run/domain/tutorial/part-1), followed part by part on this app's nouns, so
 * whoever learns the library from it finds each part here (the brief's row "The tutorial"). Part 1, model an
 * aggregate, is the import: a story stages a file on it and states the event. Part 2 reads it with a view: the
 * import's status and place, `ImportStatus`, declared at move 3. Part 3 reacts to it with a policy; the review's model
 * has none yet (the first comes with move 5). Its test is written as expected to fail while the model has none, so
 * `bun run check` stays green and the day the first policy is declared it fails: that is the day it becomes a real
 * story of that part, in this file. The one thing not to break: a part's test is never deleted to make the check pass.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { StoryFailure } from "@alchemy.run/domain/Story"
import { Story } from "@alchemy.run/domain/Story"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Catalog } from "@inventory/catalog-domain/Catalog.model"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import { ImportStatus } from "@inventory/catalog-domain/Import/ImportStatus.view"
import * as StageImport from "@inventory/catalog-domain/Import/commands/StageImport.command"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { Upload } from "@inventory/catalog-domain/Upload/Upload.aggregate"
import * as UploadBegun from "@inventory/catalog-domain/Upload/events/UploadBegun.event"
import * as UploadFinished from "@inventory/catalog-domain/Upload/events/UploadFinished.event"

import { WriteOnConfirm } from "../src/Item/WriteOnConfirm.policy.ts"
import { columnsByHeading } from "./columnTexts.ts"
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

it("Tutorial part 3: the policy starts the item writer when an import is confirmed", () => {
  expect(Catalog.definitions.policies).toContain(WriteOnConfirm)
})
