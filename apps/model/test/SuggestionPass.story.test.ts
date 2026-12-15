/**
 * A press of Suggest fixes as a story, with the model reached through the real OpenRouter adapter (tests-32): the
 * catalog's `Suggester` is `SuggesterOpenRouter` on the driver's scripted model, which sends one canned reply through
 * the driver's real call path, so the question is built, the reply is decoded through `SuggestAnswer` and the model is
 * named as an import's pass will see them. The story holds each call the pass makes and how it ended, in order: whether
 * a model can be asked, one call taken as the member who pressed, one question to the model; and the two facts on the
 * import, the press and the pass's end. What it does not hold: a provider over HTTP (the driver's tests), and what is
 * stored of a reply that suggests something (the pass's tests on the memory host).
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"

import { Story } from "@alchemy.run/domain/Story"

import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { SuggestionAnswer } from "@inventory/catalog-contract/Import/values/SuggestionAnswer.value"
import { SuggestionLine } from "@inventory/catalog-contract/Import/values/SuggestionLine.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { CallAllowance } from "@inventory/catalog-domain/Answer/CallAllowance.external"
import { AllowanceAnswer } from "@inventory/catalog-domain/Answer/values/AllowanceAnswer.value"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { DraftRowsMemory, DraftRowsState, DraftStoreMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as RecordSuggestion from "@inventory/catalog-domain/Import/commands/RecordSuggestion.command"
import * as StageImport from "@inventory/catalog-domain/Import/commands/StageImport.command"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as SuggestionPassEnded from "@inventory/catalog-domain/Import/events/SuggestionPassEnded.event"
import * as SuggestionRecorded from "@inventory/catalog-domain/Import/events/SuggestionRecorded.event"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { Suggester } from "@inventory/catalog-domain/Suggestion/Suggester.external"
import { SuggesterStatus } from "@inventory/catalog-domain/Suggestion/SuggesterStatus.external"
import { CallAllowanceTaken, SuggestionStoreOnDrafts } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import { PassOutcome, PassOutcomeText } from "@inventory/catalog-domain/Suggestion/values/PassOutcome.value"
import { SuggestAnswer } from "@inventory/catalog-domain/Suggestion/values/SuggestAnswer.value"
import { Upload } from "@inventory/catalog-domain/Upload/Upload.aggregate"
import * as UploadBegun from "@inventory/catalog-domain/Upload/events/UploadBegun.event"
import * as UploadFinished from "@inventory/catalog-domain/Upload/events/UploadFinished.event"
import { CatalogTest } from "@inventory/catalog-host/CatalogTest"

import { PeopleStillIn } from "./support/binding.ts"

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c71")
const life = Import.ref(importId)
// The upload the import is staged from, begun by `ana`: it has the import's id.
const upload = Upload.ref(importId)
const uploadBegun = UploadBegun.Event.make({ organizationId: "org_prairie", by: "ana", rows: 3, pieces: 1 })
const ana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "ana",
  name: "Ana",
  role: "editor",
  agent: O.none()
})

// The file held for the import: five headings and three rows. The import is staged with no field matched to a
// column, so every field is a question for the model and every heading is one it may pick from.
const table = StagedTable.make({
  fileName: "items.csv",
  kind: "Csv",
  sheet: O.none(),
  headerRowNumber: 1,
  columns: A.map(["Name", "Cost", "SKU", "Unit", "Tags"], (label, index) =>
    StagedColumn.make({ index, letter: String.fromCharCode(65 + index), label })
  ),
  rows: A.map(
    [
      ["Hex bolt M8", "0.42", "HBM-0008", "pcs", "steel"],
      ["Washer M8", "1.05", "WSH-0002", "pcs", ""],
      ["Nut M8", "0.10", "NUT-0008", "pcs", ""]
    ],
    (line, index) => ({
      rowNumber: index + 2,
      cells: A.map(line, (text) => StagedCell.make({ text, shown: O.none() }))
    })
  ),
  notes: []
})
const columns = O.getOrThrow(
  ColumnsText.encodeOption(fieldColumnsOf(A.map(fields, (field) => ColumnMatch.cases.None.make({ field }))))
)

/** The model's canned reply: it suggests nothing, so what the pass made does not rest on the guard. */
const nothingSuggested = SuggestAnswer.make({ names: [], categories: [], columns: [] })
const reply = '{"names":[],"categories":[],"columns":[]}'
/** The scripted model, as the adapter names the one that answered. */
const model = AnsweredBy.cases.Model.make({
  provider: "OpenRouter",
  model: CatalogTest.suggesterModel,
  fallback: false
})

/** The draft's twin with the file held for the import, as an upload leaves it. */
const fileHeld = Layer.effect(
  DraftRowsMemory,
  Ref.make(
    DraftRowsState.make({
      compared: HashMap.make([importId, { table, storedItems: [], createdIds: [], suggestions: [] }])
    })
  ).pipe(Effect.map((ref) => DraftRowsMemory.of({ ref })))
)

/**
 * What the model needs to be hosted, on the twins in memory, with the model behind the real OpenRouter adapter and an
 * allowance that always has a call. Neither system is stubbed: the story asserts each call as it was made.
 */
const handlers = CatalogHandlers.pipe(
  Layer.provide(PeopleStillIn),
  Layer.provide(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
  Layer.provide(Layer.provideMerge(HeldItemsMemory, itemRowsMemory)),
  Layer.provide(
    Layer.provideMerge(
      Layer.mergeAll(CatalogTest.suggesterAnswering(reply), CallAllowanceTaken, SuggestionStoreOnDrafts),
      Layer.provideMerge(DraftStoreMemory, fileHeld)
    )
  )
)

const story = Story.make(Catalog, { layer: handlers })

/** What the pass ends with: nothing made, answered by the model, said in the one line for no suggestions. */
const ended = O.getOrThrow(
  S.encodeOption(PassOutcomeText)(
    PassOutcome.cases.Done.make({
      made: 0,
      answeredBy: SuggestionAnswer.cases.Model.make(model),
      lines: [SuggestionLine.cases.NoSuggestions.make({})]
    })
  )
)

it.effect(
  "a press asks the model once through the OpenRouter adapter, on one call, and the pass ends on the import",
  () =>
    story(
      Story.provide(CurrentActor, ana),
      Story.given(upload, uploadBegun),
      Story.when(StageImport.Command.make({ importId, fileName: "items.csv", rows: 3, columns })),
      Story.then(upload, UploadFinished.Event.make({ by: "ana" })),
      Story.then(
        life,
        ImportStaged.Event.make({ organizationId: "org_prairie", fileName: "items.csv", rows: 3, columns, by: "ana" })
      ),
      Story.when(RecordSuggestion.Command.make({ importId })),
      // Whether a model can be asked, before a call is taken.
      Story.call(SuggesterStatus.status, undefined),
      Story.returned(SuggesterStatus.status, { availability: "On" }),
      // One call, for the member who pressed with the role she had.
      Story.call(CallAllowance.take, {
        organizationId: "org_prairie",
        memberId: "ana",
        role: "editor",
        purpose: "Suggest"
      }),
      Story.returned(CallAllowance.take, AllowanceAnswer.cases.Taken.make({})),
      // One question, answered by the canned reply as the adapter decoded it, with the model named.
      Story.call(Suggester.suggest, {}),
      Story.returned(Suggester.suggest, { value: nothingSuggested, answeredBy: model }),
      // The press, then the pass's end, both as Ana.
      Story.then(
        life,
        SuggestionRecorded.Event.make({
          by: "ana",
          agent: O.none(),
          byName: O.some("Ana"),
          role: O.some("editor"),
          pass: 1,
          opening: 0
        }),
        SuggestionPassEnded.Event.make({ pass: 1, by: "ana", outcome: ended })
      )
    )
)
