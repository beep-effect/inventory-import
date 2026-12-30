/**
 * Review decisions, permissions and undo on the model in memory. Group.story.test.ts covers groups.
 * StoryCoverage.test.ts checks that each command and refusal appears. Assert every affected instance after
 * an accepted step. A story fails on any event or refusal left unaccounted for.
 *
 * Where the cases in WaitedRows went when one command replaced a batch save (parent of 8cdd05a771).
 * The right column gives the opening words of the story in this file. The two checks that used to run
 * between comparing and writing have no such interval in Deciding. Its transition rules are checked by
 * Deciding.prove.test.ts even when both presses come from one person.
 *
 * | WaitedRows.test.ts | Review story or reason the case ended |
 * | --- | --- |
 * | Decided since, other rows written | a stale row leaves the next row free |
 * | Stored value among those named | use mine |
 * | Empty decision and none | a save that leaves the row as it is |
 * | Clear over a new decision or a seen one | a clear must name the decision it clears |
 * | Sent twice after a lost answer | a press sent twice with a match landing between |
 * | Use mine | use mine |
 * | Unnamed rows and extra keys in over | a stale row leaves the next row free. Each command names one row. |
 * | A colleague changes this row | when someone else decided the row first |
 * | A colleague changes another row | another person's act lands before the screen's own waiting act |
 * | A colleague puts back a row | when the decision its sender saw was taken back and an older one is there again |
 * | Confirm wins | on a confirmed import nothing is reviewed |
 * | Every retry overtaken | The retry loop left. A stale first attempt ends in when someone else decided the row first. |
 * | Another tab of the same sender | a stale row leaves the next row free |
 * | The store reports moved even on an empty delta | No revision comparison. See a save that leaves the row as it is. |
 * | Viewer and stranger | a viewer changes nothing / an admin of another organization changes nothing |
 * | A save of the stored value after comparison | No second write. See a save that leaves the row as it is. |
 *
 * | WaitedRows.property.test.ts | Review story or reason the case ended |
 * | --- | --- |
 * | Each unnamed row is safe to write | use mine / a press drawn before an undo / a decision its sender saw |
 * | Defect with unchanged row | The old runner left. Story requires the exact typed refusal in each of these cases. |
 * | Typed refusal with unchanged row | when the decision its sender saw was taken back and an older one is there again |
 *
 * | WaitedRows.slow.test.ts | Review story |
 * | --- | --- |
 * | A stale decision beside a writable row | a stale row leaves the next row free |
 * | Own decision, set or cleared | a save that leaves the row as it is |
 * | Viewer and stranger | a viewer changes nothing / an id no import has |
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { Story } from "@alchemy.run/domain/Story"

import { SuggestionAnswer, SuggestionFallback } from "@inventory/catalog-contract/Import/values/SuggestionAnswer.value"
import { SuggestionLine } from "@inventory/catalog-contract/Import/values/SuggestionLine.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { ActingAgent, Actor, CurrentActor, throughAgent } from "@inventory/catalog-domain/Actor/Actor.context"
import { Catalog } from "@inventory/catalog-domain/Catalog.model"
import { ResultCounts } from "@inventory/catalog-domain/Draft/values/ResultCounts.value"
import { Group } from "@inventory/catalog-domain/Group/Group.aggregate"
import * as GroupDecided from "@inventory/catalog-domain/Group/events/GroupDecided.event"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import {
  ConfirmedSince,
  ImportNotFound,
  MatchedSince,
  NoImportThere,
  NotOpen,
  NotPermitted,
  ReviewMovedOn,
  StillBeingTakenBack,
  WithdrawnSince
} from "@inventory/catalog-domain/Import/Import.rejection"
import { ItemsSettled } from "@inventory/catalog-domain/Import/ItemsSettled.view"
import * as ConfirmImport from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import {
  CountsDoNotAddUp,
  NotWhatWasShown,
  PlanBehind
} from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import * as EndSuggestionPass from "@inventory/catalog-domain/Import/commands/EndSuggestionPass.command"
import * as ExpireSuggestionPass from "@inventory/catalog-domain/Import/commands/ExpireSuggestionPass.command"
import * as MarkItemsTakenBack from "@inventory/catalog-domain/Import/commands/MarkItemsTakenBack.command"
import * as MarkItemsWritten from "@inventory/catalog-domain/Import/commands/MarkItemsWritten.command"
import * as MatchColumn from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
import * as RecordSuggestion from "@inventory/catalog-domain/Import/commands/RecordSuggestion.command"
import { SuggestionsStillRunning } from "@inventory/catalog-domain/Import/commands/RecordSuggestion.command"
import * as RemoveImport from "@inventory/catalog-domain/Import/commands/RemoveImport.command"
import { HasItemsInForce } from "@inventory/catalog-domain/Import/commands/RemoveImport.command"
import * as ReopenImport from "@inventory/catalog-domain/Import/commands/ReopenImport.command"
import { NotClosed } from "@inventory/catalog-domain/Import/commands/ReopenImport.command"
import * as StageImport from "@inventory/catalog-domain/Import/commands/StageImport.command"
import { AlreadyStaged } from "@inventory/catalog-domain/Import/commands/StageImport.command"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import {
  ItemsStillBeingWritten,
  MoreKeptThanInForce,
  NotImported
} from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as WithdrawAct from "@inventory/catalog-domain/Import/commands/WithdrawAct.command"
import * as ActCounted from "@inventory/catalog-domain/Import/events/ActCounted.event"
import * as ActWithdrawn from "@inventory/catalog-domain/Import/events/ActWithdrawn.event"
import * as ColumnMatched from "@inventory/catalog-domain/Import/events/ColumnMatched.event"
import * as GroupCounted from "@inventory/catalog-domain/Import/events/GroupCounted.event"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportRemoved from "@inventory/catalog-domain/Import/events/ImportRemoved.event"
import * as ImportReopened from "@inventory/catalog-domain/Import/events/ImportReopened.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
import * as ItemsTakenBack from "@inventory/catalog-domain/Import/events/ItemsTakenBack.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import * as SuggestionPassEnded from "@inventory/catalog-domain/Import/events/SuggestionPassEnded.event"
import * as SuggestionRecorded from "@inventory/catalog-domain/Import/events/SuggestionRecorded.event"
import { ItemKept } from "@inventory/catalog-domain/Import/values/TakeBackWalk.value"
import { DecidedBeforeTheConfirm, NotYourStep, UndoneSince } from "@inventory/catalog-domain/Review/Review.rejection"
import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import { DecidedSince, NoLongerThere, PutBackSince } from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import { HistoryEnds, NotWhatWasUnder } from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import { Row } from "@inventory/catalog-domain/Row/Row.aggregate"
import * as RowDecided from "@inventory/catalog-domain/Row/events/RowDecided.event"
import * as StepUndone from "@inventory/catalog-domain/Row/events/StepUndone.event"
import { PassOutcome, PassOutcomeText } from "@inventory/catalog-domain/Suggestion/values/PassOutcome.value"
import { Upload } from "@inventory/catalog-domain/Upload/Upload.aggregate"
import * as UploadBegun from "@inventory/catalog-domain/Upload/events/UploadBegun.event"
import * as UploadFinished from "@inventory/catalog-domain/Upload/events/UploadFinished.event"
import { Level, letGo, noLevel, seal } from "@inventory/catalog-domain/values/Level.value"
import { AgentRun } from "@inventory/kernel/AgentRun"

import { ImportOutcomes } from "../src/Draft/ImportOutcomes.query.ts"
import { ImportResultCounts } from "../src/Draft/ImportResultCounts.query.ts"
import { ImportChanges } from "../src/Import/ImportChanges.query.ts"
import {
  ConfirmPressed,
  Confirmed,
  ImportHistory,
  TakeBackPressed,
  TakenBack
} from "../src/Import/ImportHistory.stream.ts"
import { PastImports } from "../src/Import/PastImports.query.ts"
import { TakeBackPreview } from "../src/Import/TakeBackPreview.query.ts"
import { columnsByHand, columnsByHeading, skuInA, skuInB, tagsNone, unitCostListPrice, uomUnit } from "./columnTexts.ts"
import { runWithRetries } from "./policyRun.ts"
import { CatalogHandlersAnyone } from "./session.ts"

const story = Story.make(Catalog, { layer: CatalogHandlersAnyone })
const id = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
// Another import of the same organization: a row instance kept under its id is not this import's.
const otherImport = "0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c56"
const life = Import.ref(id)
const row3 = Row.ref(`${id}/row-3`)
const row7 = Row.ref(`${id}/row-7`)
const row12 = Row.ref(`${id}/row-12`)
const g1 = Group.ref(`${id}/g1`)

/** The name a member's press records: each test actor is named for its member id ("ana" is Ana). */
const nameOf = (member: string): O.Option<string> => O.some(Str.capitalize(member))
const ana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "ana",
  name: "Ana",
  role: "editor",
  agent: O.none()
})
const dana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "dana",
  name: "Dana",
  role: "editor",
  agent: O.none()
})
const admin: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "ada",
  name: "Ada",
  role: "admin",
  agent: O.none()
})
const anaViewer: Actor = Actor.make(Struct.assign(ana, { role: "viewer" } as const))
// An admin of another organization: a role is no key to an organization's imports.
const oli: Actor = Actor.make({
  organizationId: "org_other",
  memberId: "oli",
  name: "Oli",
  role: "admin",
  agent: O.none()
})
// The upload the import is staged from, begun by `ana`: it has the import's id.
const upload = Upload.ref(id)
const uploadBegun = UploadBegun.Event.make({ organizationId: "org_prairie", by: "ana", rows: 200, pieces: 1 })
const staged = ImportStaged.Event.make({
  organizationId: "org_prairie",
  fileName: "items.csv",
  rows: 200,
  columns: columnsByHeading,
  by: "ana"
})
// What a pass ends with when no file is held for the import: nothing to ask about, said in one line by the rules.
const nothingToAsk = O.getOrThrow(
  S.encodeOption(PassOutcomeText)(
    PassOutcome.cases.Done.make({
      made: 0,
      answeredBy: SuggestionAnswer.cases.Rules.make({ cause: SuggestionFallback.cases.NoQuestions.make({}) }),
      lines: [SuggestionLine.cases.NoQuestions.make({})]
    })
  )
)
/** Dana's press of Suggest fixes on an import never confirmed, as an editor: who acted for her, and which pass. */
const suggestionAsked = (asked: {
  readonly agent: O.Option<"Suggestions">
  readonly pass: number
}): SuggestionRecorded.Event =>
  SuggestionRecorded.Event.make({
    by: "dana",
    agent: asked.agent,
    byName: O.some("Dana"),
    role: O.some("editor"),
    pass: asked.pass,
    opening: 0
  })
/** The end of Dana's pass, recorded by the pass as her. */
const passEnded = (pass: number): SuggestionPassEnded.Event =>
  SuggestionPassEnded.Event.make({ pass, by: "dana", outcome: nothingToAsk })
const leftOut = '{"out":true}'
const kept = '{"kept":true}'
const typed = '{"edits":{"name":"Hex bolt M8"}}'
// A group's texts as the screen writes them (`GroupPatches`, `GroupRows`): `DraftRows` reads them.
const patch = '[{"kind":"Accept","column":"unitCost","lift":false}]'
const rowsThreeAndTwelve = '[["row-3","row-12"]]'

// What a story's act holds unless it says otherwise: opened at revision 0, nothing seen of a group or an undo, not
// covered, not as it reads, made on revision 0.
const actStart = { sawGroup: 0, covered: false, asItReads: false, opening: 0, sawUndone: 0, madeOn: 0 }
const act = (
  input: { readonly row: string; readonly step: string; readonly saw: number; readonly flags: string } & Partial<
    typeof actStart
  >
) => {
  const given = { ...actStart, ...input }
  return DecideRow.Command.make({
    importId: id,
    row: RowId.make(given.row),
    step: given.step,
    sawGroup: given.sawGroup,
    covered: given.covered,
    asItReads: given.asItReads,
    opening: given.opening,
    saw: given.saw,
    sawUndone: given.sawUndone,
    flags: given.flags,
    madeOn: given.madeOn,
    label: "Decide"
  })
}
// An undo's starting values: as an act's, and no level under it.
const undoStart = { opening: 0, sawGroup: 0, covered: false, next: noLevel, below: "", madeOn: 0, sawUndone: 0 }
const undo = (
  input: { readonly row: string; readonly undo: number; readonly step: string } & Partial<typeof undoStart>
) => {
  const given = { ...undoStart, ...input }
  return UndoRowStep.Command.make({
    importId: id,
    row: RowId.make(given.row),
    undo: given.undo,
    step: given.step,
    sawGroup: given.sawGroup,
    covered: given.covered,
    madeOn: given.madeOn,
    sawUndone: given.sawUndone,
    opening: given.opening,
    next: given.next,
    below: given.below
  })
}
// Where a recorded decision is, unless a story says otherwise: this import, Prairie's, made on revision 0.
const decidedStart: { readonly madeOn: number; readonly organizationId: string; readonly importId: string } = {
  madeOn: 0,
  organizationId: "org_prairie",
  importId: id
}
const decided = (
  input: { readonly change: number; readonly by: string; readonly step: string; readonly flags: string } & Partial<
    typeof decidedStart
  >
) => {
  const given = { ...decidedStart, ...input }
  return RowDecided.Event.make({
    importId: ImportId.make(given.importId),
    organizationId: given.organizationId,
    change: given.change,
    by: given.by,
    step: given.step,
    flags: given.flags,
    madeOn: given.madeOn,
    label: "Decide"
  })
}
// What an act counted holds unless a story says otherwise: made on revision 0.
const madeOnStart = { madeOn: 0 }
const counted = (
  input: {
    readonly change: number
    readonly step: string
    readonly row: string
    readonly by: string
    readonly flags: string
  } & Partial<typeof madeOnStart>
) => {
  const given = { ...madeOnStart, ...input }
  return ActCounted.Event.make({
    change: given.change,
    step: given.step,
    row: RowId.make(given.row),
    label: "Decide",
    holds: O.some(given.change),
    by: given.by,
    actor: given.by,
    actorName: nameOf(given.by),
    flags: given.flags,
    madeOn: given.madeOn
  })
}
// An undo, as the import counts it: what the row holds after it, whose that is, and who acted (Ana, unless a story
// says otherwise).
const undoneStart = { madeOn: 0, actor: "ana" }
const undone = (
  input: {
    readonly change: number
    readonly row: string
    readonly step: string
    readonly holds: number
    readonly by: string
    readonly flags: string
  } & Partial<typeof undoneStart>
) => {
  const given = { ...undoneStart, ...input }
  return ActCounted.Event.make({
    change: given.change,
    step: given.step,
    row: RowId.make(given.row),
    label: "undo",
    holds: given.holds === 0 ? O.none() : O.some(given.holds),
    by: given.by,
    actor: given.actor,
    actorName: nameOf(given.actor),
    flags: given.flags,
    madeOn: given.madeOn
  })
}
const counts = { created: 155, updated: 0, already: 0, notImported: 45 }
const confirm = (input: { readonly seen: number; readonly planAt: number }) =>
  ConfirmImport.Command.make({
    importId: id,
    shown: "155",
    plan: "155",
    planId: `confirm-${input.seen + 1}`,
    ...counts,
    ...input
  })
// A confirm recorded as change `change`, by Ana with the sample's counts, unless `more` says otherwise.
const confirmedAs: {
  (more: Partial<typeof counts & { readonly by: string }>): (change: number) => ImportConfirmed.Event
  (change: number, more: Partial<typeof counts & { readonly by: string }>): ImportConfirmed.Event
} = dual(2, (change: number, more: Partial<typeof counts & { readonly by: string }>): ImportConfirmed.Event =>
  ImportConfirmed.Event.make({ change, plan: `confirm-${change}`, ...counts, by: "ana", ...more })
)
const confirmed = (change: number) => confirmedAs(change, {})
const written = (input: { readonly change: number; readonly created: number; readonly updated: number }) =>
  ItemsWritten.Event.make({
    plan: `confirm-${input.change}`,
    created: input.created,
    updated: input.updated,
    skipped: []
  })
const walk = (input: { readonly takeBack: number; readonly removed: number }) => ({
  takeBack: input.takeBack,
  removed: input.removed,
  restored: 0,
  kept: 0,
  keptReplaced: 0,
  keptRows: []
})
const walked = (input: { readonly takeBack: number; readonly removed: number }) =>
  ItemsTakenBack.Event.make({ ...walk(input), by: "ana" })
// What the registered walk (`TakeBackItems`, started by `TakeBackItemsOnTakenBack`) records in a story: its world holds
// no item, so it takes out, puts back and keeps nothing, and the import keeps none in force. A story that needs the
// walk's numbers, or the time before it is recorded, gives them as history.
const walkedNothing = (takeBack: number) => walked({ takeBack, removed: 0 })
const markWalked = (input: { readonly takeBack: number; readonly removed: number }) =>
  MarkItemsTakenBack.Command.make({ importId: id, ...walk(input) })
const markWritten = (input: { readonly change: number; readonly created: number; readonly updated: number }) =>
  MarkItemsWritten.Command.make({
    importId: id,
    plan: `confirm-${input.change}`,
    created: input.created,
    updated: input.updated,
    skipped: []
  })
// Two choices a screen sent and got no answer to: a step is a UUID there, and a withdrawal takes no other.
const lost = "5b2f8a40-6c1d-4e7a-8f33-1a9c0d2e4b61"
const other = "5b2f8a40-6c1d-4e7a-8f33-1a9c0d2e4b62"
const withdraw = (step: string) => WithdrawAct.Command.make({ importId: id, step })
const withdrawn = (input: { readonly step: string; readonly by: string }) => ActWithdrawn.Event.make(input)
const level = (input: {
  readonly change: number
  readonly by: string
  readonly step: string
  readonly flags: string
}): Level =>
  Level.make({
    change: input.change,
    by: input.by,
    step: input.step,
    flags: input.flags,
    madeOn: 0,
    label: "Decide",
    bySize: input.by.length,
    stepSize: input.step.length,
    flagsSize: input.flags.length,
    labelSize: "Decide".length
  })
// One recorded act, as the events it leaves on the row and on the import.
const recorded: {
  (
    ref: typeof row3,
    row: string
  ): (
    input: {
      readonly change: number
      readonly by: string
      readonly step: string
      readonly flags: string
    } & Partial<typeof madeOnStart>
  ) => readonly [ReturnType<typeof Story.then>, ReturnType<typeof Story.then>]
  (
    input: {
      readonly change: number
      readonly by: string
      readonly step: string
      readonly flags: string
    } & Partial<typeof madeOnStart>,
    ref: typeof row3,
    row: string
  ): readonly [ReturnType<typeof Story.then>, ReturnType<typeof Story.then>]
} = dual(
  3,
  (
    input: {
      readonly change: number
      readonly by: string
      readonly step: string
      readonly flags: string
    } & Partial<typeof madeOnStart>,
    ref: typeof row3,
    row: string
  ): readonly [ReturnType<typeof Story.then>, ReturnType<typeof Story.then>] => [
    Story.then(ref, decided(input)),
    Story.then(life, counted({ row, ...input }))
  ]
)
// A group act opened at revision 0 unless a story says otherwise.
const openingStart = { opening: 0 }
const group = (input: { readonly step: string; readonly seen: number } & Partial<typeof openingStart>) =>
  DecideGroup.Command.make({
    importId: id,
    step: input.step,
    opening: { ...openingStart, ...input }.opening,
    seen: input.seen,
    madeOn: 0,
    patch,
    rows: rowsThreeAndTwelve,
    count: 2,
    label: "2 fixes accepted"
  })
// Ana's group g1 over rows 3 and 12, as the group and the import hold it once it was recorded as change `change`, in
// Prairie's import unless `where` says otherwise.
const groupStart: { readonly organizationId: string; readonly importId: string; readonly step: string } = {
  organizationId: "org_prairie",
  importId: id,
  step: "g1"
}
const groupDecidedIn: {
  (where: Partial<typeof groupStart>): (change: number) => GroupDecided.Event
  (change: number, where: Partial<typeof groupStart>): GroupDecided.Event
} = dual(2, (change: number, where: Partial<typeof groupStart>): GroupDecided.Event => {
  const given = { ...groupStart, ...where }
  return GroupDecided.Event.make({
    importId: ImportId.make(given.importId),
    organizationId: given.organizationId,
    change,
    by: "ana",
    byName: O.some("Ana"),
    step: given.step,
    patch,
    rows: rowsThreeAndTwelve,
    count: 2,
    madeOn: 0,
    label: "2 fixes accepted",
    under: 0
  })
})
const groupDecided = (change: number) => groupDecidedIn(change, {})
const groupCounted = (change: number) =>
  GroupCounted.Event.make({ change, step: "g1", rows: 2, label: "2 fixes accepted", by: "ana", top: change })

// ---- a file staged, a suggestion
it.effect("a viewer may not stage a file; an editor stages it, once", () =>
  story(
    Story.provide(CurrentActor, anaViewer),
    Story.when(StageImport.Command.make({ importId: id, fileName: "items.csv", rows: 200, columns: columnsByHeading })),
    Story.rejected(NotPermitted.make({ required: "editor" })),
    Story.provide(CurrentActor, ana),
    Story.given(upload, uploadBegun),
    Story.when(StageImport.Command.make({ importId: id, fileName: "items.csv", rows: 200, columns: columnsByHeading })),
    Story.then(upload, UploadFinished.Event.make({ by: "ana" })),
    Story.then(life, staged),
    Story.provide(CurrentActor, dana),
    Story.when(StageImport.Command.make({ importId: id, fileName: "items.csv", rows: 12, columns: skuInA })),
    Story.rejected(AlreadyStaged.make({}))
  )
)
it.effect("a suggestion is recorded as its asker's and changes no number; a viewer's is refused", () =>
  story(
    Story.given(life, staged),
    Story.provide(CurrentActor, dana),
    Story.when(RecordSuggestion.Command.make({ importId: id })),
    // The press starts its pass, which ends at once: no file is held for this import, so there is nothing to ask.
    Story.then(life, suggestionAsked({ agent: O.none(), pass: 1 }), passEnded(1)),
    // The next change is still number 1.
    Story.when(MatchColumn.Command.make({ importId: id, columns: tagsNone, saw: 0, opening: 0 })),
    Story.then(
      life,
      ColumnMatched.Event.make({ change: 1, matching: 1, columns: tagsNone, by: "dana", byName: O.some("Dana") })
    ),
    Story.provide(CurrentActor, anaViewer),
    Story.when(RecordSuggestion.Command.make({ importId: id })),
    Story.rejected(NotPermitted.make({ required: "editor" }))
  ).pipe(runWithRetries)
)
// A pass that has not ended, as history: the press is recorded and nothing has reported back.
it.effect("a press while a pass runs is refused; the pass's own end frees the next press", () =>
  story(
    Story.given(life, staged, suggestionAsked({ agent: O.none(), pass: 1 })),
    Story.provide(CurrentActor, dana),
    Story.when(RecordSuggestion.Command.make({ importId: id })),
    Story.rejected(SuggestionsStillRunning.make({})),
    Story.when(EndSuggestionPass.Command.make({ importId: id, pass: 1, opening: 0, outcome: nothingToAsk })),
    Story.then(life, passEnded(1)),
    Story.when(RecordSuggestion.Command.make({ importId: id })),
    Story.then(life, suggestionAsked({ agent: O.none(), pass: 2 }), passEnded(2))
  ).pipe(runWithRetries)
)
it.effect("the deadline's command ends the pass it was set for, and the next press is taken", () =>
  story(
    Story.given(life, staged, suggestionAsked({ agent: O.none(), pass: 1 })),
    Story.provide(CurrentActor, dana),
    Story.when(ExpireSuggestionPass.Command.make({ importId: id, pass: 1, outcome: nothingToAsk })),
    Story.then(life, passEnded(1)),
    Story.when(RecordSuggestion.Command.make({ importId: id })),
    Story.then(life, suggestionAsked({ agent: O.none(), pass: 2 }), passEnded(2))
  ).pipe(runWithRetries)
)
// The Suggestions agent as the suggestions' handler runs it (`suggester` in `Suggestions`).
const suggestions = AgentRun.make({ agent: "Suggestions", maxRole: "editor" })
// An agent acts for the person: the suggestion is recorded as theirs and names the agent, a person's own ask names
// none, and an agent held at viewer asks for nothing, whatever the person's role.
it.effect("a suggestion the Suggestions agent asks for names it beside the person; one asked alone names none", () =>
  story(
    Story.given(life, staged),
    Story.provide(CurrentActor, throughAgent(dana, suggestions)),
    Story.when(RecordSuggestion.Command.make({ importId: id })),
    Story.then(life, suggestionAsked({ agent: O.some("Suggestions"), pass: 1 }), passEnded(1)),
    Story.provide(CurrentActor, dana),
    Story.when(RecordSuggestion.Command.make({ importId: id })),
    Story.then(life, suggestionAsked({ agent: O.none(), pass: 2 }), passEnded(2))
  ).pipe(runWithRetries)
)
// The actor below is built by hand, still an editor, so the refusal is `RecordSuggestion`'s own reading of the cap.
it.effect("an agent held at viewer asks for no suggestion, though the person it acts for is an editor", () =>
  story(
    Story.given(life, staged),
    Story.provide(
      CurrentActor,
      Actor.make(
        Struct.assign(dana, {
          agent: O.some(ActingAgent.make({ agent: "Suggestions", maxRole: "viewer", personRole: "editor" }))
        })
      )
    ),
    Story.when(RecordSuggestion.Command.make({ importId: id })),
    Story.rejected(NotPermitted.make({ required: "editor" }))
  )
)
// The pass acts with the role the event holds, so it is the person's own, not the one their agent is held at.
it.effect("a suggestion an admin's agent asks for, held at editor, is recorded with the admin's own role", () =>
  story(
    Story.given(life, staged),
    Story.provide(CurrentActor, throughAgent(admin, suggestions)),
    Story.when(RecordSuggestion.Command.make({ importId: id })),
    Story.then(
      life,
      SuggestionRecorded.Event.make({
        by: "ada",
        agent: O.some("Suggestions"),
        byName: O.some("Ada"),
        role: O.some("admin"),
        pass: 1,
        opening: 0
      }),
      SuggestionPassEnded.Event.make({ pass: 1, by: "ada", outcome: nothingToAsk })
    )
  ).pipe(runWithRetries)
)
it.effect("an editor's agent held at viewer decides no row and matches no column", () =>
  story(
    Story.given(life, staged),
    Story.provide(CurrentActor, throughAgent(dana, AgentRun.make({ agent: "Suggestions", maxRole: "viewer" }))),
    Story.when(act({ row: "row-3", step: "a1", saw: 0, flags: kept })),
    Story.rejected(NotPermitted.make({ required: "editor" })),
    Story.when(MatchColumn.Command.make({ importId: id, columns: tagsNone, saw: 0, opening: 0 })),
    Story.rejected(NotPermitted.make({ required: "editor" }))
  )
)
it.effect(
  "a removed import takes nothing more: no suggestion, no match, no withdrawal, no take-back, no reopen, no second staging",
  () =>
    story(
      Story.given(life, staged),
      Story.provide(CurrentActor, ana),
      Story.when(RemoveImport.Command.make({ importId: id, seen: 0 })),
      Story.then(life, ImportRemoved.Event.make({ change: 1, by: "ana" })),
      Story.when(RecordSuggestion.Command.make({ importId: id })),
      Story.rejected(NotOpen.make({})),
      Story.when(MatchColumn.Command.make({ importId: id, columns: tagsNone, saw: 0, opening: 0 })),
      Story.rejected(NotOpen.make({})),
      Story.when(withdraw(lost)),
      Story.rejected(NotOpen.make({})),
      Story.when(TakeBackImport.Command.make({ importId: id, seen: 1, kept: 0, keptReplaced: 0 })),
      Story.rejected(NotImported.make({})),
      Story.when(ReopenImport.Command.make({ importId: id, seen: 1 })),
      Story.rejected(NotClosed.make({})),
      Story.when(
        StageImport.Command.make({ importId: id, fileName: "items.csv", rows: 200, columns: columnsByHeading })
      ),
      Story.rejected(AlreadyStaged.make({}))
    )
)

// ---- a choice whose sender withdrew it
it.effect("a choice withdrawn before it arrives is never recorded: the late copy is refused, and the undo stands", () =>
  story(
    Story.given(life, staged),
    Story.provide(CurrentActor, ana),
    Story.when(withdraw(lost)),
    Story.then(life, withdrawn({ step: lost, by: "ana" })),
    Story.when(act({ row: "row-12", step: lost, saw: 0, flags: leftOut })),
    Story.rejected(WithdrawnSince.make({})),
    // Sent again and again, it is refused each time.
    Story.when(act({ row: "row-12", step: lost, saw: 0, flags: leftOut })),
    Story.rejected(WithdrawnSince.make({})),
    // What Ana decides next is a choice of its own, and takes change 1: the withdrawal took no number.
    Story.when(act({ row: "row-12", step: other, saw: 0, flags: kept })),
    ...recorded({ change: 1, by: "ana", step: other, flags: kept }, row12, "row-12")
  )
)
it.effect(
  "a choice withdrawn after it was recorded stays until its undo, and its copy is refused, not 'no change'",
  () =>
    story(
      Story.given(life, staged),
      Story.provide(CurrentActor, ana),
      Story.when(act({ row: "row-12", step: lost, saw: 0, flags: leftOut })),
      ...recorded({ change: 1, by: "ana", step: lost, flags: leftOut }, row12, "row-12"),
      Story.when(withdraw(lost)),
      Story.then(life, withdrawn({ step: lost, by: "ana" })),
      Story.when(act({ row: "row-12", step: lost, saw: 0, flags: leftOut })),
      Story.rejected(WithdrawnSince.make({})),
      // The undo is a command of its own, and the copy that comes after it is refused too.
      Story.when(undo({ row: "row-12", undo: 1, step: other })),
      Story.then(row12, StepUndone.Event.make({ undo: 1, by: "ana", step: other, next: noLevel, below: "" })),
      Story.then(life, undone({ change: 2, row: "row-12", step: other, holds: 0, by: "", flags: "", madeOn: -1 })),
      Story.when(act({ row: "row-12", step: lost, saw: 0, flags: leftOut })),
      Story.rejected(WithdrawnSince.make({}))
    )
)
it.effect("a match withdrawn before it arrives is never recorded, and one sent without a step is taken as before", () =>
  story(
    Story.given(life, staged),
    Story.provide(CurrentActor, ana),
    Story.when(withdraw(lost)),
    Story.then(life, withdrawn({ step: lost, by: "ana" })),
    Story.when(MatchColumn.Command.make({ importId: id, columns: tagsNone, saw: 0, opening: 0, step: O.some(lost) })),
    Story.rejected(WithdrawnSince.make({})),
    Story.when(MatchColumn.Command.make({ importId: id, columns: tagsNone, saw: 0, opening: 0 })),
    Story.then(
      life,
      ColumnMatched.Event.make({ change: 1, matching: 1, columns: tagsNone, by: "ana", byName: O.some("Ana") })
    ),
    // The columns read so already: the withdrawn copy is still refused, not answered "no change".
    Story.when(MatchColumn.Command.make({ importId: id, columns: tagsNone, saw: 1, opening: 0, step: O.some(lost) })),
    Story.rejected(WithdrawnSince.make({}))
  )
)
it.effect(
  "a withdrawal is of one member's one step: a colleague's same step and the member's other steps are taken",
  () =>
    story(
      Story.given(life, staged),
      Story.provide(CurrentActor, ana),
      Story.when(withdraw(lost)),
      Story.then(life, withdrawn({ step: lost, by: "ana" })),
      Story.when(act({ row: "row-3", step: other, saw: 0, flags: kept })),
      ...recorded({ change: 1, by: "ana", step: other, flags: kept }, row3, "row-3"),
      Story.provide(CurrentActor, dana),
      Story.when(act({ row: "row-12", step: lost, saw: 0, flags: kept })),
      ...recorded({ change: 2, by: "dana", step: lost, flags: kept }, row12, "row-12"),
      // Dana's withdrawal is her own: it adds to Ana's, and both hold.
      Story.when(withdraw(other)),
      Story.then(life, withdrawn({ step: other, by: "dana" })),
      Story.when(act({ row: "row-7", step: other, saw: 0, flags: kept })),
      Story.rejected(WithdrawnSince.make({})),
      Story.provide(CurrentActor, ana),
      Story.when(act({ row: "row-7", step: lost, saw: 0, flags: kept })),
      Story.rejected(WithdrawnSince.make({}))
    )
)
it.effect("a choice withdrawn twice is recorded once, and nobody's open review is stale after it", () =>
  story(
    Story.given(life, staged),
    Story.provide(CurrentActor, ana),
    Story.when(withdraw(lost)),
    Story.then(life, withdrawn({ step: lost, by: "ana" })),
    Story.when(withdraw(lost)),
    Story.then(life),
    // Dana's screen has seen nothing of it, and her confirm at the change she saw is taken.
    Story.provide(CurrentActor, dana),
    Story.when(confirm({ seen: 0, planAt: 0 })),
    Story.then(life, confirmedAs(1, { by: "dana" }))
  )
)
it.effect(
  "after a confirm nothing is withdrawn, and after a reopening the withdrawn choice is of an earlier opening",
  () =>
    story(
      Story.given(life, staged, withdrawn({ step: lost, by: "ana" }), confirmed(1)),
      Story.provide(CurrentActor, ana),
      Story.when(withdraw(other)),
      Story.rejected(NotOpen.make({})),
      Story.given(life, written({ change: 1, created: 155, updated: 0 })),
      Story.when(ReopenImport.Command.make({ importId: id, seen: 1 })),
      Story.then(life, ImportReopened.Event.make({ change: 2, by: "ana" })),
      // The reopened import holds no withdrawal, and needs none: neither copy names the opening it is in.
      Story.when(act({ row: "row-12", step: lost, saw: 0, flags: leftOut, opening: 0 })),
      Story.rejected(ConfirmedSince.make({})),
      Story.when(MatchColumn.Command.make({ importId: id, columns: tagsNone, saw: 0, opening: 0, step: O.some(lost) })),
      Story.rejected(ConfirmedSince.make({}))
    )
)

// ---- who may act
it.effect("an admin of another organization changes nothing in this one's import, its rows or its groups", () =>
  story(
    Story.given(
      life,
      staged,
      counted({ change: 1, step: "a1", row: "row-12", by: "ana", flags: leftOut }),
      groupCounted(2)
    ),
    Story.given(row12, decided({ change: 1, by: "ana", step: "a1", flags: leftOut })),
    Story.given(g1, groupDecided(2)),
    Story.provide(CurrentActor, oli),
    Story.when(MatchColumn.Command.make({ importId: id, columns: tagsNone, saw: 0, opening: 0 })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(withdraw(lost)),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(RecordSuggestion.Command.make({ importId: id })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(confirm({ seen: 2, planAt: 2 })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(RemoveImport.Command.make({ importId: id, seen: 2 })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(act({ row: "row-12", step: "o1", saw: 1, sawGroup: 2, covered: true, flags: kept })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(undo({ row: "row-12", undo: 1, step: "o2", sawGroup: 2 })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(group({ step: "g2", seen: 2 })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(UndoGroup.Command.make({ importId: id, step: "g1", undo: 2, opening: 0, seen: 2 })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere }))
  )
)
it.effect("an admin of another organization neither takes back nor reopens this one's confirmed import", () =>
  story(
    Story.given(life, staged, confirmed(1)),
    Story.provide(CurrentActor, oli),
    Story.when(TakeBackImport.Command.make({ importId: id, seen: 1, kept: 0, keptReplaced: 0 })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(ReopenImport.Command.make({ importId: id, seen: 1 })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere }))
  )
)
// Another organization's import is answered as an id no import has, and before its state is asked, so that whoever
// names an id that is not theirs learns nothing of what is stored: not that it is staged, removed or confirmed.
it.effect("an id no import has, and another organization's import in any state, are answered alike: not found", () =>
  story(
    Story.provide(CurrentActor, ana),
    Story.when(MatchColumn.Command.make({ importId: id, columns: tagsNone, saw: 0, opening: 0 })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(withdraw(lost)),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(TakeBackImport.Command.make({ importId: id, seen: 0, kept: 0, keptReplaced: 0 })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(ReopenImport.Command.make({ importId: id, seen: 0 })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(act({ row: "row-12", step: "a1", saw: 0, flags: leftOut })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(UndoGroup.Command.make({ importId: id, step: "g1", undo: 1, opening: 0, seen: 0 })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.given(life, staged, ImportRemoved.Event.make({ change: 1, by: "ana" })),
    Story.provide(CurrentActor, oli),
    // Not "staged already", and not "not open": the import is Prairie's, and Northline has none with this id.
    Story.when(StageImport.Command.make({ importId: id, fileName: "items.csv", rows: 200, columns: columnsByHeading })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(MatchColumn.Command.make({ importId: id, columns: tagsNone, saw: 1, opening: 0 })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(RemoveImport.Command.make({ importId: id, seen: 1 })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(withdraw(lost)),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(RecordSuggestion.Command.make({ importId: id })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(confirm({ seen: 1, planAt: 1 })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(act({ row: "row-12", step: "o1", saw: 1, flags: kept })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(undo({ row: "row-12", undo: 1, step: "o2" })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(group({ step: "g2", seen: 1 })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(UndoGroup.Command.make({ importId: id, step: "g1", undo: 1, opening: 0, seen: 1 })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere }))
  )
)
it.effect(
  "a viewer changes nothing: no match, withdrawal, suggestion, confirm, remove, row act, undo, group or group undo",
  () =>
    story(
      Story.given(
        life,
        staged,
        counted({ change: 1, step: "a1", row: "row-12", by: "ana", flags: leftOut }),
        groupCounted(2)
      ),
      Story.given(row12, decided({ change: 1, by: "ana", step: "a1", flags: leftOut })),
      Story.given(g1, groupDecided(2)),
      Story.provide(CurrentActor, anaViewer),
      Story.when(MatchColumn.Command.make({ importId: id, columns: tagsNone, saw: 0, opening: 0 })),
      Story.rejected(NotPermitted.make({ required: "editor" })),
      Story.when(withdraw(lost)),
      Story.rejected(NotPermitted.make({ required: "editor" })),
      Story.when(RecordSuggestion.Command.make({ importId: id })),
      Story.rejected(NotPermitted.make({ required: "editor" })),
      Story.when(confirm({ seen: 2, planAt: 2 })),
      Story.rejected(NotPermitted.make({ required: "editor" })),
      Story.when(RemoveImport.Command.make({ importId: id, seen: 2 })),
      Story.rejected(NotPermitted.make({ required: "editor" })),
      Story.when(act({ row: "row-12", step: "v1", saw: 1, sawGroup: 2, covered: true, flags: kept })),
      Story.rejected(NotPermitted.make({ required: "editor" })),
      Story.when(undo({ row: "row-12", undo: 1, step: "v2", sawGroup: 2 })),
      Story.rejected(NotPermitted.make({ required: "editor" })),
      Story.when(group({ step: "g2", seen: 2 })),
      Story.rejected(NotPermitted.make({ required: "editor" })),
      Story.when(UndoGroup.Command.make({ importId: id, step: "g1", undo: 2, opening: 0, seen: 2 })),
      Story.rejected(NotPermitted.make({ required: "editor" }))
    )
)
it.effect("a viewer neither takes back nor reopens a confirmed import", () =>
  story(
    Story.given(life, staged, confirmed(1)),
    Story.provide(CurrentActor, anaViewer),
    Story.when(TakeBackImport.Command.make({ importId: id, seen: 1, kept: 0, keptReplaced: 0 })),
    Story.rejected(NotPermitted.make({ required: "editor" })),
    Story.when(ReopenImport.Command.make({ importId: id, seen: 1 })),
    Story.rejected(NotPermitted.make({ required: "editor" }))
  )
)
it.effect("when a person is made a viewer, their next act on a row is refused, and an admin's confirm is taken", () =>
  story(
    Story.given(life, staged, counted({ change: 1, step: "a1", row: "row-3", by: "ana", flags: leftOut })),
    Story.given(row3, decided({ change: 1, by: "ana", step: "a1", flags: leftOut })),
    Story.provide(CurrentActor, anaViewer),
    Story.when(act({ row: "row-12", step: "a2", saw: 0, flags: leftOut })),
    Story.rejected(NotPermitted.make({ required: "editor" })),
    Story.provide(CurrentActor, admin),
    Story.when(confirm({ seen: 1, planAt: 1 })),
    Story.then(life, confirmedAs(2, { by: "ada" }))
  )
)
it.effect("a row or a group kept under another organization's or import's name is not changed, even by its maker", () =>
  story(
    Story.given(
      life,
      staged,
      counted({ change: 1, step: "a1", row: "row-12", by: "ana", flags: leftOut }),
      groupCounted(2)
    ),
    Story.given(row12, decided({ change: 1, by: "ana", step: "a1", flags: leftOut, organizationId: "org_other" })),
    Story.given(row3, decided({ change: 1, by: "ana", step: "a1", flags: leftOut, importId: otherImport })),
    Story.given(g1, groupDecidedIn(2, { organizationId: "org_other" })),
    Story.given(Group.ref(`${id}/g2`), groupDecidedIn(2, { importId: otherImport, step: "g2" })),
    Story.provide(CurrentActor, ana),
    Story.when(act({ row: "row-12", step: "a2", saw: 1, sawGroup: 2, covered: true, flags: kept })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(undo({ row: "row-12", undo: 1, step: "a3", sawGroup: 2 })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(act({ row: "row-3", step: "a4", saw: 1, sawGroup: 2, covered: true, flags: kept })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(undo({ row: "row-3", undo: 1, step: "a5", sawGroup: 2 })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(UndoGroup.Command.make({ importId: id, step: "g1", undo: 2, opening: 0, seen: 2 })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.when(UndoGroup.Command.make({ importId: id, step: "g2", undo: 2, opening: 0, seen: 2 })),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere }))
  )
)

// ---- an import that is not open
it.effect(
  "on a confirmed import nothing is reviewed, matched, suggested, confirmed again or removed until it is reopened",
  () =>
    story(
      Story.given(
        life,
        staged,
        counted({ change: 1, step: "a1", row: "row-12", by: "ana", flags: leftOut }),
        groupCounted(2),
        confirmed(3),
        written({ change: 3, created: 155, updated: 0 })
      ),
      Story.given(row12, decided({ change: 1, by: "ana", step: "a1", flags: leftOut })),
      Story.given(g1, groupDecided(2)),
      Story.provide(CurrentActor, ana),
      Story.when(MatchColumn.Command.make({ importId: id, columns: tagsNone, saw: 0, opening: 1 })),
      Story.rejected(NotOpen.make({})),
      Story.when(RecordSuggestion.Command.make({ importId: id })),
      Story.rejected(NotOpen.make({})),
      Story.when(confirm({ seen: 3, planAt: 3 })),
      Story.rejected(NotOpen.make({})),
      Story.when(RemoveImport.Command.make({ importId: id, seen: 3 })),
      Story.rejected(NotOpen.make({})),
      Story.when(act({ row: "row-12", step: "a2", saw: 1, sawGroup: 2, covered: true, flags: kept, opening: 1 })),
      Story.rejected(NotOpen.make({})),
      Story.when(undo({ row: "row-12", undo: 1, step: "a3", sawGroup: 2, opening: 1 })),
      Story.rejected(NotOpen.make({})),
      Story.when(group({ step: "g2", seen: 3, opening: 1 })),
      Story.rejected(NotOpen.make({})),
      Story.when(UndoGroup.Command.make({ importId: id, step: "g1", undo: 2, opening: 1, seen: 2 })),
      Story.rejected(NotOpen.make({})),
      Story.when(ReopenImport.Command.make({ importId: id, seen: 3 })),
      Story.then(life, ImportReopened.Event.make({ change: 4, by: "ana" }))
    )
)
it.effect("an import never confirmed is not taken back, and an open one is not opened again", () =>
  story(
    Story.given(life, staged),
    Story.provide(CurrentActor, ana),
    Story.when(TakeBackImport.Command.make({ importId: id, seen: 0, kept: 0, keptReplaced: 0 })),
    Story.rejected(NotImported.make({})),
    Story.when(ReopenImport.Command.make({ importId: id, seen: 0 })),
    Story.rejected(NotClosed.make({}))
  )
)
const wroteNothing = { created: 0, already: 155 }
const removedAt = (change: number) => ImportRemoved.Event.make({ change, by: "ana" })
it.effect("a reopened import whose confirms are all written and wrote nothing is removed", () =>
  story(
    Story.given(
      life,
      staged,
      confirmedAs(1, wroteNothing),
      written({ change: 1, created: 0, updated: 0 }),
      ImportReopened.Event.make({ change: 2, by: "ana" }),
      confirmedAs(3, wroteNothing),
      written({ change: 3, created: 0, updated: 0 }),
      ImportReopened.Event.make({ change: 4, by: "ana" })
    ),
    Story.provide(CurrentActor, ana),
    Story.when(RemoveImport.Command.make({ importId: id, seen: 4 })),
    Story.then(life, removedAt(5))
  )
)
it.effect("an import that planned items and found them all already there is removed once that is recorded", () =>
  story(
    Story.given(life, staged, confirmed(1), ImportReopened.Event.make({ change: 2, by: "ana" })),
    Story.provide(CurrentActor, ana),
    Story.when(RemoveImport.Command.make({ importId: id, seen: 2 })),
    Story.rejected(ItemsStillBeingWritten.make({})),
    Story.when(markWritten({ change: 1, created: 0, updated: 0 })),
    Story.then(life, written({ change: 1, created: 0, updated: 0 })),
    Story.when(RemoveImport.Command.make({ importId: id, seen: 2 })),
    Story.then(life, removedAt(3))
  )
)
it.effect("an import whose confirm wrote nothing stays until that confirm is recorded as written", () =>
  story(
    Story.given(life, staged, confirmedAs(1, wroteNothing), ImportReopened.Event.make({ change: 2, by: "ana" })),
    Story.provide(CurrentActor, ana),
    Story.when(RemoveImport.Command.make({ importId: id, seen: 2 })),
    Story.rejected(ItemsStillBeingWritten.make({}))
  )
)
it.effect("an import whose confirm only updated items is not removed until it is taken back", () =>
  story(
    Story.given(
      life,
      staged,
      confirmedAs(1, { created: 0, updated: 2, already: 153 }),
      written({ change: 1, created: 0, updated: 2 }),
      ImportReopened.Event.make({ change: 2, by: "ana" })
    ),
    Story.provide(CurrentActor, ana),
    Story.when(RemoveImport.Command.make({ importId: id, seen: 2 })),
    Story.rejected(HasItemsInForce.make({})),
    Story.when(TakeBackImport.Command.make({ importId: id, seen: 2, kept: 0, keptReplaced: 0 })),
    Story.then(
      life,
      ImportTakenBack.Event.make({ change: 3, removed: 0, kept: 0, restored: 2, keptReplaced: 0, by: "ana" }),
      walkedNothing(3)
    ),
    Story.when(RemoveImport.Command.make({ importId: id, seen: 3 })),
    Story.then(life, removedAt(4))
  )
)
it.effect.each([
  { first: { created: 0, updated: 1 }, second: { created: 0, updated: 0 } },
  { first: { created: 0, updated: 0 }, second: { created: 0, updated: 1 } },
  { first: { created: 1, updated: 0 }, second: { created: 0, updated: 0 } }
])("one confirm that wrote keeps the import beside one that wrote nothing: $first, then $second", ({ first, second }) =>
  story(
    Story.given(
      life,
      staged,
      confirmedAs(1, { ...first, already: 155 - first.created - first.updated }),
      written({ change: 1, ...first }),
      ImportReopened.Event.make({ change: 2, by: "ana" }),
      confirmedAs(3, { ...second, already: 155 - second.created - second.updated }),
      written({ change: 3, ...second }),
      ImportReopened.Event.make({ change: 4, by: "ana" })
    ),
    Story.provide(CurrentActor, ana),
    Story.when(RemoveImport.Command.make({ importId: id, seen: 4 })),
    Story.rejected(HasItemsInForce.make({}))
  )
)
it.effect("a confirm that wrote nothing after a finished take-back does not keep the import", () =>
  story(
    Story.given(
      life,
      staged,
      confirmed(1),
      written({ change: 1, created: 155, updated: 0 }),
      ImportTakenBack.Event.make({ change: 2, removed: 155, kept: 0, restored: 0, keptReplaced: 0, by: "ana" }),
      walked({ takeBack: 2, removed: 155 }),
      ImportReopened.Event.make({ change: 3, by: "ana" }),
      confirmedAs(4, wroteNothing),
      written({ change: 4, created: 0, updated: 0 }),
      ImportReopened.Event.make({ change: 5, by: "ana" })
    ),
    Story.provide(CurrentActor, ana),
    Story.when(RemoveImport.Command.make({ importId: id, seen: 5 })),
    Story.then(life, removedAt(6))
  )
)
it.effect("removing a reopened import waits for its take-back to be recorded", () =>
  story(
    Story.given(
      life,
      staged,
      confirmed(1),
      written({ change: 1, created: 155, updated: 0 }),
      ImportReopened.Event.make({ change: 2, by: "ana" }),
      ImportTakenBack.Event.make({ change: 3, removed: 155, kept: 0, restored: 0, keptReplaced: 0, by: "ana" })
    ),
    Story.provide(CurrentActor, ana),
    Story.when(RemoveImport.Command.make({ importId: id, seen: 3 })),
    Story.rejected(StillBeingTakenBack.make({})),
    Story.state(life, { status: "Open", changes: 3, standing: 0, inForce: 0, tookBackAt: 3, walkedAt: 0 }),
    Story.when(markWalked({ takeBack: 3, removed: 155 })),
    Story.then(life, walked({ takeBack: 3, removed: 155 })),
    Story.when(RemoveImport.Command.make({ importId: id, seen: 3 })),
    Story.then(life, ImportRemoved.Event.make({ change: 4, by: "ana" }))
  )
)
it.effect("an unfinished take-back takes precedence over the items the press expects to keep", () =>
  story(
    Story.given(
      life,
      staged,
      confirmed(1),
      written({ change: 1, created: 155, updated: 0 }),
      ImportReopened.Event.make({ change: 2, by: "ana" }),
      ImportTakenBack.Event.make({ change: 3, removed: 152, kept: 3, restored: 0, keptReplaced: 0, by: "ana" })
    ),
    Story.provide(CurrentActor, ana),
    Story.when(RemoveImport.Command.make({ importId: id, seen: 3 })),
    Story.rejected(StillBeingTakenBack.make({}))
  )
)
it.effect("an import with items in force is not removed: a take-back that keeps some leaves them in force", () =>
  story(
    Story.given(
      life,
      staged,
      confirmed(1),
      written({ change: 1, created: 155, updated: 0 }),
      ImportReopened.Event.make({ change: 2, by: "ana" })
    ),
    Story.provide(CurrentActor, ana),
    Story.when(RemoveImport.Command.make({ importId: id, seen: 2 })),
    Story.rejected(HasItemsInForce.make({})),
    // The walk keeps three items someone changed since, as history: a story's own walk finds no item.
    Story.given(
      life,
      ImportTakenBack.Event.make({ change: 3, removed: 152, kept: 3, restored: 0, keptReplaced: 0, by: "ana" }),
      ItemsTakenBack.Event.make({
        takeBack: 3,
        removed: 152,
        restored: 0,
        kept: 3,
        keptReplaced: 0,
        keptRows: [],
        by: "ana"
      })
    ),
    Story.when(RemoveImport.Command.make({ importId: id, seen: 3 })),
    Story.rejected(HasItemsInForce.make({}))
  )
)

// Two rounds: the first take-back kept one of its 155 items, and the second confirm created ten more. No later walk
// reaches the kept item, and it is still stored.
const keptOneThenConfirmedAgain = [
  staged,
  confirmed(1),
  written({ change: 1, created: 155, updated: 0 }),
  ImportTakenBack.Event.make({ change: 2, removed: 154, kept: 1, restored: 0, keptReplaced: 0, by: "ana" }),
  ItemsTakenBack.Event.make({ ...walk({ takeBack: 2, removed: 154 }), kept: 1, by: "ana" }),
  ImportReopened.Event.make({ change: 3, by: "ana" }),
  confirmedAs(4, { created: 10, already: 145, notImported: 45 }),
  written({ change: 4, created: 10, updated: 0 })
]

it.effect("an item an earlier take-back kept stays in force after a second one, and the import is not removed", () =>
  story(
    Story.given(life, ...keptOneThenConfirmedAgain),
    Story.provide(CurrentActor, ana),
    Story.when(TakeBackImport.Command.make({ importId: id, seen: 4, kept: 0, keptReplaced: 0 })),
    Story.then(
      life,
      ImportTakenBack.Event.make({
        change: 5,
        removed: 10,
        kept: 0,
        restored: 0,
        keptReplaced: 0,
        by: "ana",
        since: 2
      }),
      walkedNothing(5)
    ),
    Story.state(life, { status: "TakenBack", inForce: 1, kept: 0, walkedAt: 5 }),
    Story.when(ReopenImport.Command.make({ importId: id, seen: 5 })),
    Story.then(life, ImportReopened.Event.make({ change: 6, by: "ana" })),
    Story.when(RemoveImport.Command.make({ importId: id, seen: 6 })),
    Story.rejected(HasItemsInForce.make({}))
  )
)

it.effect("a take-back cannot keep an item that an earlier take-back already kept", () =>
  story(
    Story.given(life, ...keptOneThenConfirmedAgain),
    Story.provide(CurrentActor, ana),
    // Of the eleven in force, only the second round's ten are this take-back's to keep.
    Story.when(TakeBackImport.Command.make({ importId: id, seen: 4, kept: 11, keptReplaced: 0 })),
    Story.rejected(MoreKeptThanInForce.make({}))
  )
)

it.effect("an item an earlier take-back kept stays in force through two more confirms taken back while open", () =>
  story(
    Story.given(
      life,
      ...keptOneThenConfirmedAgain,
      ImportReopened.Event.make({ change: 5, by: "ana" }),
      confirmedAs(6, { created: 5, already: 155, notImported: 40 }),
      written({ change: 6, created: 5, updated: 0 }),
      ImportReopened.Event.make({ change: 7, by: "ana" })
    ),
    Story.provide(CurrentActor, ana),
    Story.when(TakeBackImport.Command.make({ importId: id, seen: 7, kept: 0, keptReplaced: 0 })),
    Story.then(
      life,
      ImportTakenBack.Event.make({
        change: 8,
        removed: 15,
        kept: 0,
        restored: 0,
        keptReplaced: 0,
        by: "ana",
        since: 2
      }),
      walkedNothing(8)
    ),
    Story.state(life, { status: "Open", inForce: 1, walkedAt: 8 }),
    Story.when(RemoveImport.Command.make({ importId: id, seen: 8 })),
    Story.rejected(HasItemsInForce.make({}))
  )
)

// ---- the confirm
/** Ana's confirm press as the import's history keeps it, before its line. */
const anaPressed = ConfirmPressed.make({
  organizationId: "org_prairie",
  by: "ana",
  byName: "Member ana",
  plan: "confirm-3",
  ...counts
})
it.effect("a plan built before the last act may not be confirmed after it", () =>
  story(
    Story.given(
      life,
      staged,
      counted({ change: 1, step: "a1", row: "row-3", by: "ana", flags: leftOut }),
      counted({ change: 2, step: "a2", row: "row-12", by: "ana", flags: leftOut })
    ),
    Story.provide(CurrentActor, ana),
    Story.when(confirm({ seen: 2, planAt: 1 })),
    Story.rejected(PlanBehind.make({ last: 2 })),
    Story.when(confirm({ seen: 2, planAt: 2 })),
    Story.then(life, confirmed(3)),
    // The press is kept on the import's history at once, under the name the member record holds; its line follows the
    // write of its items.
    Story.streamed(ImportHistory, life, anaPressed)
  )
)
// Ana of Example Works, as every line of the import's history she pressed names her.
const anaInPrairie = { organizationId: "org_prairie", by: "ana", byName: "Member ana" }
// What the second round of a reopened import confirms: ten more created over the first round's 155.
const second = { created: 10, updated: 0, already: 155, notImported: 35 }
// Ana confirms that second round, at change 3, and what it records.
const confirmSecond = ConfirmImport.Command.make({
  importId: id,
  seen: 2,
  planAt: 2,
  planId: "confirm-3",
  shown: "10",
  plan: "10",
  ...second
})
const confirmedSecond = ImportConfirmed.Event.make({ change: 3, plan: "confirm-3", ...second, by: "ana" })
// The story's clock starts here and moves only when a story moves it.
const storyStart = DateTime.makeUnsafe("2026-01-01T00:00:00.000Z")
// A minute after the story's start, when the story below has moved its clock once.
const minuteIn = DateTime.makeUnsafe("2026-01-01T00:01:00.000Z")
// A line is dated by its press, not by the write or walk it waits for: the clock moves a minute between the confirm
// and its write, so the confirm's line reads the start and the take-back's, pressed after, the minute.
it.effect("a confirm and its take-back are two lines of the import's history, in order, each with who pressed it", () =>
  story(
    Story.given(life, staged),
    Story.provide(CurrentActor, ana),
    Story.when(confirm({ seen: 0, planAt: 0 })),
    Story.then(life, confirmed(1)),
    Story.streamed(
      ImportHistory,
      life,
      ConfirmPressed.make({
        organizationId: "org_prairie",
        by: "ana",
        byName: "Member ana",
        plan: "confirm-1",
        ...counts
      })
    ),
    // The confirm's line is written once its items are, a minute later, with what the write stored.
    Story.advance("1 minute"),
    Story.when(markWritten({ change: 1, created: 155, updated: 0 })),
    Story.then(life, written({ change: 1, created: 155, updated: 0 })),
    Story.streamed(
      ImportHistory,
      life,
      Confirmed.make({
        organizationId: "org_prairie",
        by: "ana",
        byName: "Member ana",
        plan: "confirm-1",
        at: storyStart,
        created: 155,
        updated: 0,
        already: 0,
        notImported: 45
      })
    ),
    // Dana takes it back: her press, then her line once the walk is done, under her name, not Ana's. The story's walk
    // finds no item to take out, so the line carries what that walk did, as every take-back line does.
    Story.provide(CurrentActor, dana),
    Story.when(TakeBackImport.Command.make({ importId: id, seen: 1, kept: 0, keptReplaced: 0 })),
    Story.then(
      life,
      ImportTakenBack.Event.make({ change: 2, removed: 155, kept: 0, restored: 0, keptReplaced: 0, by: "dana" }),
      ItemsTakenBack.Event.make({ ...walk({ takeBack: 2, removed: 0 }), by: "dana" })
    ),
    Story.streamed(
      ImportHistory,
      life,
      TakeBackPressed.make({ organizationId: "org_prairie", by: "dana", byName: "Member dana", change: 2 }),
      TakenBack.make({
        organizationId: "org_prairie",
        by: "dana",
        byName: "Member dana",
        change: 2,
        at: minuteIn,
        removed: 0,
        restored: 0,
        kept: 0
      })
    ),
    Story.streamed(ImportHistory, life)
  )
)
// A take-back of two confirms in force is one line, after a line for each confirm.
it.effect("a take-back of two confirms is one line of the import's history, after the two confirms' lines", () =>
  story(
    Story.given(life, staged),
    Story.provide(CurrentActor, ana),
    Story.when(confirm({ seen: 0, planAt: 0 })),
    Story.then(life, confirmed(1)),
    Story.when(markWritten({ change: 1, created: 155, updated: 0 })),
    Story.then(life, written({ change: 1, created: 155, updated: 0 })),
    Story.when(ReopenImport.Command.make({ importId: id, seen: 1 })),
    Story.then(life, ImportReopened.Event.make({ change: 2, by: "ana" })),
    Story.when(confirmSecond),
    Story.then(life, confirmedSecond),
    Story.when(markWritten({ change: 3, created: 10, updated: 0 })),
    Story.then(life, written({ change: 3, created: 10, updated: 0 })),
    Story.when(TakeBackImport.Command.make({ importId: id, seen: 3, kept: 0, keptReplaced: 0 })),
    Story.then(
      life,
      ImportTakenBack.Event.make({ change: 4, removed: 165, kept: 0, restored: 0, keptReplaced: 0, by: "ana" }),
      walkedNothing(4)
    ),
    Story.streamed(
      ImportHistory,
      life,
      ConfirmPressed.make({ ...anaInPrairie, plan: "confirm-1", ...counts }),
      Confirmed.make({ ...anaInPrairie, plan: "confirm-1", at: storyStart, ...counts }),
      ConfirmPressed.make({ ...anaInPrairie, plan: "confirm-3", ...second }),
      Confirmed.make({ ...anaInPrairie, plan: "confirm-3", at: storyStart, ...second }),
      TakeBackPressed.make({ ...anaInPrairie, change: 4 }),
      TakenBack.make({ ...anaInPrairie, change: 4, at: storyStart, removed: 0, restored: 0, kept: 0 })
    ),
    Story.streamed(ImportHistory, life)
  )
)
it.effect("a plan that would do something else than the button said is refused: the stored items changed", () =>
  story(
    Story.given(life, staged),
    Story.provide(CurrentActor, ana),
    Story.when(
      ConfirmImport.Command.make({
        importId: id,
        seen: 0,
        planAt: 0,
        planId: "confirm-1",
        shown: "155 new",
        plan: "155 there",
        created: 0,
        updated: 0,
        already: 155,
        notImported: 45
      })
    ),
    Story.rejected(NotWhatWasShown.make({}))
  )
)
it.effect("another person's act lands before the screen's own waiting act: the confirm is refused", () =>
  story(
    Story.given(life, staged),
    Story.provide(CurrentActor, dana),
    Story.when(act({ row: "row-7", step: "d1", saw: 0, flags: kept })),
    ...recorded({ change: 1, by: "dana", step: "d1", flags: kept }, row7, "row-7"),
    // Ana's screen has not received change 1. Her own act is change 2: she has 2 and not 1, so every change up to 0.
    Story.provide(CurrentActor, ana),
    Story.when(act({ row: "row-3", step: "a1", saw: 0, flags: leftOut })),
    ...recorded({ change: 2, by: "ana", step: "a1", flags: leftOut }, row3, "row-3"),
    Story.when(confirm({ seen: 0, planAt: 2 })),
    Story.rejected(ReviewMovedOn.make({ last: 2 })),
    Story.when(confirm({ seen: 2, planAt: 2 })),
    Story.then(life, confirmed(3))
  )
)
it.effect(
  "two presses of Confirm on the same picture, each with its own plan: the first is taken, the second refused",
  () =>
    story(
      Story.given(life, staged),
      Story.provide(CurrentActor, ana),
      Story.when(confirm({ seen: 0, planAt: 0 })),
      Story.then(life, confirmed(1)),
      // Another tab pressed on the same picture and staged its own plan: the import is no longer open to confirm.
      Story.when(ConfirmImport.Command.make({ ...confirm({ seen: 0, planAt: 0 }), planId: "confirm-other-tab" })),
      Story.rejected(NotOpen.make({}))
    )
)
it.effect(
  "counts that do not add up to the file's rows are refused, and so is more in force than the file has rows",
  () =>
    story(
      Story.given(life, staged, confirmed(1), ImportReopened.Event.make({ change: 2, by: "ana" })),
      Story.provide(CurrentActor, ana),
      Story.when(
        ConfirmImport.Command.make({
          importId: id,
          seen: 2,
          planAt: 2,
          planId: "confirm-3",
          shown: "x",
          plan: "x",
          created: 0,
          updated: 0,
          already: 10,
          notImported: 0
        })
      ),
      Story.rejected(CountsDoNotAddUp.make({})),
      // An item of the first confirm was changed: its row is no longer already there.
      Story.when(
        ConfirmImport.Command.make({
          importId: id,
          seen: 2,
          planAt: 2,
          planId: "confirm-3",
          shown: "x",
          plan: "x",
          created: 0,
          updated: 0,
          already: 154,
          notImported: 46
        })
      ),
      Story.then(
        life,
        ImportConfirmed.Event.make({
          change: 3,
          plan: "confirm-3",
          created: 0,
          updated: 0,
          already: 154,
          notImported: 46,
          by: "ana"
        })
      ),
      Story.when(markWritten({ change: 3, created: 0, updated: 0 })),
      Story.then(life, written({ change: 3, created: 0, updated: 0 })),
      Story.when(ReopenImport.Command.make({ importId: id, seen: 3 })),
      Story.then(life, ImportReopened.Event.make({ change: 4, by: "ana" })),
      // More than the file has rows is never in force.
      Story.when(
        ConfirmImport.Command.make({
          importId: id,
          seen: 4,
          planAt: 4,
          planId: "confirm-5",
          shown: "x",
          plan: "x",
          created: 46,
          updated: 0,
          already: 154,
          notImported: 0
        })
      ),
      Story.rejected(CountsDoNotAddUp.make({}))
    )
)

// ---- take-back, reopen, remove
it.effect(
  "a take-back, a reopen and a remove each name the last change, so a press on an old screen is refused",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    Effect.Error<ReturnType<typeof story>>,
    Effect.Services<ReturnType<typeof story>>
  > {
    yield* story(
      Story.given(
        life,
        staged,
        confirmed(1),
        ImportTakenBack.Event.make({ change: 2, removed: 155, kept: 0, restored: 0, keptReplaced: 0, by: "ana" }),
        walked({ takeBack: 2, removed: 155 }),
        ImportReopened.Event.make({ change: 3, by: "ana" }),
        confirmed(4),
        written({ change: 4, created: 155, updated: 0 })
      ),
      Story.provide(CurrentActor, ana),
      Story.when(TakeBackImport.Command.make({ importId: id, seen: 3, kept: 0, keptReplaced: 0 })),
      Story.rejected(ReviewMovedOn.make({ last: 4 })),
      Story.when(ReopenImport.Command.make({ importId: id, seen: 2 })),
      Story.rejected(ReviewMovedOn.make({ last: 4 })),
      Story.when(TakeBackImport.Command.make({ importId: id, seen: 4, kept: 0, keptReplaced: 0 })),
      Story.then(
        life,
        ImportTakenBack.Event.make({
          change: 5,
          removed: 155,
          kept: 0,
          restored: 0,
          keptReplaced: 0,
          by: "ana",
          since: 2
        }),
        // The walk is recorded in the same step, and numbers no change.
        walkedNothing(5)
      ),
      Story.when(ReopenImport.Command.make({ importId: id, seen: 5 })),
      Story.then(life, ImportReopened.Event.make({ change: 6, by: "ana" })),
      Story.when(RemoveImport.Command.make({ importId: id, seen: 5 })),
      Story.rejected(ReviewMovedOn.make({ last: 6 })),
      Story.when(RemoveImport.Command.make({ importId: id, seen: 6 })),
      Story.then(life, ImportRemoved.Event.make({ change: 7, by: "ana" }))
    )
  })
)
it.effect("a take-back takes back everything in force: the second round's items and the first's", () =>
  story(
    Story.given(life, staged, confirmed(1), ImportReopened.Event.make({ change: 2, by: "ana" })),
    Story.provide(CurrentActor, ana),
    Story.when(confirmSecond),
    Story.then(life, confirmedSecond),
    Story.when(TakeBackImport.Command.make({ importId: id, seen: 3, kept: 0, keptReplaced: 0 })),
    Story.rejected(ItemsStillBeingWritten.make({})),
    Story.when(markWritten({ change: 3, created: 10, updated: 0 })),
    Story.then(life, written({ change: 3, created: 10, updated: 0 })),
    Story.when(TakeBackImport.Command.make({ importId: id, seen: 3, kept: 0, keptReplaced: 0 })),
    Story.then(
      life,
      ImportTakenBack.Event.make({ change: 4, removed: 165, kept: 0, restored: 0, keptReplaced: 0, by: "ana" }),
      walkedNothing(4)
    ),
    Story.when(TakeBackImport.Command.make({ importId: id, seen: 4, kept: 0, keptReplaced: 0 })),
    Story.rejected(NotImported.make({})),
    Story.when(ReopenImport.Command.make({ importId: id, seen: 4 })),
    Story.then(life, ImportReopened.Event.make({ change: 5, by: "ana" })),
    Story.when(RemoveImport.Command.make({ importId: id, seen: 5 })),
    Story.then(life, ImportRemoved.Event.make({ change: 6, by: "ana" }))
  )
)
it.effect("an import opened again is taken back without confirming it again", () =>
  story(
    Story.given(life, staged, confirmed(1), ImportReopened.Event.make({ change: 2, by: "ana" })),
    Story.provide(CurrentActor, ana),
    Story.when(markWritten({ change: 1, created: 155, updated: 0 })),
    Story.then(life, written({ change: 1, created: 155, updated: 0 })),
    Story.when(TakeBackImport.Command.make({ importId: id, seen: 2, kept: 5, keptReplaced: 0 })),
    Story.then(
      life,
      ImportTakenBack.Event.make({ change: 3, removed: 150, kept: 5, restored: 0, keptReplaced: 0, by: "ana" }),
      walkedNothing(3)
    )
  )
)
it.effect("an import whose take-back is still putting its items back is neither opened again nor confirmed", () =>
  story(
    Story.given(
      life,
      staged,
      confirmed(1),
      written({ change: 1, created: 155, updated: 0 }),
      ImportTakenBack.Event.make({ change: 2, removed: 155, kept: 0, restored: 0, keptReplaced: 0, by: "ana" }),
      // Recorded before a reopen waited for the walk: the import is open while its items are put back.
      ImportReopened.Event.make({ change: 3, by: "ana" })
    ),
    Story.provide(CurrentActor, ana),
    Story.when(confirm({ seen: 3, planAt: 3 })),
    Story.rejected(StillBeingTakenBack.make({})),
    Story.when(markWalked({ takeBack: 2, removed: 155 })),
    Story.then(life, walked({ takeBack: 2, removed: 155 })),
    Story.when(confirm({ seen: 3, planAt: 3 })),
    Story.then(life, confirmed(4))
  )
)
// The guard `kept > rows` in `MarkItemsTakenBack`, at its edge. No walk reaches it today: `itemsOfRow` reads one item
// per row, the walk keeps only creates the model holds in force, and in force never passes the rows (the import's
// invariant, kept by ConfirmImport's `CountsDoNotAddUp`). A walk that did report more would leave the take-back
// unwalked, and the import refused `StillBeingTakenBack`, until a walk within the rows is recorded.
it.effect(
  "a walk that reports more items kept than the file has rows is not recorded; one that keeps every row is",
  () => {
    const walk = {
      importId: id,
      takeBack: 2,
      removed: 0,
      restored: 0,
      kept: 201,
      keptReplaced: 0,
      keptRows: []
    }
    return story(
      Story.given(
        life,
        staged,
        confirmed(1),
        written({ change: 1, created: 155, updated: 0 }),
        ImportTakenBack.Event.make({ change: 2, removed: 155, kept: 0, restored: 0, keptReplaced: 0, by: "ana" })
      ),
      Story.provide(CurrentActor, ana),
      Story.when(MarkItemsTakenBack.Command.make(walk)),
      Story.then(life),
      Story.when(ReopenImport.Command.make({ importId: id, seen: 2 })),
      Story.rejected(StillBeingTakenBack.make({})),
      Story.when(MarkItemsTakenBack.Command.make({ ...walk, kept: 200 })),
      Story.then(life, ItemsTakenBack.Event.make({ ...walk, kept: 200, by: "ana" }))
    )
  }
)
it.effect(
  "the walk of the last take-back is recorded once with what it did; a repeat and an unknown take-back record nothing",
  () => {
    const walk = {
      importId: id,
      takeBack: 2,
      removed: 154,
      restored: 0,
      kept: 1,
      keptReplaced: 0,
      keptRows: [ItemKept.make({ row: RowId.make("row-12"), why: "CreatedChangedSince" })],
      undoneRows: [RowId.make("row-13")]
    }
    return story(
      Story.given(
        life,
        staged,
        confirmed(1),
        written({ change: 1, created: 155, updated: 0 }),
        ImportTakenBack.Event.make({ change: 2, removed: 155, kept: 0, restored: 0, keptReplaced: 0, by: "ana" })
      ),
      Story.provide(CurrentActor, ana),
      Story.when(MarkItemsTakenBack.Command.make({ ...walk, takeBack: 9 })),
      Story.then(life),
      // The confirm's items were counted once they were written; the press of Take back alone is not counted.
      Story.view(ItemsSettled, "org_prairie", { settled: 1 }),
      Story.when(MarkItemsTakenBack.Command.make(walk)),
      Story.then(life, ItemsTakenBack.Event.make({ ...walk, by: "ana" })),
      Story.view(ItemsSettled, "org_prairie", { settled: 2 }),
      Story.when(MarkItemsTakenBack.Command.make(walk)),
      Story.then(life),
      Story.view(ItemsSettled, "org_prairie", { settled: 2 })
    )
  }
)
it.effect(
  "a take-back counts the items that were replaced too, put back and kept, and never keeps more than there is",
  () =>
    story(
      Story.given(
        life,
        staged,
        confirmedAs(1, { created: 100, updated: 50, notImported: 50 }),
        written({ change: 1, created: 100, updated: 50 }),
        ImportReopened.Event.make({ change: 2, by: "ana" })
      ),
      Story.provide(CurrentActor, ana),
      Story.when(TakeBackImport.Command.make({ importId: id, seen: 2, kept: 101, keptReplaced: 3 })),
      Story.rejected(MoreKeptThanInForce.make({})),
      Story.when(TakeBackImport.Command.make({ importId: id, seen: 2, kept: 2, keptReplaced: 51 })),
      Story.rejected(MoreKeptThanInForce.make({})),
      Story.when(TakeBackImport.Command.make({ importId: id, seen: 2, kept: 2, keptReplaced: 3 })),
      Story.then(
        life,
        ImportTakenBack.Event.make({ change: 3, removed: 98, kept: 2, restored: 47, keptReplaced: 3, by: "ana" }),
        walkedNothing(3)
      )
    )
)

// ---- a match, an opening
it.effect(
  "a match made over one its sender never saw is refused, and the columns as they are, by heading or by hand, are no match",
  () =>
    story(
      Story.given(life, staged),
      Story.provide(CurrentActor, ana),
      // By hand, what the headings gave already: nothing is taken back.
      Story.when(MatchColumn.Command.make({ importId: id, columns: columnsByHand, saw: 0, opening: 0 })),
      Story.then(life),
      // None, on purpose, for a column its heading gave: that is a match.
      Story.when(MatchColumn.Command.make({ importId: id, columns: tagsNone, saw: 0, opening: 0 })),
      Story.then(
        life,
        ColumnMatched.Event.make({ change: 1, matching: 1, columns: tagsNone, by: "ana", byName: O.some("Ana") })
      ),
      Story.provide(CurrentActor, dana),
      Story.when(MatchColumn.Command.make({ importId: id, columns: uomUnit, saw: 0, opening: 0 })),
      Story.rejected(MatchedSince.make({ matching: 1 }))
    )
)
it.effect("an act made on an older matching is refused, whatever it decides", () =>
  story(
    Story.given(
      life,
      staged,
      ColumnMatched.Event.make({ change: 1, matching: 1, columns: skuInB, by: "dana", byName: O.some("Dana") })
    ),
    Story.provide(CurrentActor, ana),
    Story.when(act({ row: "row-12", step: "a1", saw: 0, flags: '{"stored":"Replace"}', madeOn: 0 })),
    Story.rejected(MatchedSince.make({ matching: 1 })),
    Story.when(act({ row: "row-12", step: "a2", saw: 0, flags: '{"stored":"Replace"}', madeOn: 1 })),
    ...recorded({ change: 2, by: "ana", step: "a2", flags: '{"stored":"Replace"}', madeOn: 1 }, row12, "row-12"),
    // Nor is one that decides nothing on a row that holds nothing.
    Story.when(act({ row: "row-3", step: "a3", saw: 0, flags: "{}", madeOn: 0 })),
    Story.rejected(MatchedSince.make({ matching: 1 }))
  )
)
it.effect(
  "a confirm is refused until the screen has the match: Dana matches a column, and Ana's screen confirms without it, then with a plan built before it, then with it",
  () =>
    story(
      Story.given(life, staged),
      Story.provide(CurrentActor, dana),
      Story.when(MatchColumn.Command.make({ importId: id, columns: uomUnit, saw: 0, opening: 0 })),
      Story.then(
        life,
        ColumnMatched.Event.make({ change: 1, matching: 1, columns: uomUnit, by: "dana", byName: O.some("Dana") })
      ),
      // Ana's screen has not received change 1: what she would confirm was read before the match took anything back.
      Story.provide(CurrentActor, ana),
      Story.when(confirm({ seen: 0, planAt: 0 })),
      Story.rejected(ReviewMovedOn.make({ last: 1 })),
      // It has the match, and the plan was staged before it.
      Story.when(confirm({ seen: 1, planAt: 0 })),
      Story.rejected(PlanBehind.make({ last: 1 })),
      Story.when(confirm({ seen: 1, planAt: 1 })),
      Story.then(life, confirmed(2))
    )
)
it.effect(
  "the same decision made again on a newer matching is a change, and made on the older one it is refused: Ana keeps row 12, Dana matches a column, and Ana keeps it again",
  () =>
    story(
      Story.given(life, staged),
      Story.provide(CurrentActor, ana),
      Story.when(act({ row: "row-12", step: "a1", saw: 0, flags: kept, madeOn: 0 })),
      ...recorded({ change: 1, by: "ana", step: "a1", flags: kept }, row12, "row-12"),
      Story.provide(CurrentActor, dana),
      Story.when(MatchColumn.Command.make({ importId: id, columns: tagsNone, saw: 0, opening: 0 })),
      Story.then(
        life,
        ColumnMatched.Event.make({ change: 2, matching: 1, columns: tagsNone, by: "dana", byName: O.some("Dana") })
      ),
      // A screen that has neither the match nor Ana's keep sends the same keep on the matching before: refused with
      // the matching now, not "no change". So is one that has the keep.
      Story.provide(CurrentActor, admin),
      Story.when(act({ row: "row-12", step: "x1", saw: 0, flags: kept, madeOn: 0 })),
      Story.rejected(MatchedSince.make({ matching: 1 })),
      Story.when(act({ row: "row-12", step: "x2", saw: 1, flags: kept, madeOn: 0 })),
      Story.rejected(MatchedSince.make({ matching: 1 })),
      // Dana has the match and not Ana's keep. Her keep on the matching now would replace a decision she has not
      // seen: refused with it.
      Story.provide(CurrentActor, dana),
      Story.when(act({ row: "row-12", step: "d1", saw: 0, flags: kept, madeOn: 1 })),
      Story.rejected(DecidedSince.make({ by: "ana", change: 1 })),
      // Ana has the match. Her keep was made before it, so she keeps the row again: the same text, on the matching
      // now. It is recorded, and the row's decision is on that matching.
      Story.provide(CurrentActor, ana),
      Story.when(act({ row: "row-12", step: "a2", saw: 1, flags: kept, madeOn: 1 })),
      ...recorded({ change: 3, by: "ana", step: "a2", flags: kept, madeOn: 1 }, row12, "row-12"),
      // And once more, on the same matching: no change.
      Story.when(act({ row: "row-12", step: "a3", saw: 3, flags: kept, madeOn: 1 })),
      Story.then(row12),
      Story.then(life)
    )
)
it.effect("an act made before a confirm is not taken after the import is opened again", () =>
  story(
    Story.given(life, staged, confirmed(1), ImportReopened.Event.make({ change: 2, by: "ana" })),
    Story.provide(CurrentActor, ana),
    Story.when(act({ row: "row-3", step: "a1", saw: 0, flags: leftOut, opening: 0 })),
    Story.rejected(ConfirmedSince.make({})),
    Story.when(act({ row: "row-3", step: "a2", saw: 0, flags: leftOut, opening: 1 })),
    ...recorded({ change: 3, by: "ana", step: "a2", flags: leftOut }, row3, "row-3")
  )
)
it.effect(
  "a match, a group and an undo made before a confirm are not taken after the import is opened again either",
  () =>
    story(
      Story.given(
        life,
        staged,
        counted({ change: 1, step: "a1", row: "row-12", by: "ana", flags: leftOut }),
        confirmed(2),
        ImportTakenBack.Event.make({ change: 3, removed: 155, kept: 0, restored: 0, keptReplaced: 0, by: "dana" }),
        ImportReopened.Event.make({ change: 4, by: "dana" })
      ),
      Story.given(row12, decided({ change: 1, by: "ana", step: "a1", flags: leftOut })),
      Story.provide(CurrentActor, ana),
      Story.when(undo({ row: "row-12", undo: 1, step: "u1", opening: 0 })),
      Story.rejected(ConfirmedSince.make({})),
      Story.when(MatchColumn.Command.make({ importId: id, columns: unitCostListPrice, saw: 0, opening: 0 })),
      Story.rejected(ConfirmedSince.make({})),
      Story.when(group({ step: "g1", seen: 4, opening: 0 })),
      Story.rejected(ConfirmedSince.make({})),
      // Made in this opening, the match is taken.
      Story.when(MatchColumn.Command.make({ importId: id, columns: unitCostListPrice, saw: 0, opening: 1 })),
      Story.then(
        life,
        ColumnMatched.Event.make({
          change: 5,
          matching: 1,
          columns: unitCostListPrice,
          by: "ana",
          byName: O.some("Ana")
        })
      )
    )
)
it.effect(
  "an undo sent twice is answered as the first time when the import was confirmed and opened again between: Dana's undo of her keep on row 12, sent again from the first opening",
  () =>
    story(
      Story.given(
        life,
        staged,
        counted({ change: 1, step: "a1", row: "row-12", by: "ana", flags: leftOut }),
        counted({ change: 2, step: "d1", row: "row-12", by: "dana", flags: kept }),
        ActCounted.Event.make({
          change: 3,
          step: "u1",
          row: RowId.make("row-12"),
          label: "undo",
          holds: O.some(1),
          by: "ana",
          actor: "dana",
          actorName: O.some("Dana"),
          flags: leftOut,
          madeOn: 0
        }),
        confirmed(4),
        ImportTakenBack.Event.make({ change: 5, removed: 155, kept: 0, restored: 0, keptReplaced: 0, by: "dana" }),
        ImportReopened.Event.make({ change: 6, by: "dana" })
      ),
      Story.given(
        row12,
        decided({ change: 1, by: "ana", step: "a1", flags: leftOut }),
        decided({ change: 2, by: "dana", step: "d1", flags: kept }),
        StepUndone.Event.make({ next: noLevel, below: "", undo: 2, step: "u1", by: "dana" })
      ),
      // The row took this very undo in the first opening: its copy records nothing, and is not refused.
      Story.provide(CurrentActor, dana),
      Story.when(undo({ row: "row-12", undo: 2, step: "u1", opening: 0 })),
      Story.then(row12),
      Story.then(life),
      // Any other undo made in the first opening is refused.
      Story.provide(CurrentActor, ana),
      Story.when(undo({ row: "row-12", undo: 1, step: "u2", opening: 0 })),
      Story.rejected(ConfirmedSince.make({}))
    )
)
it.effect("an undo does not reach past a confirm that stands", () =>
  story(
    Story.given(
      life,
      staged,
      counted({ change: 1, step: "a1", row: "row-12", by: "ana", flags: typed }),
      confirmed(2),
      ImportReopened.Event.make({ change: 3, by: "ana" })
    ),
    Story.given(row12, decided({ change: 1, by: "ana", step: "a1", flags: typed })),
    Story.provide(CurrentActor, ana),
    Story.when(undo({ row: "row-12", undo: 1, step: "u1", opening: 1 })),
    Story.rejected(DecidedBeforeTheConfirm.make({}))
  )
)

// ---- rows and undo
it.effect("a stale row leaves the next row free, even when both tabs belong to Dana", () =>
  story(
    Story.given(life, staged),
    Story.provide(CurrentActor, dana),
    Story.when(act({ row: "row-12", step: "d1", saw: 0, flags: kept })),
    ...recorded({ change: 1, by: "dana", step: "d1", flags: kept }, row12, "row-12"),
    Story.when(act({ row: "row-12", step: "d2", saw: 0, flags: leftOut })),
    Story.rejected(DecidedSince.make({ by: "dana", change: 1 })),
    Story.then(row12),
    Story.then(life),
    Story.when(act({ row: "row-3", step: "d3", saw: 0, flags: leftOut })),
    ...recorded({ change: 2, by: "dana", step: "d3", flags: leftOut }, row3, "row-3")
  )
)
it.effect("a clear must name the decision it clears", () =>
  story(
    Story.given(life, staged),
    Story.provide(CurrentActor, dana),
    Story.when(act({ row: "row-12", step: "d1", saw: 0, flags: kept })),
    ...recorded({ change: 1, by: "dana", step: "d1", flags: kept }, row12, "row-12"),
    Story.provide(CurrentActor, ana),
    Story.when(act({ row: "row-12", step: "a1", saw: 0, flags: "{}" })),
    Story.rejected(DecidedSince.make({ by: "dana", change: 1 })),
    Story.then(row12),
    Story.then(life),
    Story.when(act({ row: "row-12", step: "a1", saw: 1, flags: "{}" })),
    ...recorded({ change: 2, by: "ana", step: "a1", flags: "{}" }, row12, "row-12")
  )
)
it.effect("when someone else decided the row first, the act is refused with whose decision is there", () =>
  story(
    Story.given(life, staged, counted({ change: 1, step: "d1", row: "row-12", by: "dana", flags: kept })),
    Story.given(row12, decided({ change: 1, by: "dana", step: "d1", flags: kept })),
    Story.provide(CurrentActor, ana),
    Story.when(act({ row: "row-12", step: "a1", saw: 0, flags: leftOut })),
    Story.rejected(DecidedSince.make({ by: "dana", change: 1 }))
  )
)
it.effect(
  "use mine: an act refused for a decision made since is sent again naming that decision as seen, and is taken over it",
  () =>
    story(
      Story.given(life, staged),
      Story.provide(CurrentActor, dana),
      Story.when(act({ row: "row-12", step: "d1", saw: 0, flags: kept })),
      ...recorded({ change: 1, by: "dana", step: "d1", flags: kept }, row12, "row-12"),
      // Ana's screen showed row 12 empty: her act is refused, naming Dana's decision.
      Story.provide(CurrentActor, ana),
      Story.when(act({ row: "row-12", step: "a1", saw: 0, flags: leftOut })),
      Story.rejected(DecidedSince.make({ by: "dana", change: 1 })),
      // She has seen Dana's decision and keeps her own: the same act, now naming Dana's as what she saw, is taken.
      Story.when(act({ row: "row-12", step: "a1", saw: 1, flags: leftOut })),
      ...recorded({ change: 2, by: "ana", step: "a1", flags: leftOut }, row12, "row-12")
    )
)
it.effect(
  "when the decision its sender saw was taken back and an older one is there again, the refusal says so: Ana leaves row 12 out, Dana keeps it and takes that back, and the admin, who has not received the undo, types a name",
  () =>
    story(
      Story.given(life, staged),
      Story.provide(CurrentActor, ana),
      Story.when(act({ row: "row-12", step: "a1", saw: 0, flags: leftOut })),
      ...recorded({ change: 1, by: "ana", step: "a1", flags: leftOut }, row12, "row-12"),
      Story.provide(CurrentActor, dana),
      Story.when(act({ row: "row-12", step: "d1", saw: 1, flags: kept })),
      ...recorded({ change: 2, by: "dana", step: "d1", flags: kept }, row12, "row-12"),
      Story.when(undo({ row: "row-12", undo: 2, step: "u1" })),
      Story.then(row12, StepUndone.Event.make({ next: noLevel, below: "", undo: 2, step: "u1", by: "dana" })),
      Story.then(
        life,
        ActCounted.Event.make({
          change: 3,
          step: "u1",
          row: RowId.make("row-12"),
          label: "undo",
          holds: O.some(1),
          by: "ana",
          actor: "dana",
          actorName: O.some("Dana"),
          flags: leftOut,
          madeOn: 0
        })
      ),
      // The admin's screen has Dana's keep and not its undo. Ana decided nothing since: the refusal does not say she
      // did. It says what the admin saw was taken back, and whose older decision is there again.
      Story.provide(CurrentActor, admin),
      Story.when(act({ row: "row-12", step: "x1", saw: 2, flags: typed })),
      Story.rejected(PutBackSince.make({ by: "ana", change: 1 })),
      Story.then(row12),
      Story.then(life)
    )
)
it.effect("a decision its sender saw that was taken back since is no longer there, and the act is refused", () =>
  story(
    Story.given(life, staged, counted({ change: 1, step: "a1", row: "row-12", by: "ana", flags: leftOut })),
    Story.given(row12, decided({ change: 1, by: "ana", step: "a1", flags: leftOut })),
    Story.provide(CurrentActor, ana),
    Story.when(undo({ row: "row-12", undo: 1, step: "u1" })),
    Story.then(row12, StepUndone.Event.make({ next: noLevel, below: "", undo: 1, step: "u1", by: "ana" })),
    Story.then(life, undone({ change: 2, row: "row-12", step: "u1", holds: 0, by: "", flags: "", madeOn: -1 })),
    // Dana's screen still shows Ana's decision on row 12.
    Story.provide(CurrentActor, dana),
    Story.when(act({ row: "row-12", step: "d1", saw: 1, flags: kept })),
    Story.rejected(NoLongerThere.make({})),
    Story.when(act({ row: "row-12", step: "d2", saw: 0, sawUndone: 1, flags: kept })),
    ...recorded({ change: 3, by: "dana", step: "d2", flags: kept }, row12, "row-12")
  )
)
it.effect("a save that leaves the row as it is records nothing, seen or not: the answer says no change", () =>
  story(
    Story.given(life, staged, counted({ change: 1, step: "a1", row: "row-12", by: "ana", flags: kept })),
    Story.given(row12, decided({ change: 1, by: "ana", step: "a1", flags: kept })),
    Story.provide(CurrentActor, ana),
    Story.when(act({ row: "row-12", step: "a2", saw: 1, flags: kept })),
    Story.then(row12),
    Story.then(life),
    // Nor does an empty decision on a row with none.
    Story.when(act({ row: "row-3", step: "a3", saw: 0, flags: "{}" })),
    Story.then(row3),
    Story.then(life),
    // Nor one from a screen that still shows a decision there that was taken back since.
    Story.when(act({ row: "row-3", step: "a4", saw: 1, flags: "{}" })),
    Story.then(row3),
    Story.then(life),
    // Somebody else had just decided it the same way, and the screen had not received that.
    Story.provide(CurrentActor, dana),
    Story.when(act({ row: "row-12", step: "d1", saw: 0, flags: kept })),
    Story.then(row12),
    Story.then(life)
  )
)
it.effect("an undo may not bring a text of its sender's as another person's decision", () =>
  story(
    Story.given(life, staged),
    Story.given(
      row12,
      decided({ change: 1, by: "dana", step: "d1", flags: kept }),
      decided({ change: 2, by: "ana", step: "a1", flags: leftOut }),
      decided({ change: 3, by: "ana", step: "a2", flags: typed })
    ),
    Story.provide(CurrentActor, ana),
    Story.when(
      undo({ row: "row-12", undo: 3, step: "u1", next: level({ change: 1, by: "dana", step: "d1", flags: "FORGED" }) })
    ),
    Story.rejected(NotWhatWasUnder.make({})),
    // Nor with sizes that let the forged text share the true one's seal.
    Story.when(
      undo({
        row: "row-12",
        undo: 3,
        step: "u2",
        next: Struct.assign(level({ change: 1, by: "dana", step: "d1", flags: kept }), { by: "dan", step: "ad1" })
      })
    ),
    Story.rejected(NotWhatWasUnder.make({}))
  )
)
it.effect("undos go down every level exactly as it was, and end at none", () =>
  story(
    Story.given(
      life,
      staged,
      counted({ change: 4, step: "a4", row: "row-12", by: "ana", flags: '{"edits":{"name":"4"}}' })
    ),
    Story.given(
      row12,
      decided({ change: 1, by: "ana", step: "a1", flags: '{"edits":{"name":"1"}}' }),
      decided({ change: 2, by: "ana", step: "a2", flags: '{"edits":{"name":"2"}}' }),
      decided({ change: 3, by: "ana", step: "a3", flags: '{"edits":{"name":"3"}}' }),
      decided({ change: 4, by: "ana", step: "a4", flags: '{"edits":{"name":"4"}}' })
    ),
    Story.provide(CurrentActor, ana),
    Story.when(
      undo({
        row: "row-12",
        undo: 4,
        step: "u1",
        next: level({ change: 2, by: "ana", step: "a2", flags: '{"edits":{"name":"2"}}' }),
        below: seal({ level: level({ change: 1, by: "ana", step: "a1", flags: '{"edits":{"name":"1"}}' }), below: "" })
      })
    ),
    Story.then(
      row12,
      StepUndone.Event.make({
        next: level({ change: 2, by: "ana", step: "a2", flags: '{"edits":{"name":"2"}}' }),
        below: seal({ level: level({ change: 1, by: "ana", step: "a1", flags: '{"edits":{"name":"1"}}' }), below: "" }),
        undo: 4,
        step: "u1",
        by: "ana"
      })
    ),
    Story.then(
      life,
      undone({ change: 5, row: "row-12", step: "u1", holds: 3, by: "ana", flags: '{"edits":{"name":"3"}}' })
    ),
    Story.when(
      undo({
        row: "row-12",
        undo: 3,
        step: "u2",
        sawUndone: 4,
        next: level({ change: 1, by: "ana", step: "a1", flags: '{"edits":{"name":"1"}}' })
      })
    ),
    Story.then(
      row12,
      StepUndone.Event.make({
        next: level({ change: 1, by: "ana", step: "a1", flags: '{"edits":{"name":"1"}}' }),
        below: "",
        undo: 3,
        step: "u2",
        by: "ana"
      })
    ),
    Story.then(
      life,
      undone({ change: 6, row: "row-12", step: "u2", holds: 2, by: "ana", flags: '{"edits":{"name":"2"}}' })
    ),
    Story.when(undo({ row: "row-12", undo: 2, step: "u3", sawUndone: 3 })),
    Story.then(row12, StepUndone.Event.make({ next: noLevel, below: "", undo: 2, step: "u3", by: "ana" })),
    Story.then(
      life,
      undone({ change: 7, row: "row-12", step: "u3", holds: 1, by: "ana", flags: '{"edits":{"name":"1"}}' })
    ),
    Story.when(undo({ row: "row-12", undo: 1, step: "u4", sawUndone: 2 })),
    Story.then(row12, StepUndone.Event.make({ next: noLevel, below: "", undo: 1, step: "u4", by: "ana" })),
    Story.then(life, undone({ change: 8, row: "row-12", step: "u4", holds: 0, by: "", flags: "", madeOn: -1 })),
    // A row with no decision has no step to undo.
    Story.when(undo({ row: "row-12", undo: 1, step: "u5" })),
    Story.rejected(NotYourStep.make({}))
  )
)
it.effect(
  "an undo sent twice is written once and answered the same, whatever was decided there since: Ana leaves row 12 out, Dana keeps it and takes that back, and her screen sends the undo again",
  () =>
    story(
      Story.given(life, staged),
      Story.provide(CurrentActor, ana),
      Story.when(act({ row: "row-12", step: "a1", saw: 0, flags: leftOut })),
      ...recorded({ change: 1, by: "ana", step: "a1", flags: leftOut }, row12, "row-12"),
      Story.provide(CurrentActor, dana),
      Story.when(act({ row: "row-12", step: "d1", saw: 1, flags: kept })),
      ...recorded({ change: 2, by: "dana", step: "d1", flags: kept }, row12, "row-12"),
      Story.when(undo({ row: "row-12", undo: 2, step: "u1" })),
      Story.then(row12, StepUndone.Event.make({ next: noLevel, below: "", undo: 2, step: "u1", by: "dana" })),
      Story.then(
        life,
        ActCounted.Event.make({
          change: 3,
          step: "u1",
          row: RowId.make("row-12"),
          label: "undo",
          holds: O.some(1),
          by: "ana",
          actor: "dana",
          actorName: O.some("Dana"),
          flags: leftOut,
          madeOn: 0
        })
      ),
      // The answer was lost and her screen sends the very same undo. The row took it already (that change, in that
      // step, from her): nothing more is recorded, and she is not told the step is not hers.
      Story.when(undo({ row: "row-12", undo: 2, step: "u1" })),
      Story.then(row12),
      Story.then(life),
      // The admin types a name there, having received the undo. Dana's same undo, sent once more, is still known.
      Story.provide(CurrentActor, admin),
      Story.when(act({ row: "row-12", step: "x1", saw: 1, sawUndone: 2, flags: typed })),
      ...recorded({ change: 4, by: "ada", step: "x1", flags: typed }, row12, "row-12"),
      Story.provide(CurrentActor, dana),
      Story.when(undo({ row: "row-12", undo: 2, step: "u1" })),
      Story.then(row12),
      Story.then(life),
      // Another undo of hers of that change, pressed anew, is refused: the row does not hold it as her decision.
      Story.when(undo({ row: "row-12", undo: 2, step: "u2" })),
      Story.rejected(NotYourStep.make({})),
      // Nor is the same step naming another change: the admin's decision is not hers to take back.
      Story.when(undo({ row: "row-12", undo: 4, step: "u1" })),
      Story.rejected(NotYourStep.make({ otherAuthor: true })),
      // And nobody else is answered for her undo: the same step and change from Ana is refused.
      Story.provide(CurrentActor, ana),
      Story.when(undo({ row: "row-12", undo: 2, step: "u1" })),
      Story.rejected(NotYourStep.make({})),
      Story.state(row12, { status: "Decided", by: "ada", change: 4 })
    )
)
it.effect(
  "a press drawn before an undo is not written over what the undo put back: Ana leaves row 12 out, Dana keeps it and takes that back, and presses that name Ana's decision from screens without the undo are refused",
  () =>
    story(
      Story.given(life, staged),
      Story.provide(CurrentActor, ana),
      Story.when(act({ row: "row-12", step: "a1", saw: 0, flags: leftOut })),
      ...recorded({ change: 1, by: "ana", step: "a1", flags: leftOut }, row12, "row-12"),
      Story.provide(CurrentActor, dana),
      Story.when(act({ row: "row-12", step: "d1", saw: 1, flags: kept })),
      ...recorded({ change: 2, by: "dana", step: "d1", flags: kept }, row12, "row-12"),
      Story.when(undo({ row: "row-12", undo: 2, step: "u1" })),
      Story.then(row12, StepUndone.Event.make({ next: noLevel, below: "", undo: 2, step: "u1", by: "dana" })),
      Story.then(
        life,
        ActCounted.Event.make({
          change: 3,
          step: "u1",
          row: RowId.make("row-12"),
          label: "undo",
          holds: O.some(1),
          by: "ana",
          actor: "dana",
          actorName: O.some("Dana"),
          flags: leftOut,
          madeOn: 0
        })
      ),
      // The first sending of Dana's keep stalled and arrives now. The row holds Ana's decision again, the very one
      // the copy says it saw, so the number of the row's decision cannot tell it from a new press: the undo it has
      // not received does. It is refused naming the undo, and the keep she took back is not written again.
      Story.when(act({ row: "row-12", step: "d1", saw: 1, flags: kept })),
      Story.rejected(UndoneSince.make({ by: "dana", change: 2 })),
      Story.then(row12),
      Story.then(life),
      // The admin's screen has Ana's decision and neither Dana's keep nor its undo: held the same way.
      Story.provide(CurrentActor, admin),
      Story.when(act({ row: "row-12", step: "x1", saw: 1, flags: typed })),
      Story.rejected(UndoneSince.make({ by: "dana", change: 2 })),
      // With the undo received, the same press is taken.
      Story.when(act({ row: "row-12", step: "x1", saw: 1, sawUndone: 2, flags: typed })),
      ...recorded({ change: 4, by: "ada", step: "x1", flags: typed }, row12, "row-12")
    )
)
it.effect(
  "a press sent twice with a match landing between is answered as the first time: Dana keeps row 12, the admin matches a column, and her screen sends the keep again",
  () =>
    story(
      Story.given(life, staged),
      Story.provide(CurrentActor, dana),
      Story.when(act({ row: "row-12", step: "d1", saw: 0, flags: kept })),
      ...recorded({ change: 1, by: "dana", step: "d1", flags: kept }, row12, "row-12"),
      Story.provide(CurrentActor, admin),
      Story.when(MatchColumn.Command.make({ importId: id, columns: tagsNone, saw: 0, opening: 0 })),
      Story.then(
        life,
        ColumnMatched.Event.make({ change: 2, matching: 1, columns: tagsNone, by: "ada", byName: O.some("Ada") })
      ),
      // The answer to Dana's keep was lost and her screen sends the very same press: the row holds it already, as
      // hers, under that step, with that text on the matching it was made on. Nothing more is recorded, and she is
      // not told it was made on an older matching, which would have her screen hold a press that is on the row.
      Story.provide(CurrentActor, dana),
      Story.when(act({ row: "row-12", step: "d1", saw: 0, flags: kept })),
      Story.then(row12),
      Story.then(life),
      // Any other press made on the older matching is refused with the matching now: her own under a new step, and
      // the same step and text from someone else.
      Story.when(act({ row: "row-12", step: "d2", saw: 0, flags: kept })),
      Story.rejected(MatchedSince.make({ matching: 1 })),
      Story.provide(CurrentActor, ana),
      Story.when(act({ row: "row-12", step: "d1", saw: 0, flags: kept })),
      Story.rejected(MatchedSince.make({ matching: 1 })),
      // And so is her own step with another text: that is not the press the row holds.
      Story.provide(CurrentActor, dana),
      Story.when(act({ row: "row-12", step: "d1", saw: 0, flags: leftOut })),
      Story.rejected(MatchedSince.make({ matching: 1 }))
    )
)
it.effect(
  "a press sent twice is answered as the first time when the import was confirmed and opened again between: Dana's keep on row 12, sent again from the first opening",
  () =>
    story(
      Story.given(
        life,
        staged,
        counted({ change: 1, step: "d1", row: "row-12", by: "dana", flags: kept }),
        confirmed(2),
        ImportTakenBack.Event.make({ change: 3, removed: 155, kept: 0, restored: 0, keptReplaced: 0, by: "dana" }),
        ImportReopened.Event.make({ change: 4, by: "dana" })
      ),
      Story.given(row12, decided({ change: 1, by: "dana", step: "d1", flags: kept })),
      // The row holds this very keep, recorded in the first opening: its copy records nothing, and is not refused.
      Story.provide(CurrentActor, dana),
      Story.when(act({ row: "row-12", step: "d1", saw: 0, flags: kept, opening: 0 })),
      Story.then(row12),
      Story.then(life),
      // Any other press made in the first opening is refused: under a new step, with another text, or from
      // someone else.
      Story.when(act({ row: "row-12", step: "d2", saw: 0, flags: kept, opening: 0 })),
      Story.rejected(ConfirmedSince.make({})),
      Story.when(act({ row: "row-12", step: "d1", saw: 0, flags: leftOut, opening: 0 })),
      Story.rejected(ConfirmedSince.make({})),
      Story.provide(CurrentActor, ana),
      Story.when(act({ row: "row-12", step: "d1", saw: 0, flags: kept, opening: 0 })),
      Story.rejected(ConfirmedSince.make({}))
    )
)
it.effect(
  "a row's undo pressed on a screen that has not received a match is refused and held, and taken once it has: Ana leaves row 12 out, Dana keeps it, the admin matches a column, and Dana presses undo",
  () =>
    story(
      Story.given(life, staged),
      Story.provide(CurrentActor, ana),
      Story.when(act({ row: "row-12", step: "a1", saw: 0, flags: leftOut })),
      ...recorded({ change: 1, by: "ana", step: "a1", flags: leftOut }, row12, "row-12"),
      Story.provide(CurrentActor, dana),
      Story.when(act({ row: "row-12", step: "d1", saw: 1, flags: kept })),
      ...recorded({ change: 2, by: "dana", step: "d1", flags: kept }, row12, "row-12"),
      Story.provide(CurrentActor, admin),
      Story.when(MatchColumn.Command.make({ importId: id, columns: tagsNone, saw: 0, opening: 0 })),
      Story.then(
        life,
        ColumnMatched.Event.make({ change: 3, matching: 1, columns: tagsNone, by: "ada", byName: O.some("Ada") })
      ),
      // Dana's undo would put Ana's decision back on the row, made on the older matching, from a screen that does
      // not show the match. It is refused with the matching now, as her act on the row would be.
      Story.provide(CurrentActor, dana),
      Story.when(undo({ row: "row-12", undo: 2, step: "u1" })),
      Story.rejected(MatchedSince.make({ matching: 1 })),
      Story.then(row12),
      Story.then(life),
      Story.when(undo({ row: "row-12", undo: 2, step: "u1", madeOn: 1 })),
      Story.then(row12, StepUndone.Event.make({ next: noLevel, below: "", undo: 2, step: "u1", by: "dana" })),
      Story.then(
        life,
        ActCounted.Event.make({
          change: 4,
          step: "u1",
          row: RowId.make("row-12"),
          label: "undo",
          holds: O.some(1),
          by: "ana",
          actor: "dana",
          actorName: O.some("Dana"),
          flags: leftOut,
          madeOn: 0
        })
      )
    )
)
it.effect("an undo that puts back another person's decision stops there", () =>
  story(
    Story.given(life, staged, counted({ change: 2, step: "a1", row: "row-12", by: "ana", flags: leftOut })),
    Story.given(
      row12,
      decided({ change: 1, by: "dana", step: "d1", flags: kept }),
      decided({ change: 2, by: "ana", step: "a1", flags: leftOut })
    ),
    Story.provide(CurrentActor, ana),
    Story.when(undo({ row: "row-12", undo: 2, step: "u1" })),
    Story.then(row12, StepUndone.Event.make({ next: noLevel, below: "", undo: 2, step: "u1", by: "ana" })),
    Story.then(life, undone({ change: 3, row: "row-12", step: "u1", holds: 1, by: "dana", flags: kept })),
    Story.when(undo({ row: "row-12", undo: 1, step: "u2" })),
    Story.rejected(NotYourStep.make({ otherAuthor: true }))
  )
)
it.effect(
  "a row's undo from a screen that has neither another person's decision over its sender's nor that person's undo is held, not applied: Dana keeps row 12, Ana leaves it out and takes that back, and Dana, whose screen has neither, takes her keep back",
  () =>
    story(
      Story.given(life, staged),
      Story.provide(CurrentActor, dana),
      Story.when(act({ row: "row-12", step: "d1", saw: 0, flags: kept })),
      ...recorded({ change: 1, by: "dana", step: "d1", flags: kept }, row12, "row-12"),
      Story.provide(CurrentActor, ana),
      Story.when(act({ row: "row-12", step: "a1", saw: 1, flags: leftOut })),
      ...recorded({ change: 2, by: "ana", step: "a1", flags: leftOut }, row12, "row-12"),
      Story.when(undo({ row: "row-12", undo: 2, step: "u1" })),
      Story.then(row12, StepUndone.Event.make({ next: noLevel, below: "", undo: 2, step: "u1", by: "ana" })),
      Story.then(life, undone({ change: 3, row: "row-12", step: "u1", holds: 1, by: "dana", flags: kept })),
      // The row holds Dana's keep again, as her screen shows it, and her undo names it. It is refused with who took
      // the undo her screen has not received and of which change, and nothing is recorded.
      Story.provide(CurrentActor, dana),
      Story.when(undo({ row: "row-12", undo: 1, step: "u2" })),
      Story.rejected(UndoneSince.make({ by: "ana", change: 2 })),
      // Once her screen has Ana's undo, the same press is taken.
      Story.when(undo({ row: "row-12", undo: 1, step: "u2", sawUndone: 2 })),
      Story.then(row12, StepUndone.Event.make({ next: noLevel, below: "", undo: 1, step: "u2", by: "dana" })),
      Story.then(
        life,
        undone({ change: 4, row: "row-12", step: "u2", holds: 0, by: "", flags: "", madeOn: -1, actor: "dana" })
      )
    )
)
it.effect(
  "a full history never refuses a decision: the oldest levels are let go, and an undo stops there and says so",
  () =>
    story(
      Story.given(
        life,
        staged,
        counted({ change: 5, step: "a5", row: "row-12", by: "ana", flags: '{"edits":{"name":"5"}}' })
      ),
      Story.given(
        row12,
        ...A.map([1, 2, 3, 4], (n) =>
          decided({ change: n, by: "ana", step: `a${n}`, flags: Str.repeat(400_000 + n)("x") })
        ),
        decided({ change: 5, by: "ana", step: "a5", flags: '{"edits":{"name":"5"}}' })
      ),
      Story.provide(CurrentActor, ana),
      // What is kept below is past the most a row keeps: the act is taken all the same, and the rest is let go.
      Story.when(act({ row: "row-12", step: "a6", saw: 5, flags: '{"edits":{"name":"6"}}' })),
      ...recorded({ change: 6, by: "ana", step: "a6", flags: '{"edits":{"name":"6"}}' }, row12, "row-12"),
      Story.when(undo({ row: "row-12", undo: 6, step: "u1" })),
      Story.then(row12, StepUndone.Event.make({ next: letGo, below: "", undo: 6, step: "u1", by: "ana" })),
      Story.then(
        life,
        undone({ change: 7, row: "row-12", step: "u1", holds: 5, by: "ana", flags: '{"edits":{"name":"5"}}' })
      ),
      Story.when(undo({ row: "row-12", undo: 5, step: "u2", sawUndone: 6 })),
      Story.rejected(HistoryEnds.make({}))
    )
)
it.effect("a row whose older decisions were let go still takes a decision", () =>
  story(
    Story.given(
      life,
      staged,
      counted({ change: 6, step: "a6", row: "row-12", by: "ana", flags: '{"edits":{"name":"6"}}' })
    ),
    Story.given(
      row12,
      ...A.map([1, 2, 3, 4], (n) =>
        decided({ change: n, by: "ana", step: `a${n}`, flags: Str.repeat(400_000 + n)("x") })
      ),
      decided({ change: 5, by: "ana", step: "a5", flags: '{"edits":{"name":"5"}}' }),
      decided({ change: 6, by: "ana", step: "a6", flags: '{"edits":{"name":"6"}}' })
    ),
    Story.provide(CurrentActor, ana),
    Story.when(act({ row: "row-12", step: "a7", saw: 6, flags: '{"edits":{"name":"7"}}' })),
    ...recorded({ change: 7, by: "ana", step: "a7", flags: '{"edits":{"name":"7"}}' }, row12, "row-12")
  )
)
// The Result step's two reads after a confirm: who and when, no count and no row while the confirm's items are being
// written. A story's plan ids were never staged, so here its items are never counted; `ImportResultCounts.test.ts` and
// the D1 slow tests hold the counts once they are.
it.effect("a confirm reads as being written, with no count and no row; another organization reads no such import", () =>
  story(
    Story.given(life, staged),
    Story.provide(CurrentActor, ana),
    Story.when(confirm({ seen: 0, planAt: 0 })),
    Story.then(life, confirmed(1)),
    // Who is the name the member record holds when the confirm is stored (`EveryoneStillIn`'s), not the press's.
    Story.query(ImportResultCounts, { importId: id }, (read) => {
      expect(ResultCounts.guards.Writing(read) ? read.importedBy : read.kind).toBe("Member ana")
    }),
    Story.query(ImportOutcomes, { importId: id }, (page) => {
      expect(page.entries).toEqual([])
    }),
    Story.provide(CurrentActor, oli),
    Story.query(ImportResultCounts, { importId: id }),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere })),
    Story.query(ImportOutcomes, { importId: id }),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere }))
  )
)
// What a take-back would do now, asked of the model after a confirm. A story's store of it reads a state
// that nothing here writes, so every number is 0; `TakeBackPreview.test.ts` and the D1 slow test hold the
// numbers once the confirm's items are stored. What a story holds is who may ask.
it.effect("a member reads what a take-back would do now; another organization reads no such import", () =>
  story(
    Story.given(life, staged),
    Story.provide(CurrentActor, ana),
    Story.when(confirm({ seen: 0, planAt: 0 })),
    Story.then(life, confirmed(1)),
    Story.query(TakeBackPreview, { importId: id }, (read) => {
      expect([read.removable, read.restorable, read.changedCount, read.keptCount]).toEqual([0, 0, 0, 0])
    }),
    Story.provide(CurrentActor, oli),
    Story.query(TakeBackPreview, { importId: id }),
    Story.rejected(ImportNotFound.make({ reason: NoImportThere }))
  )
)
// The confirmed imports and the values imports wrote, asked of the model after a confirm. A story's store of them reads
// a state that nothing here writes, so both lists are empty; `ImportLists.api.test.ts` and the D1
// slow test hold the lines once a confirm is stored. What a story holds is that a member is answered.
it.effect("a member reads the organization's confirmed imports and the values its imports wrote", () =>
  story(
    Story.given(life, staged),
    Story.provide(CurrentActor, ana),
    Story.when(confirm({ seen: 0, planAt: 0 })),
    Story.then(life, confirmed(1)),
    Story.query(PastImports, {}, (read) => {
      expect([read.imports, read.older]).toEqual([[], 0])
    }),
    Story.query(ImportChanges, {}, (read) => {
      expect(read).toEqual([])
    })
  )
)
