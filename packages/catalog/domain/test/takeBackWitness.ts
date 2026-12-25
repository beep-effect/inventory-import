/**
 * What the catalog's three-command search does not always reach, replayed in memory beside it: an import's items
 * written, a take-back, its walk and a reopen, the undo of a row's decision and of a group, and the end of a suggestion
 * pass. The import stories take four commands or more from an upload's beginning. The policies the search skips
 * start the saga that ends a pass. A separate edit supplies the JSON records the search models as bounded text.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type * as Explore from "@alchemy.run/domain/Explore"
import { Story } from "@alchemy.run/domain/Story"

import { SuggestionAnswer, SuggestionFallback } from "@inventory/catalog-contract/Import/values/SuggestionAnswer.value"
import { SuggestionLine } from "@inventory/catalog-contract/Import/values/SuggestionLine.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Catalog } from "@inventory/catalog-domain/Catalog.model"
import { Group } from "@inventory/catalog-domain/Group/Group.aggregate"
import * as GroupDecided from "@inventory/catalog-domain/Group/events/GroupDecided.event"
import * as GroupUndone from "@inventory/catalog-domain/Group/events/GroupUndone.event"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ConfirmImport from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import * as MarkItemsWritten from "@inventory/catalog-domain/Import/commands/MarkItemsWritten.command"
import * as RecordSuggestion from "@inventory/catalog-domain/Import/commands/RecordSuggestion.command"
import * as ReopenImport from "@inventory/catalog-domain/Import/commands/ReopenImport.command"
import * as StageImport from "@inventory/catalog-domain/Import/commands/StageImport.command"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ActCounted from "@inventory/catalog-domain/Import/events/ActCounted.event"
import * as GroupCounted from "@inventory/catalog-domain/Import/events/GroupCounted.event"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportReopened from "@inventory/catalog-domain/Import/events/ImportReopened.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
import * as ItemsTakenBack from "@inventory/catalog-domain/Import/events/ItemsTakenBack.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import * as SuggestionPassEnded from "@inventory/catalog-domain/Import/events/SuggestionPassEnded.event"
import * as SuggestionRecorded from "@inventory/catalog-domain/Import/events/SuggestionRecorded.event"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import { editVersion } from "@inventory/catalog-domain/Item/ItemEdit.rules"
import * as CreateItem from "@inventory/catalog-domain/Item/commands/CreateItem.command"
import * as EditItem from "@inventory/catalog-domain/Item/commands/EditItem.command"
import * as ItemCreated from "@inventory/catalog-domain/Item/events/ItemCreated.event"
import * as ItemEdited from "@inventory/catalog-domain/Item/events/ItemEdited.event"
import { EditAudit } from "@inventory/catalog-domain/Item/values/EditAudit.value"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import { Row } from "@inventory/catalog-domain/Row/Row.aggregate"
import * as RowDecided from "@inventory/catalog-domain/Row/events/RowDecided.event"
import * as StepUndone from "@inventory/catalog-domain/Row/events/StepUndone.event"
import { PassOutcome, PassOutcomeText } from "@inventory/catalog-domain/Suggestion/values/PassOutcome.value"
import { Upload } from "@inventory/catalog-domain/Upload/Upload.aggregate"
import * as UploadBegun from "@inventory/catalog-domain/Upload/events/UploadBegun.event"
import * as UploadFinished from "@inventory/catalog-domain/Upload/events/UploadFinished.event"
import { noLevel } from "@inventory/catalog-domain/values/Level.value"

import { itemKeyOf } from "../src/Item/ItemText.schema.ts"
import { ImportKey } from "../src/values/ImportKey.id.ts"
import { columnsByHeading } from "./columnTexts.ts"
import { CatalogHandlersAnyone } from "./session.ts"
import { recordOf, valuesOf } from "./support.ts"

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
  Story.given(Upload.ref(importId), UploadBegun.Event.make({ organizationId, by, rows: file.rows, pieces: 1 })),
  Story.when(StageImport.Command.make({ importId, ...file })),
  Story.then(Upload.ref(importId), UploadFinished.Event.make({ by })),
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

// The undo of a row's decision and of a group, each on an import of its own that holds the decision as history: the
// worlds of the review's own stories (`Review.story.test.ts`, `Group.story.test.ts`), with one press each.
const reviewed = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c5a")
const grouped = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c5b")
const reviewer = Actor.make({
  organizationId: "org_prairie",
  memberId: "ana",
  name: "Ana",
  role: "editor",
  agent: O.none()
})
const reviewFile = {
  organizationId: "org_prairie",
  fileName: "items.csv",
  rows: 200,
  columns: columnsByHeading,
  by: "ana"
}
const leftOut = '{"out":true}'
const row12 = RowId.make("row-12")
const groupOfTwo = { step: "g1", rows: 2, label: "2 fixes accepted", by: "ana" }

const rowUndoWitness = Story.make(Catalog, { layer: CatalogHandlersAnyone })(
  Story.given(
    Import.ref(reviewed),
    ImportStaged.Event.make(reviewFile),
    ActCounted.Event.make({
      change: 1,
      step: "a1",
      row: row12,
      label: "Decide",
      holds: O.some(1),
      by: "ana",
      actor: "ana",
      actorName: O.some(Str.capitalize("ana")),
      flags: leftOut,
      madeOn: 0
    })
  ),
  Story.given(
    Row.ref(`${reviewed}/row-12`),
    RowDecided.Event.make({
      importId: reviewed,
      organizationId: "org_prairie",
      change: 1,
      by: "ana",
      step: "a1",
      flags: leftOut,
      madeOn: 0,
      label: "Decide"
    })
  ),
  Story.provide(CurrentActor, reviewer),
  Story.when(
    UndoRowStep.Command.make({
      importId: reviewed,
      row: row12,
      undo: 1,
      step: "u1",
      sawGroup: 0,
      covered: false,
      madeOn: 0,
      sawUndone: 0,
      opening: 0,
      next: noLevel,
      below: ""
    })
  ),
  Story.then(
    Row.ref(`${reviewed}/row-12`),
    StepUndone.Event.make({ next: noLevel, below: "", undo: 1, step: "u1", by: "ana" })
  ),
  Story.then(
    Import.ref(reviewed),
    ActCounted.Event.make({
      change: 2,
      step: "u1",
      row: row12,
      label: "undo",
      holds: O.none(),
      by: "",
      actor: "ana",
      actorName: O.some(Str.capitalize("ana")),
      flags: "",
      madeOn: -1
    })
  )
)

const groupUndoWitness = Story.make(Catalog, { layer: CatalogHandlersAnyone })(
  Story.given(
    Import.ref(grouped),
    ImportStaged.Event.make(reviewFile),
    GroupCounted.Event.make({ change: 1, top: 1, ...groupOfTwo })
  ),
  Story.given(
    Group.ref(`${grouped}/g1`),
    GroupDecided.Event.make({
      importId: grouped,
      organizationId: "org_prairie",
      change: 1,
      by: "ana",
      byName: O.some(Str.capitalize("ana")),
      step: "g1",
      patch: '[{"kind":"Accept","column":"unitCost","lift":false}]',
      rows: '[["row-3","row-12"]]',
      count: 2,
      madeOn: 0,
      label: "2 fixes accepted",
      under: 0
    })
  ),
  Story.provide(CurrentActor, reviewer),
  Story.when(UndoGroup.Command.make({ importId: grouped, step: "g1", undo: 1, opening: 0, seen: 1 })),
  Story.then(Group.ref(`${grouped}/g1`), GroupUndone.Event.make({ change: 2 })),
  Story.then(Import.ref(grouped), GroupCounted.Event.make({ change: 2, top: 0, ...groupOfTwo, label: "undo" }))
)

// A press of "Suggest fixes" on an import with no file held: `SuggestOnAsk` starts the pass, which has nothing to ask
// and ends at once. The search skips that policy, so it never sees a pass end; `SuggestionDeadline.story.test.ts` runs
// the same press through its deadline.
const asked = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c5c")
const nothingToAsk = O.getOrThrow(
  S.encodeOption(PassOutcomeText)(
    PassOutcome.cases.Done.make({
      made: 0,
      answeredBy: SuggestionAnswer.cases.Rules.make({ cause: SuggestionFallback.cases.NoQuestions.make({}) }),
      lines: [SuggestionLine.cases.NoQuestions.make({})]
    })
  )
)

const passEndWitness = Story.make(Catalog, { layer: CatalogHandlersAnyone })(
  Story.clock("2026-12-15T09:00:00.000Z"),
  Story.provide(CurrentActor, reviewer),
  Story.given(Import.ref(asked), ImportStaged.Event.make(reviewFile)),
  Story.when(RecordSuggestion.Command.make({ importId: asked })),
  Story.then(
    Import.ref(asked),
    SuggestionRecorded.Event.make({
      by: "ana",
      agent: O.none(),
      byName: O.some("Ana"),
      role: O.some("editor"),
      pass: 1,
      opening: 0
    }),
    SuggestionPassEnded.Event.make({ pass: 1, by: "ana", outcome: nothingToAsk })
  )
)

// A bounded string need not be JSON. Exercise both the command decoder and the stored-record merge on the host.
const key = { organizationId, sku: "BLT-0042" }
const bolt = Item.ref(itemKeyOf(key))
const original = { name: "Bolt", unitCost: "3", quantityOnHand: 4 }
const edited = { ...original, name: "Zinc bolt" }
const creation = {
  aisle: "B-2",
  importId,
  confirm: plan,
  row: 1,
  part: 0,
  version: "v1",
  fields: recordOf({ ...original, sku: key.sku })
}
const press = { commandId: "witness-edit" }
const change = { aisle: "A-12", version: editVersion({ ...press, version: 1 }) }
const edit = EditItem.Command.make({ ...key, aisle: change.aisle, expect: creation.version, values: valuesOf(edited) })
const merged = recordOf({ ...edited, sku: key.sku })
const editWitness = Story.make(Catalog, { layer: CatalogHandlersAnyone })(
  Story.provide(CurrentActor, actor),
  Story.when(CreateItem.Command.make({ ...key, ...creation })),
  Story.then(bolt, ItemCreated.Event.make({ ...creation, organizationId, createdBy: by })),
  Story.when(edit, press),
  Story.then(
    bolt,
    ItemEdited.Event.make({
      ...change,
      by,
      fields: merged,
      audit: O.some(EditAudit.make({ operator: actor.operator }))
    })
  ),
  // The retry sees the merged record and its new aisle, but still names the old version.
  Story.when(edit),
  Story.then(bolt),
  // Same aisle, different values. A fresh edit must still merge.
  Story.when(
    EditItem.Command.make({
      ...key,
      aisle: change.aisle,
      expect: change.version,
      values: valuesOf(original)
    }),
    { commandId: "witness-next" }
  ),
  Story.then(
    bolt,
    ItemEdited.Event.make({
      aisle: change.aisle,
      by,
      version: editVersion({ commandId: "witness-next", version: 2 }),
      fields: creation.fields,
      audit: O.some(EditAudit.make({ operator: actor.operator }))
    })
  )
)

const unreadable = { ...creation, fields: "legacy" }
const refusedEditWitness = Story.make(Catalog, { layer: CatalogHandlersAnyone })(
  Story.provide(CurrentActor, actor),
  Story.when(CreateItem.Command.make({ ...key, ...unreadable })),
  Story.then(bolt, ItemCreated.Event.make({ ...unreadable, organizationId, createdBy: by })),
  Story.when(edit),
  Story.rejected(
    EditItem.ItemChanged.make({ fields: unreadable.fields, aisle: creation.aisle, version: creation.version })
  ),
  Story.then(bolt)
)

// What the stories above record, by the name of the rule that asks for it.
const witnessed = [
  "Catalog.AnItemCanBeEdited",
  "Catalog.ASuggestionPassCanEnd",
  "Catalog.AnImportsItemsCanBeWritten",
  "Catalog.AnImportCanBeTakenBack",
  "Catalog.AnImportCanBeReopened",
  "Catalog.ARowsDecisionCanBeUndone",
  "Catalog.AGroupCanBeUndone"
]
// How the search says a rule was not reached: the rules' names, then one of these.
const marks = [" is never reached: ", " are never reached: "]

/** The rules a "never reached" line of the search names; none for any other line. */
const namedBy = (reason: string): ReadonlyArray<string> =>
  A.flatMap(marks, (mark) => {
    const [names, ...rest] = Str.split(reason, mark)
    return A.isReadonlyArrayEmpty(rest) ? [] : Str.split(names, ", ")
  })

/**
 * Whether a line of the search says a rule was not reached.
 *
 * @category predicates
 */
export const namesUnreached = (reason: string): boolean => A.isReadonlyArrayNonEmpty(namedBy(reason))

/**
 * Whether a line of the search is still to answer for: any line but a "never reached" one, and a "never reached" one
 * that names a rule no story above records.
 */
const unwitnessed = (reason: string): boolean => {
  const names = namedBy(reason)
  return A.isReadonlyArrayEmpty(names) || A.some(names, (name) => !A.contains(witnessed, name))
}

// Check.solve reports the functions it tried when eight refinements of arbitrary text failed.
// The stories exercise both answers of each predicate. Keep timeouts, mixed reasons and any
// new function fatal. The report retains the counts because the stories cannot settle every input.
const editRefinements = A.map(
  ["sameItemValues", "canMergeItemValues", "sameItemValues, canMergeItemValues", "canMergeItemValues, sameItemValues"],
  (names) => `every counterexample the solver found needs ${names} to return something it does not`
)

const remaining = Effect.fnUntraced(function* ({
  reasons,
  undecided
}: {
  readonly reasons: ReadonlyArray<string>
  readonly undecided: Explore.ModelReport["undecided"]
}): Effect.fn.Return<ReadonlyArray<string>> {
  const onlyEdits =
    A.isReadonlyArrayNonEmpty(undecided) && A.every(undecided, (entry) => A.contains(editRefinements, entry.reason))
  if (A.isReadonlyArrayNonEmpty(undecided)) yield* Effect.logWarning("Unresolved search questions", undecided)
  // The library's summary of the solver's unresolved questions; its count is the sum of `undecided`.
  const isSummary = (reason: string) =>
    Str.startsWith("the solver gave up on ")(reason) && Str.endsWith(" questions")(reason)
  return A.filter(reasons, (reason) => unwitnessed(reason) && !(onlyEdits && isSummary(reason)))
})

/** With the directed steps witnessed, keep every other obligation of the bounded search. */
export const afterTakeBackWitness = Effect.all(
  [takeBackWitness, rowUndoWitness, groupUndoWitness, passEndWitness, editWitness, refusedEditWitness],
  {
    concurrency: 1,
    discard: true
  }
).pipe(Effect.as(remaining))
