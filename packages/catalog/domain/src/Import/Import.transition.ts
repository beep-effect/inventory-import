/**
 * The rules of every step of an import: what a command may make of the state before it. Each is written as it was
 * in the aggregate's file, with its type on its name: the lock keeps a rule's text, and this is that text. A family of
 * rules that ask one thing of the same steps (a confirm that closes, a match) shares its guard, written once.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { CurrentActor } from "../Actor/Actor.context.ts"
import * as ImportState from "./Import.state.ts"
import type * as ConfirmImport from "./commands/ConfirmImport.command.ts"
import { ImportCommand } from "./commands/ImportCommand.union.ts"
import type * as MatchColumn from "./commands/MatchColumn.command.ts"
import { ImportEvent } from "./events/ImportEvent.union.ts"
import { actToken, isWithdrawn } from "./values/WithdrawnActs.value.ts"

/** One step of an import: the states around a command, and the events it recorded. */
type Transition = {
  readonly before: ImportState.State
  readonly after: ImportState.State
  readonly command: ImportCommand
  readonly events: ReadonlyArray<ImportEvent>
}
/** A rule of every step, answered from the step alone. */
type Rule = (transition: Transition) => boolean
/** A rule of every step that asks who is acting. */
type Asked = (transition: Transition) => Effect.Effect<boolean, never, CurrentActor>

/**
 * A rule of a confirm that closes an open import: `holds` reads the import before it and the confirm. Any other step
 * keeps it.
 */
const ofAConfirmThatCloses =
  (holds: (step: { readonly before: ImportState.Open; readonly command: ConfirmImport.Command }) => boolean): Rule =>
  ({ before, after, command }) =>
    !ImportCommand.guards.ConfirmImport(command)
    || !ImportState.guards.Open(before)
    || !ImportState.guards.Imported(after)
    || holds({ before, command })

/**
 * A rule of a match on an open import that stays open: `holds` reads the import before it, the import after it, and
 * the match. Any other step keeps it.
 */
const ofAMatch =
  (
    holds: (step: {
      readonly before: ImportState.Open
      readonly after: ImportState.Open
      readonly command: MatchColumn.Command
    }) => boolean
  ): Rule =>
  ({ before, after, command }) =>
    !ImportCommand.guards.MatchColumn(command)
    || !ImportState.guards.Open(before)
    || !ImportState.guards.Open(after)
    || holds({ before, after, command })

/**
 * The status becomes Imported only by a confirm.
 *
 * @category properties
 */
export const NothingIsWrittenBeforeConfirm: Rule = ({ before, after, command }) =>
  !ImportState.guards.Imported(after)
  || ImportState.guards.Imported(before)
  || ImportCommand.guards.ConfirmImport(command)

/**
 * A confirm leaves the status of an import that is not open as it was. It says no more: what stops a second
 * confirm from writing is that one on a closed import is refused, and "every change has its own number".
 *
 * @category properties
 */
export const AConfirmLeavesAClosedImportsStatusAsItWas: Rule = ({ before, after, command }) =>
  !ImportCommand.guards.ConfirmImport(command) || ImportState.guards.Open(before) || after.status === before.status

/**
 * Nothing is confirmed that was not on screen: a confirm that closes an open import names its last change, as the
 * last of every one its screen received.
 *
 * @category properties
 */
export const AConfirmNamesEveryChange: Rule = ofAConfirmThatCloses(
  ({ before, command }) => command.seen === before.changes
)

/**
 * A confirm's plan is of the import's last change: the handler built it from rows written up to that number.
 *
 * @category properties
 */
export const APlanIsOfEveryChange: Rule = ofAConfirmThatCloses(
  ({ before, command }) => command.planAt === before.changes
)

/**
 * A confirm's plan does what the screen said it would: its digest is the one the screen showed.
 *
 * @category properties
 */
export const APlanDoesWhatWasShown: Rule = ofAConfirmThatCloses(({ command }) => command.plan === command.shown)

/**
 * Nor is an import taken back, opened again or removed by someone who has not received its last change.
 *
 * @category properties
 */
export const TheRestNameEveryChangeToo: Rule = ({ before, after, command }) =>
  !ImportCommand.isAnyOf(["TakeBackImport", "ReopenImport", "RemoveImport"])(command)
  || ImportState.guards.Unstaged(before)
  || ImportState.guards.Removed(before)
  || ImportState.guards.Unstaged(after)
  || command.seen === before.changes

/**
 * Every change has a number of its own: each raises the import's number by exactly one, and nothing else moves it.
 * A recorded suggestion, the end of its pass, a pass's deadline, a confirm's items marked written, a take-back's
 * walk recorded and a withdrawn step leave the number as it was.
 *
 * @category properties
 */
export const EveryChangeHasItsOwnNumber: Rule = ({ before, after, command }) =>
  ImportState.guards.Unstaged(before)
  || ImportState.guards.Removed(before)
  || ImportState.guards.Unstaged(after)
  || ImportState.guards.Removed(after)
  || after.changes
    === before.changes
      + (ImportCommand.isAnyOf([
        "RecordSuggestion",
        "EndSuggestionPass",
        "ExpireSuggestionPass",
        "MarkItemsWritten",
        "MarkItemsTakenBack",
        "AuthorizeConfirmPlanExpiry",
        "WithdrawAct"
      ])(command)
        ? 0
        : 1)

/**
 * Only an import with at least one confirm standing is taken back.
 *
 * @category properties
 */
export const OnlyAnImportWithAConfirmStandingIsTakenBack: Rule = ({ before, after, command }) =>
  !ImportCommand.guards.TakeBackImport(command)
  || ImportState.guards.Unstaged(before)
  || ImportState.guards.Removed(before)
  || ImportState.guards.Unstaged(after)
  || before.standing >= 1

/**
 * A take-back records only after the last standing confirm wrote its items.
 *
 * @category properties
 */
export const OnlyAConfirmWithItemsWrittenIsTakenBack: Rule = ({ before, command }) =>
  !ImportCommand.guards.TakeBackImport(command)
  || ImportState.guards.Unstaged(before)
  || ImportState.guards.Removed(before)
  || before.writtenAt === before.confirmedAt

/**
 * A confirmed import can only reopen after the standing confirm has written its items.
 *
 * @category properties
 */
export const OnlyAConfirmWithItemsWrittenIsReopened: Rule = ({ before, command }) =>
  !ImportCommand.guards.ReopenImport(command)
  || !ImportState.guards.Imported(before)
  || before.writtenAt === before.confirmedAt

/**
 * No reopen and no confirm records while the items of the import's last take-back are not all back: the take-back's
 * walk is recorded first.
 *
 * @category properties
 */
export const NothingReopensOrConfirmsWhileItemsAreTakenBack: Rule = ({ before, command }) =>
  !ImportCommand.isAnyOf(["ReopenImport", "ConfirmImport"])(command)
  || ImportState.guards.Unstaged(before)
  || ImportState.guards.Removed(before)
  || before.tookBackAt === before.walkedAt

/**
 * A take-back is of everything in force that no earlier take-back kept: what was removed and what was kept add up to
 * it, what stays in force is what was kept, now and earlier, and nothing stands or stays replaced after.
 *
 * @category properties
 */
export const ATakeBackIsOfEverythingInForce: Rule = ({ before, after, command, events }) =>
  !ImportCommand.guards.TakeBackImport(command)
  || ImportState.guards.Unstaged(before)
  || ImportState.guards.Removed(before)
  || ImportState.guards.Unstaged(after)
  || ImportState.guards.Removed(after)
  || (after.standing === 0
    && after.replaced === 0
    && after.inForce === before.keptEarlier + command.kept
    && A.every(
      events,
      (e) => !ImportEvent.guards.ImportTakenBack(e) || before.keptEarlier + e.removed + e.kept === before.inForce
    ))

/**
 * A take-back is of everything replaced too: what its confirms replaced is put back or kept, and nothing is left
 * out of the two counts.
 *
 * @category properties
 */
export const AndOfEverythingReplaced: Rule = ({ before, command, events }) =>
  !ImportCommand.guards.TakeBackImport(command)
  || ImportState.guards.Unstaged(before)
  || ImportState.guards.Removed(before)
  || A.every(events, (e) => !ImportEvent.guards.ImportTakenBack(e) || e.restored + e.keptReplaced === before.replaced)

/**
 * What a take-back's walk did is recorded once, and only for the import's last take-back: never for one it never had,
 * one a later take-back superseded, or one whose walk is already recorded.
 *
 * @category properties
 */
export const AWalkIsRecordedOnceForTheLastTakeBack: Rule = ({ before, events }) =>
  A.every(
    events,
    (e) =>
      !ImportEvent.guards.ItemsTakenBack(e)
      || (!ImportState.guards.Unstaged(before)
        && !ImportState.guards.Removed(before)
        && before.walkedAt !== before.tookBackAt
        && e.takeBack === before.tookBackAt)
  )

/**
 * A walk's record says what the walk reported it did: the items removed and kept, the replacements put back and kept.
 *
 * @category properties
 */
export const AWalkSaysWhatItDid: Rule = ({ command, events }) =>
  !ImportCommand.guards.MarkItemsTakenBack(command)
  || A.every(
    events,
    (e) =>
      !ImportEvent.guards.ItemsTakenBack(e)
      || (e.removed === command.removed
        && e.kept === command.kept
        && e.restored === command.restored
        && e.keptReplaced === command.keptReplaced)
  )

/**
 * Each event of a person acting names them in `by`, or in `actor` for an
 * `ActCounted`, whose `by` is whose decision the row holds. `ItemsWritten` records the server finishing a plan.
 *
 * @category properties
 */
export const EveryEventSaysWhose: Asked = Effect.fn("Import.EveryEventSaysWhose")(function* ({ events }) {
  const actor = yield* CurrentActor
  return A.every(
    events,
    (e) =>
      ImportEvent.isAnyOf(["ItemsWritten", "ConfirmPlanFenced"])(e)
      || (ImportEvent.guards.ActCounted(e) ? e.actor === actor.memberId : e.by === actor.memberId)
  )
})

/**
 * A match is made in this opening of the import: its `opening` is the import's count of confirms, so a match made
 * before a confirm is not taken after a reopen.
 *
 * @category properties
 */
export const AMatchIsOfThisOpening: Rule = ofAMatch(({ before, command }) => command.opening === before.confirms)

/**
 * A match its sender withdrew is never recorded: nobody records one whose step they withdrew in this opening.
 *
 * @category properties
 */
export const AWithdrawnStepIsNeverMatched: Asked = Effect.fn("Import.AWithdrawnStepIsNeverMatched")(function* ({
  before,
  command
}): Effect.fn.Return<boolean, never, CurrentActor> {
  if (!ImportCommand.guards.MatchColumn(command) || !ImportState.guards.Open(before) || O.isNone(command.step)) {
    return true
  }
  const actor = yield* CurrentActor
  return !isWithdrawn({ withdrawn: before.withdrawn, act: { by: actor.memberId, step: command.step.value } })
})

/**
 * A withdrawn step stays withdrawn while the import is open: a withdrawal adds its sender's step to those before it,
 * and nothing else changes them.
 *
 * @category properties
 */
export const AWithdrawnStepStaysWithdrawn: Asked = Effect.fn("Import.AWithdrawnStepStaysWithdrawn")(function* ({
  before,
  after,
  command
}): Effect.fn.Return<boolean, never, CurrentActor> {
  if (!ImportState.guards.Open(before) || !ImportState.guards.Open(after)) return true
  if (!ImportCommand.guards.WithdrawAct(command)) return after.withdrawn === before.withdrawn
  const actor = yield* CurrentActor
  return after.withdrawn === before.withdrawn + actToken({ by: actor.memberId, step: command.step })
})

/**
 * Every confirm ends an opening for good: it raises the import's count of confirms by one, and nothing else moves it.
 * A step withdrawn before a confirm is forgotten after it, because the choice names an opening that never comes back.
 *
 * @category properties
 */
export const EveryConfirmEndsItsOpening: Rule = ({ before, after, command }) =>
  !ImportState.isAnyOf(["Open", "Imported", "TakenBack"])(before)
  || !ImportState.isAnyOf(["Open", "Imported", "TakenBack"])(after)
  || after.confirms === before.confirms + (ImportCommand.guards.ConfirmImport(command) ? 1 : 0)

/**
 * A recorded suggestion writes nothing: an open import stays open, with its matching and its change number as
 * they were.
 *
 * @category properties
 */
export const ASuggestionWritesNothing: Rule = ({ before, after, command }) =>
  !ImportCommand.guards.RecordSuggestion(command)
  || !ImportState.guards.Open(before)
  || (ImportState.guards.Open(after) && after.matching === before.matching && after.changes === before.changes)

/**
 * Only one pass works out suggestions for an import at a time: a suggestion is recorded only while none runs, and the
 * one it records runs from then until its end is recorded.
 *
 * @category properties
 */
export const OnlyOnePassRunsAtATime: Rule = ({ before, after, command }) =>
  !ImportCommand.guards.RecordSuggestion(command)
  || !ImportState.guards.Open(before)
  || !ImportState.guards.Open(after)
  || (before.passAt === 0 && after.passAt !== 0)

/**
 * A pass's deadline ends only the pass it was set for, and only for a member of the import's organization who is
 * not a viewer: for any other pass, anyone else, or a pass that already ended, the import waits as it did.
 *
 * @category properties
 */
export const ADeadlineEndsOnlyThePassItWasSetFor: Asked = Effect.fn("Import.ADeadlineEndsOnlyThePassItWasSetFor")(
  function* ({ before, after, command }): Effect.fn.Return<boolean, never, CurrentActor> {
    const actor = yield* CurrentActor
    return (
      !ImportCommand.guards.ExpireSuggestionPass(command)
      || !ImportState.guards.Open(before)
      || !ImportState.guards.Open(after)
      || after.passAt === before.passAt
      || (before.passAt === command.pass && actor.organizationId === before.organizationId && actor.role !== "viewer")
    )
  }
)

/**
 * A match is made by someone who saw the last one, whatever field it moved: its `saw` is the import's matching.
 *
 * @category properties
 */
export const AMatchIsMadeOnTheLastOne: Rule = ofAMatch(({ before, command }) => command.saw === before.matching)

/**
 * A match leaves the import holding the columns it says.
 *
 * @category properties
 */
export const AMatchHoldsTheColumnsItSays: Rule = ofAMatch(({ after, command }) => after.columns === command.columns)

/**
 * A match raises the import's matching by exactly one.
 *
 * @category properties
 */
export const AMatchIsTheNextOne: Rule = ofAMatch(({ before, after }) => after.matching === before.matching + 1)

/**
 * The matching moves only on an open import. It reads the matching alone: that no row or group act lands on a
 * closed import is each decision's own rule ("a row is decided only on an open import" and its like).
 *
 * @category properties
 */
export const TheMatchingMovesOnlyOnAnOpenImport: Rule = ({ before, after }) =>
  ImportState.guards.Open(before)
  || ImportState.guards.Unstaged(before)
  || ImportState.guards.Removed(before)
  || ImportState.guards.Removed(after)
  || ImportState.guards.Unstaged(after)
  || after.matching === before.matching

/**
 * An import that is not open becomes open again only by a reopen, and only from confirmed or taken back.
 *
 * @category properties
 */
export const AnImportIsOpenedAgainOnlyByReopen: Rule = ({ before, after, command }) =>
  !ImportState.guards.Open(after)
  || ImportState.guards.Open(before)
  || ImportState.guards.Unstaged(before)
  || (ImportCommand.guards.ReopenImport(command)
    && (ImportState.guards.Imported(before) || ImportState.guards.TakenBack(before)))

/**
 * A removed import stays removed.
 *
 * @category properties
 */
export const ARemovedImportStaysRemoved: Rule = ({ before, after }) =>
  !ImportState.guards.Removed(before) || ImportState.guards.Removed(after)

/**
 * An import is removed only while open, with no item in force, no replacement in force, its last confirm recorded as
 * written and no unfinished take-back.
 *
 * @category properties
 */
export const OnlyAnImportWithNothingInForceIsRemoved: Rule = ({ before, after }) =>
  !ImportState.guards.Removed(after)
  || ImportState.guards.Removed(before)
  || (ImportState.guards.Open(before)
    && before.inForce === 0
    && before.replaced === 0
    && before.writtenAt === before.confirmedAt
    && before.tookBackAt === before.walkedAt)

/**
 * A staged import keeps the organization it was staged in.
 *
 * @category properties
 */
export const AnImportNeverChangesOrganization: Rule = ({ before, after }) =>
  ImportState.guards.Unstaged(before)
  || ImportState.guards.Unstaged(after)
  || before.organizationId === after.organizationId

/**
 * A staged import is changed only by someone acting in its organization. Staging, which gives it its organization,
 * is not held to it. Nor is a pass's deadline, which refuses nobody: `ADeadlineEndsOnlyThePassItWasSetFor` says what
 * it may change, and for whom.
 *
 * @category properties
 */
export const OnlyItsOwnOrganizationChangesAnImport: Asked = Effect.fn("Import.OnlyItsOwnOrganizationChangesAnImport")(
  function* ({ before, command }) {
    if (ImportState.guards.Unstaged(before) || ImportCommand.guards.ExpireSuggestionPass(command)) return true
    const actor = yield* CurrentActor
    return actor.organizationId === before.organizationId
  }
)

/**
 * A viewer takes no step of an import. A pass's deadline refuses nobody, so it is not held to this one:
 * `ADeadlineEndsOnlyThePassItWasSetFor` says it changes nothing for a viewer.
 *
 * @category properties
 */
export const AViewerChangesNothing: Asked = Effect.fn("Import.AViewerChangesNothing")(function* ({ command }) {
  const actor = yield* CurrentActor
  return ImportCommand.guards.ExpireSuggestionPass(command) || actor.role !== "viewer"
})

/**
 * An agent asks for a suggestion only as far as its own cap allows: an agent held at viewer records none, whatever
 * the role of the person it acts for. Every other command is held to the cap by its own check of the role, which
 * `throughAgent` has already lowered in the actor it reads.
 *
 * @category properties
 */
export const AnAgentAsksNoHigherThanItsRole: Asked = Effect.fn("Import.AnAgentAsksNoHigherThanItsRole")(function* ({
  command
}): Effect.fn.Return<boolean, never, CurrentActor> {
  const actor = yield* CurrentActor
  return (
    !ImportCommand.guards.RecordSuggestion(command) || O.isNone(actor.agent) || actor.agent.value.maxRole !== "viewer"
  )
})

/**
 * A recorded suggestion names the agent that asked for the person, and names none when the person asked alone.
 *
 * @category properties
 */
export const ASuggestionNamesItsAgent: Asked = Effect.fn("Import.ASuggestionNamesItsAgent")(function* ({
  events
}): Effect.fn.Return<boolean, never, CurrentActor> {
  const actor = yield* CurrentActor
  return A.every(
    events,
    (e) =>
      !ImportEvent.guards.SuggestionRecorded(e)
      || (O.isSome(actor.agent) ? O.isSome(e.agent) && e.agent.value === actor.agent.value.agent : O.isNone(e.agent))
  )
})
