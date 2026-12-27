/**
 * The deadline of a suggestion pass, as stories: a pass that never reports back is ended ten minutes after its press,
 * with the outcome the screen reads as "No suggestions were made.", so the next press is taken; a report that comes
 * after that records nothing; and a pass that reports first is left as it ended when its deadline comes. The model and
 * the allowance are stubbed in the first story, so a pass waits on the model for as long as the story lets it.
 *
 * A third story fails the model's one call with `AiUnavailable`: the rules answer, the pass ends saying so, and the run
 * `SuggestOnAsk` started reads `Completed` with that outcome under the key the policy gives it, the import and the
 * press's place in its history. Starting that run again under the same key is the library's keyed start, which wakes
 * no run that exists: the story shows it asks nothing and records nothing, not how the policy keys its runs.
 * Scoring stories read the stored suggestions after the pass ends and assert each external call. They cover
 * probabilities beside the guard's confidence, scoring with no key, a failed score, and a used-up allowance.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"

import type { Step, StoryFailure } from "@alchemy.run/domain/Story"
import { Story } from "@alchemy.run/domain/Story"

import { aiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { SuggestionAnswer, SuggestionFallback } from "@inventory/catalog-contract/Import/values/SuggestionAnswer.value"
import { SuggestionLine } from "@inventory/catalog-contract/Import/values/SuggestionLine.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { suggestionField } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { CallAllowance } from "@inventory/catalog-domain/Answer/CallAllowance.external"
import { AllowanceAnswer } from "@inventory/catalog-domain/Answer/values/AllowanceAnswer.value"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import type { DraftRowsMemoryShape } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { DraftRowsMemory, DraftRowsState, DraftStoreMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import { ImportNoticesOff } from "@inventory/catalog-domain/Import/TeamChannel.memory"
import * as RecordSuggestion from "@inventory/catalog-domain/Import/commands/RecordSuggestion.command"
import * as StageImport from "@inventory/catalog-domain/Import/commands/StageImport.command"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as SuggestionPassEnded from "@inventory/catalog-domain/Import/events/SuggestionPassEnded.event"
import * as SuggestionRecorded from "@inventory/catalog-domain/Import/events/SuggestionRecorded.event"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { Decider } from "@inventory/catalog-domain/Suggestion/Decider.external"
import { DeciderStatus } from "@inventory/catalog-domain/Suggestion/DeciderStatus.external"
import { passEndsAfter } from "@inventory/catalog-domain/Suggestion/Suggest.rules"
import { Suggester } from "@inventory/catalog-domain/Suggestion/Suggester.external"
import { SuggesterStatus } from "@inventory/catalog-domain/Suggestion/SuggesterStatus.external"
import { DeciderOff, SuggestionStoreOnDrafts } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import { PassOutcome, PassOutcomeText } from "@inventory/catalog-domain/Suggestion/values/PassOutcome.value"
import { SuggestAnswer } from "@inventory/catalog-domain/Suggestion/values/SuggestAnswer.value"
import { Upload } from "@inventory/catalog-domain/Upload/Upload.aggregate"
import * as UploadBegun from "@inventory/catalog-domain/Upload/events/UploadBegun.event"
import * as UploadFinished from "@inventory/catalog-domain/Upload/events/UploadFinished.event"

import { SuggestionPass } from "../src/Suggestion/SuggestionPass.saga.ts"
import { ImportKey } from "../src/values/ImportKey.id.ts"
import { runWithRetries } from "./policyRun.ts"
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
/**
 * What a pass ends with when the model fails and the rules answer: the file has no description to name a row from, so
 * the rules make nothing, and the reason names the model's trouble.
 */
const rulesAfterDown = PassOutcome.cases.Done.make({
  made: 0,
  answeredBy: SuggestionAnswer.cases.Rules.make({ cause: SuggestionFallback.cases.ModelFailed.make({ kind: "Down" }) }),
  lines: [SuggestionLine.cases.NoSuggestions.make({})]
})
/** The run of the first pass: keyed by the import and the place of the press in its history, after the staging. */
const firstRun = `${importId}:2`
/**
 * Where a run of the pass is, as `Story.saga` compares it: completed with what the pass did. Only the case these
 * stories assert is named; the step compares its fields with the run's own.
 */
type PassRun = Data.TaggedEnum<{ readonly Completed: { readonly result: { readonly outcome: PassOutcome } } }>
const PassRun = Data.taggedEnum<PassRun>()
const ended = (pass: { readonly pass: number; readonly outcome: string }): SuggestionPassEnded.Event =>
  SuggestionPassEnded.Event.make({ pass: pass.pass, by: "ana", outcome: pass.outcome })

const draftWithFile = DraftRowsState.make({
  compared: HashMap.make([importId, { table, storedItems: [], createdIds: [], suggestions: [] }])
})

const fileHeld = Layer.effect(
  DraftRowsMemory,
  Ref.make(draftWithFile).pipe(Effect.map((ref) => DraftRowsMemory.of({ ref })))
)

const handlersWithFile = (drafts: Layer.Layer<DraftRowsMemory>) =>
  CatalogHandlers.pipe(
    Layer.provide(EveryoneStillIn),
    Layer.provide(ImportNoticesOff),
    Layer.provide(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
    Layer.provide(Layer.provideMerge(HeldItemsMemory, itemRowsMemory)),
    Layer.provide(Layer.provideMerge(SuggestionStoreOnDrafts, Layer.provideMerge(DraftStoreMemory, drafts)))
  )

const waiting = Story.make(Catalog, {
  layer: handlersWithFile(fileHeld).pipe(Layer.provide(DeciderOff)),
  stub: [Suggester, SuggesterStatus, CallAllowance]
})
const story = Story.make(Catalog, { layer: CatalogHandlersAnyone })

/**
 * The steps the stubbed stories start with: the upload Ana began is staged as the import with no field matched, and
 * she presses Suggest fixes, which the import records as its first pass.
 */
const stagedAndPressed: ReadonlyArray<Step> = [
  Story.clock("2026-12-15T09:00:00.000Z"),
  Story.provide(CurrentActor, ana),
  Story.given(upload, uploadBegun),
  Story.when(stage),
  Story.then(upload, UploadFinished.Event.make({ by: "ana" })),
  Story.then(life, staged),
  Story.when(press),
  Story.then(life, asked(1))
]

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
      ...stagedAndPressed,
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
      // The first pass reports at last, by the rules: with no key, no call is taken and no model asked, and its end is
      // of a pass that is over, so nothing is recorded.
      Story.succeed("first", SuggesterStatus.status, { availability: "NoKey" }),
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
    ).pipe(runWithRetries)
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
  ).pipe(runWithRetries)
)

it.effect(
  "a model that fails is answered by the rules: the pass ends saying why, its run completes with that outcome, and a second start of the same run asks nothing",
  () =>
    waiting(
      ...stagedAndPressed,
      Story.call(SuggesterStatus.status, undefined),
      Story.succeed(SuggesterStatus.status, { availability: "On" }),
      // One call, taken under the run's own key, so a step tried again takes no second one.
      Story.call(CallAllowance.take, { memberId: "ana", purpose: "Suggest", key: `suggest/${firstRun}` }),
      Story.succeed(CallAllowance.take, AllowanceAnswer.cases.Taken.make({})),
      Story.call(Suggester.suggest, { fileName: "items.csv" }),
      Story.fail(Suggester.suggest, aiUnavailable({ kind: "Down", retryable: true })),
      // The rules answer, and the pass ends with what they made and the model's trouble as the reason.
      Story.then(life, ended({ pass: 1, outcome: outcomeText(rulesAfterDown) })),
      Story.saga(SuggestionPass, firstRun, PassRun.Completed({ result: { outcome: rulesAfterDown } })),
      // The library's keyed start: a run that exists is not started again, so no call and no new fact.
      Story.start(SuggestionPass, firstRun, {
        importId: ImportKey.make(importId),
        organizationId: "org_prairie",
        by: "ana",
        byName: "Ana",
        role: "editor",
        pass: 1,
        opening: 0
      }),
      Story.then(life),
      Story.saga(SuggestionPass, firstRun, PassRun.Completed({ result: { outcome: rulesAfterDown } })),
      // Its deadline then finds no pass running.
      Story.advance(passEndsAfter),
      Story.then(life),
      Story.state(life, restsWith(outcomeText(rulesAfterDown)))
    ).pipe(runWithRetries)
)

const columnFixes = [
  { field: "name", heading: "Name" },
  { field: "unitCost", heading: "Cost" },
  { field: "sku", heading: "SKU" }
] as const

const answerWithColumns: ReadonlyArray<Step> = [
  Story.call(SuggesterStatus.status, undefined),
  Story.succeed(SuggesterStatus.status, { availability: "On" }),
  Story.call(CallAllowance.take, { memberId: "ana", purpose: "Suggest", key: `suggest/${firstRun}` }),
  Story.succeed(CallAllowance.take, AllowanceAnswer.cases.Taken.make({})),
  Story.call(Suggester.suggest, { fileName: "items.csv" }),
  Story.succeed(Suggester.suggest, {
    value: SuggestAnswer.make({ names: [], categories: [], columns: columnFixes }),
    answeredBy: model
  }),
  Story.call(DeciderStatus.status, undefined)
]

const columnsStored = outcomeText(
  PassOutcome.cases.Done.make({
    made: columnFixes.length,
    answeredBy: SuggestionAnswer.cases.Model.make(model),
    lines: [SuggestionLine.cases.Columns.make({ count: columnFixes.length })]
  })
)

const scoringStory = Effect.fnUntraced(function* ({
  scores,
  scoring
}: {
  readonly scores: ReadonlyArray<O.Option<number>>
  readonly scoring: ReadonlyArray<Step>
}): Effect.fn.Return<void, StoryFailure> {
  const held = yield* Ref.make(draftWithFile)
  const drafts = Layer.sync(DraftRowsMemory, () => {
    const ref: DraftRowsMemoryShape["ref"] = held
    return DraftRowsMemory.of({ ref })
  })
  const scored = Story.make(Catalog, {
    layer: handlersWithFile(drafts),
    stub: [Suggester, SuggesterStatus, CallAllowance, Decider, DeciderStatus]
  })
  yield* scored(
    ...stagedAndPressed,
    ...answerWithColumns,
    ...scoring,
    Story.then(life, ended({ pass: 1, outcome: columnsStored }))
  ).pipe(runWithRetries)
  const { compared } = yield* Ref.get(held)
  const stored = compared.pipe(HashMap.get(importId), O.getOrThrow)
  expect(
    A.map(stored.suggestions, (suggestion) => [
      suggestionField(suggestion),
      suggestion.by.kind,
      suggestion.confidence,
      suggestion.score
    ])
  ).toEqual(A.map(columnFixes, ({ field }, index) => [field, "Model", "Medium", scores[index]]))
})

const scoreTake = Story.call(CallAllowance.take, {
  organizationId: "org_prairie",
  memberId: "ana",
  role: "editor",
  purpose: "Score"
})
const scoreOn = Story.succeed(DeciderStatus.status, { availability: "On" })

const scoreQuestion = ({
  field,
  heading
}: {
  readonly field: Field
  readonly heading: string
}): ReadonlyArray<Step> => [
  scoreTake,
  Story.succeed(CallAllowance.take, AllowanceAnswer.cases.Taken.make({})),
  Story.call(Decider.score, { field, from: "", to: field, heading: O.some(heading) })
]

it.effect("stores a distinct probability for each model fix and keeps the guard's confidence", () =>
  scoringStory({
    scores: [O.some(0.1), O.some(0.8), O.some(0.4)],
    scoring: [
      scoreOn,
      ...scoreQuestion(columnFixes[0]),
      Story.succeed(Decider.score, { probability: 0.1 }),
      ...scoreQuestion(columnFixes[1]),
      Story.succeed(Decider.score, { probability: 0.8 }),
      ...scoreQuestion(columnFixes[2]),
      Story.succeed(Decider.score, { probability: 0.4 })
    ]
  })
)

it.effect("takes no scoring calls and keeps every model fix when the scorer has no key", () =>
  scoringStory({
    scores: [O.none(), O.none(), O.none()],
    scoring: [Story.succeed(DeciderStatus.status, { availability: "NoKey" })]
  })
)

it.effect("keeps the fix with no score when scoring fails and still scores later fixes", () =>
  scoringStory({
    scores: [O.none(), O.some(0.8), O.some(0.4)],
    scoring: [
      scoreOn,
      ...scoreQuestion(columnFixes[0]),
      Story.fail(Decider.score, aiUnavailable({ kind: "Down", retryable: true })),
      ...scoreQuestion(columnFixes[1]),
      Story.succeed(Decider.score, { probability: 0.8 }),
      ...scoreQuestion(columnFixes[2]),
      Story.succeed(Decider.score, { probability: 0.4 })
    ]
  })
)

it.effect("stops taking calls once the day is used up and keeps the remaining fixes", () =>
  scoringStory({
    scores: [O.some(0.1), O.none(), O.none()],
    scoring: [
      scoreOn,
      ...scoreQuestion(columnFixes[0]),
      Story.succeed(Decider.score, { probability: 0.1 }),
      scoreTake,
      Story.succeed(
        CallAllowance.take,
        AllowanceAnswer.cases.UsedUp.make({ dailyCalls: O.some(40), reason: "Today's calls are used up." })
      )
    ]
  })
)
