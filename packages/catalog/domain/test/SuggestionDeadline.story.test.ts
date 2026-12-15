/**
 * The deadline of a suggestion pass, as stories: a pass that never reports back is ended ten minutes after its press,
 * with the outcome the screen reads as "No suggestions were made.", so the next press is taken; a report that comes
 * after that records nothing; and a pass that reports first is left as it ended when its deadline comes. The model and
 * the allowance are stubbed in the first story, so a pass waits on the model for as long as the story lets it.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"

import { Story } from "@alchemy.run/domain/Story"

import { aiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { SuggestionAnswer, SuggestionFallback } from "@inventory/catalog-contract/Import/values/SuggestionAnswer.value"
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
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import * as RecordSuggestion from "@inventory/catalog-domain/Import/commands/RecordSuggestion.command"
import * as StageImport from "@inventory/catalog-domain/Import/commands/StageImport.command"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as SuggestionPassEnded from "@inventory/catalog-domain/Import/events/SuggestionPassEnded.event"
import * as SuggestionRecorded from "@inventory/catalog-domain/Import/events/SuggestionRecorded.event"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { passEndsAfter } from "@inventory/catalog-domain/Suggestion/Suggest.rules"
import { Suggester } from "@inventory/catalog-domain/Suggestion/Suggester.external"
import { SuggesterStatus } from "@inventory/catalog-domain/Suggestion/SuggesterStatus.external"
import { SuggestionStoreOnDrafts } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import { PassOutcome, PassOutcomeText } from "@inventory/catalog-domain/Suggestion/values/PassOutcome.value"
import { SuggestAnswer } from "@inventory/catalog-domain/Suggestion/values/SuggestAnswer.value"
import { Upload } from "@inventory/catalog-domain/Upload/Upload.aggregate"
import * as UploadBegun from "@inventory/catalog-domain/Upload/events/UploadBegun.event"
import * as UploadFinished from "@inventory/catalog-domain/Upload/events/UploadFinished.event"

import { CatalogHandlersAnyone, EveryoneStillIn } from "./session.ts"

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c72")
const life = Import.ref(importId)
const ana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "ana",
  name: "Ana",
  role: "editor",
  agent: O.none()
})

/** A millisecond short of the ten minutes a pass is given. */
const justBefore = Duration.subtract(passEndsAfter, Duration.millis(1))

// The file held for the import in the first story: five headings and three rows. The import is staged with no field
// matched to a column, so a pass has a question for the model and waits on it.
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
// The upload the import is staged from, begun by `ana`: it has the import's id.
const upload = Upload.ref(importId)
const uploadBegun = UploadBegun.Event.make({ organizationId: "org_prairie", by: "ana", rows: 3, pieces: 1 })
const stage = StageImport.Command.make({ importId, fileName: "items.csv", rows: 3, columns })
const staged = ImportStaged.Event.make({
  organizationId: "org_prairie",
  fileName: "items.csv",
  rows: 3,
  columns,
  by: "ana"
})
const press = RecordSuggestion.Command.make({ importId })

/** Ana's press, as the import records it: who pressed, as what, and which pass it numbers. */
const asked = (pass: number): SuggestionRecorded.Event =>
  SuggestionRecorded.Event.make({
    by: "ana",
    agent: O.none(),
    byName: O.some("Ana"),
    role: O.some("editor"),
    pass,
    opening: 0
  })

const outcomeText = (outcome: PassOutcome): string => O.getOrThrow(S.encodeOption(PassOutcomeText)(outcome))
/** What a deadline says of its pass: the outcome the screen reads as "No suggestions were made.". */
const unreported = outcomeText(PassOutcome.cases.Failed.make({}))
/** The scripted model, as a stubbed answer names it. */
const model = AnsweredBy.cases.Model.make({ provider: "OpenRouter", model: "test/model", fallback: false })
/** What a pass ends with when the model answers and suggests nothing. */
const nothingSuggested = outcomeText(
  PassOutcome.cases.Done.make({
    made: 0,
    answeredBy: SuggestionAnswer.cases.Model.make(model),
    lines: [SuggestionLine.cases.NoSuggestions.make({})]
  })
)
/** What a pass ends with when no file is held for the import: nothing to ask about. */
const nothingToAsk = outcomeText(
  PassOutcome.cases.Done.make({
    made: 0,
    answeredBy: SuggestionAnswer.cases.Rules.make({ cause: SuggestionFallback.cases.NoQuestions.make({}) }),
    lines: [SuggestionLine.cases.NoQuestions.make({})]
  })
)
const ended = (pass: { readonly pass: number; readonly outcome: string }): SuggestionPassEnded.Event =>
  SuggestionPassEnded.Event.make({ pass: pass.pass, by: "ana", outcome: pass.outcome })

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
 * What the model needs to be hosted, with the file held and neither the model nor the allowance given: the story
 * stubs both, so a pass waits at its first call until a step answers it.
 */
const handlersWaiting = CatalogHandlers.pipe(
  Layer.provide(EveryoneStillIn),
  Layer.provide(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
  Layer.provide(Layer.provideMerge(HeldItemsMemory, itemRowsMemory)),
  Layer.provide(Layer.provideMerge(SuggestionStoreOnDrafts, Layer.provideMerge(DraftStoreMemory, fileHeld)))
)

const waiting = Story.make(Catalog, { layer: handlersWaiting, stub: [Suggester, SuggesterStatus, CallAllowance] })
const story = Story.make(Catalog, { layer: CatalogHandlersAnyone })

/** That no pass runs on the import, and what the last one said. */
const restsWith = (outcome: string) => (state: ImportState.State) =>
  expect([ImportState.suggesting(state), ImportState.guards.Open(state) ? state.lastPass : "not open"]).toEqual([
    false,
    outcome
  ])

it.effect(
  "a pass that never reports is ended ten minutes after its press, and not a millisecond earlier; the next press is taken, and a late report records nothing",
  () =>
    waiting(
      Story.clock("2026-12-15T09:00:00.000Z"),
      Story.provide(CurrentActor, ana),
      Story.given(upload, uploadBegun),
      Story.when(stage),
      Story.then(upload, UploadFinished.Event.make({ by: "ana" })),
      Story.then(life, staged),
      Story.when(press),
      Story.then(life, asked(1)),
      // The pass asks whether a model can be asked, and is never answered.
      Story.call("first", SuggesterStatus.status, undefined),
      Story.advance(justBefore),
      Story.then(life),
      Story.advance(Duration.millis(1)),
      Story.then(life, ended({ pass: 1, outcome: unreported })),
      Story.state(life, restsWith(unreported)),
      // The import can be asked again: the second press is taken as a pass of its own.
      Story.when(press),
      Story.then(life, asked(2)),
      Story.call("second", SuggesterStatus.status, undefined),
      // The first pass reports at last, by the rules: its end is of a pass that is over, so nothing is recorded.
      Story.succeed("first", SuggesterStatus.status, { availability: "NoKey" }),
      Story.call(Suggester.suggest, {}),
      Story.fail(Suggester.suggest, aiUnavailable({ kind: "NoKey", retryable: false })),
      Story.then(life),
      // The second pass reports in time and ends itself.
      Story.succeed("second", SuggesterStatus.status, { availability: "On" }),
      Story.call(CallAllowance.take, { memberId: "ana", purpose: "Suggest" }),
      Story.succeed(CallAllowance.take, AllowanceAnswer.cases.Taken.make({})),
      Story.call(Suggester.suggest, {}),
      Story.succeed(Suggester.suggest, {
        value: SuggestAnswer.make({ names: [], categories: [], columns: [] }),
        answeredBy: model
      }),
      Story.then(life, ended({ pass: 2, outcome: nothingSuggested })),
      // Its own deadline then finds no pass running.
      Story.advance(passEndsAfter),
      Story.then(life),
      Story.state(life, restsWith(nothingSuggested))
    )
)

it.effect("a pass that reports first is left as it ended when its deadline comes", () =>
  story(
    Story.clock("2026-12-15T09:00:00.000Z"),
    Story.provide(CurrentActor, ana),
    Story.given(life, staged),
    Story.when(press),
    // No file is held for this import, so the pass has nothing to ask and ends at once.
    Story.then(life, asked(1), ended({ pass: 1, outcome: nothingToAsk })),
    Story.advance(passEndsAfter),
    Story.then(life),
    Story.state(life, restsWith(nothingToAsk)),
    // The press after it is a pass of its own, with a deadline of its own that does nothing either.
    Story.when(press),
    Story.then(life, asked(2), ended({ pass: 2, outcome: nothingToAsk })),
    Story.advance(passEndsAfter),
    Story.then(life)
  )
)
