/**
 * A take-back, its walk and a reopen after writing, replayed in memory beside the catalog's three-command search.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { Story } from "@alchemy.run/domain/Story"

import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Catalog } from "@inventory/catalog-domain/Catalog.model"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ConfirmImport from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import * as MarkItemsWritten from "@inventory/catalog-domain/Import/commands/MarkItemsWritten.command"
import * as ReopenImport from "@inventory/catalog-domain/Import/commands/ReopenImport.command"
import * as StageImport from "@inventory/catalog-domain/Import/commands/StageImport.command"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportReopened from "@inventory/catalog-domain/Import/events/ImportReopened.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
import * as ItemsTakenBack from "@inventory/catalog-domain/Import/events/ItemsTakenBack.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"

import { ImportKey } from "../src/values/ImportKey.id.ts"
import { columnsByHeading } from "./columnTexts.ts"
import { CatalogHandlersAnyone } from "./session.ts"

const importId = ImportKey.make("verify-take-back")
const life = Import.ref(importId)
const organizationId = "org-prairie"
const by = "ana"
const actor = Actor.make({ organizationId, memberId: by, name: "Ana", role: "editor", agent: O.none() })
const file = { fileName: "items.csv", rows: 1, columns: columnsByHeading }
const plan = "verify-confirm"
const counts = { created: 1, updated: 0, already: 0, notImported: 0 }

// What the registered walk records: the story's world holds no item, so it takes out, puts back and keeps nothing.
const walk = { takeBack: 2, removed: 0, kept: 0, restored: 0, keptReplaced: 0, keptRows: [] }

const takeBackWitness = Story.make(Catalog, { layer: CatalogHandlersAnyone })(
  Story.provide(CurrentActor, actor),
  Story.when(StageImport.Command.make({ importId, ...file })),
  Story.then(life, ImportStaged.Event.make({ organizationId, by, ...file })),
  Story.when(
    ConfirmImport.Command.make({
      importId,
      planId: plan,
      seen: 0,
      planAt: 0,
      shown: "one-row",
      plan: "one-row",
      ...counts
    })
  ),
  Story.then(life, ImportConfirmed.Event.make({ change: 1, plan, by, ...counts })),
  Story.when(MarkItemsWritten.Command.make({ importId, plan, created: 1, updated: 0, skipped: [] })),
  Story.then(life, ItemsWritten.Event.make({ plan, created: 1, updated: 0, skipped: [] })),
  Story.when(TakeBackImport.Command.make({ importId, seen: 1, kept: 0, keptReplaced: 0 })),
  // The take-back starts `TakeBackItems` (`TakeBackItemsOnTakenBack`), which records its walk in the same step.
  Story.then(
    life,
    ImportTakenBack.Event.make({ change: 2, removed: 1, kept: 0, restored: 0, keptReplaced: 0, by }),
    ItemsTakenBack.Event.make({ ...walk, by })
  ),
  Story.when(ReopenImport.Command.make({ importId, seen: 2 })),
  Story.then(life, ImportReopened.Event.make({ change: 3, by }))
)

const beyondThreeCommands = "never reached: no sequence of up to 3 commands, and no walk, gets there"
const witnessed = [
  `Catalog.AnImportCanBeTakenBack is ${beyondThreeCommands}`,
  `Catalog.AnImportCanBeReopened is ${beyondThreeCommands}`,
  `Catalog.AnImportCanBeTakenBack, Catalog.AnImportCanBeReopened are ${beyondThreeCommands}`
]

/** With both directed steps witnessed, keep every other obligation of the bounded search. */
export const afterTakeBackWitness = takeBackWitness.pipe(
  Effect.as((reasons: ReadonlyArray<string>) => A.filter(reasons, (reason) => !A.contains(witnessed, reason)))
)
