/**
 * What the offline page says about a shared draft: how the file stands, and how each choice stands with the import.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import type { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowPlace } from "@inventory/catalog-contract/Import/values/RowPlace.value"
import { StoredChoice } from "@inventory/catalog-contract/Import/values/StoredChoice.value"
import { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { Field, fieldLabels } from "@inventory/catalog-contract/values/Field.value"
import { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import type { ChoiceHold } from "@inventory/catalog-domain/Delivery/values/ChoiceHold.value"
import { HoldReason } from "@inventory/catalog-domain/Delivery/values/ChoiceHold.value"
import { ChoiceRefusal } from "@inventory/catalog-domain/Delivery/values/ChoiceRefusal.value"
import { ChoiceCommand } from "@inventory/catalog-domain/Delivery/values/FrozenCommand.value"
import type { SharedChoice, SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import type { SharingRefusal } from "@inventory/catalog-domain/Delivery/values/Sharing.value"
import { SharingState } from "@inventory/catalog-domain/Delivery/values/Sharing.value"
import { plural } from "@inventory/catalog-domain/Words.rules"
import type { Draft, OwnerAccess } from "@inventory/catalog-local/Draft"
import { Change } from "@inventory/catalog-local/Draft"
import type { Tone } from "@inventory/ui/StatusPill.component"

import type { TakesFiles } from "./NextFile.rules.ts"
import { nextStep } from "./NextFile.rules.ts"
import {
  cannotShare,
  changesPaused,
  closedUndoWords,
  closedWords,
  deliveryWords,
  howToReplace,
  howToReplaceOnline,
  howToShare,
  lateWords,
  onlineSays,
  staysHere,
  uploadKeyReused
} from "./SharedWords.data.ts"
import { unsettled } from "./Sharing.rules.ts"

/** The value as the person reads it: an empty cell has words of its own. */
const read = (value: string): string => (Str.isEmpty(value) ? "Not set" : value)

/** What a colleague did, with their name where it is known. */
const done = (did: string) => O.match({ onNone: () => `Someone ${did}`, onSome: (name: string) => `${name} ${did}` })

/**
 * Why the import refused a choice, or refused to take one back.
 *
 * @category formatting
 */
export const refusalSentence = ChoiceRefusal.match({
  ImportNotFound: () => "The import can no longer be found. It may have been discarded.",
  NotOpen: () => "The import no longer takes changes.",
  ConfirmedSince: () => "The import was confirmed before this arrived.",
  MatchedSince: () => "Someone matched a column in the import before this arrived.",
  GroupedSince: () => "Someone decided a group with this row in it before this arrived.",
  DecidedSince: () => "Someone decided this row before this arrived.",
  PutBackSince: () => "Someone put this row back before this arrived.",
  NoLongerThere: () => "What this changes is no longer in the import.",
  WithdrawnSince: () => "This choice was undone before it arrived.",
  UndoneSince: () => "Someone undid a decision on this row before this arrived.",
  NotYourStep: () => "The newest decision on this row is someone else’s.",
  GroupedAfter: () => "A later group decision covers this row.",
  DecidedBeforeTheConfirm: () => "This was decided before the import was confirmed.",
  HistoryEnds: () => "The import has no earlier decision on this row to go back to.",
  NotWhatWasUnder: () => "The import no longer holds what was there before this choice."
})

const columnName = ({ draft, position }: { readonly draft: Draft; readonly position: O.Option<number> }): string =>
  pipe(
    O.flatMap(position, (at) => A.findFirst(draft.source.start.head.columns, ({ index }) => index === at)),
    O.match({ onNone: () => "no column", onSome: ({ label }) => `column ${read(label)}` })
  )

const rowName = (row: string): string => Str.replace(/^row-/, "row ")(row)

/** What the import reads now, or that it no longer lists the row. */
const importReads = O.match({
  onNone: () => "The import no longer lists this row.",
  onSome: (value: string) => `The import reads ${read(value)}.`
})

/**
 * What a colleague's decision does with the whole row. A typed value changes neither, so the person who takes their own
 * value reads that the row is still not imported.
 */
const rowStands = ({ decision, undoing }: { readonly decision: O.Option<RowDecision>; readonly undoing: boolean }) => {
  const unchanged = undoing ? "" : " Your value does not change that."
  return O.match(decision, {
    onNone: () => "",
    onSome: ({ place, stored }) => {
      if (RowPlace.guards.LeftOut(place)) return ` The row is left out of the import.${unchanged}`
      return StoredChoice.guards.Keep(stored) ? ` The import keeps the item as Items has it.${unchanged}` : ""
    }
  })
}

/**
 * Why a choice waits for the person, with the import's value and theirs. For an undo that waits, theirs is what the
 * cell read before the choice was typed.
 *
 * @category formatting
 */
export const holdSentence = (input: {
  readonly draft: Draft
  readonly hold: ChoiceHold
  readonly undoing: boolean
}): string => {
  const { draft, hold, undoing } = input
  const own = (value: string) =>
    undoing ? `Your undo puts back ${read(value)}, as before your choice.` : `Yours reads ${read(value)}.`
  const puts = ({ field, mine }: { readonly field: Field; readonly mine: O.Option<number> }) =>
    `Your undo puts ${fieldLabels[field]} back to ${columnName({ draft, position: mine })}, as before your choice.`
  return HoldReason.match(hold.why, {
    CellChanged: ({ mine, reads, by }) =>
      `${done("changed this cell in the import")(by)}. ${importReads(reads)} ${own(mine)}`,
    RowDecided: ({ mine, reads, by, decision }) =>
      `${done("decided this row in the import")(by)}. ${importReads(reads)} ${own(mine)}${rowStands({ decision, undoing })}`,
    ColumnsChanged: ({ field, mine, fields }) =>
      A.join(
        A.append(
          A.map(
            fields,
            (entry) =>
              `${done(`matched ${fieldLabels[entry.field]} to ${columnName({ draft, position: entry.shared })} in the import`)(entry.by)}.`
          ),
          undoing
            ? puts({ field, mine })
            : `Yours matches ${fieldLabels[field]} to ${columnName({ draft, position: mine })}.`
        ),
        " "
      ),
    DecisionsLost: ({ field, mine, rows }) =>
      `${undoing ? `${puts({ field, mine })} That` : `Matching ${fieldLabels[field]} to ${columnName({ draft, position: mine })}`} would take back ${plural(rows.length, "decision", "decisions")} in the import: ${A.join(
        A.map(rows, (lost) => done(`decided ${fieldLabels[lost.field]} on ${rowName(lost.row)}`)(lost.by)),
        "; "
      )}.`,
    ImportClosed: ({ standing }) => (undoing ? closedUndoWords : closedWords)[standing],
    TakeBackRefused: ({ reason }) => `The import refused your undo. ${refusalSentence(reason)}`,
    ValueNotPutBack: ({ mine, reads }) =>
      `The import cannot tell what this cell read before your choice. ${importReads(reads)} Your undo would make it read ${read(mine)}.`
  })
}

/** The label of the edited field. */
const editedField = (column: string): string =>
  O.match(Field.decodeUnknownOption(column), { onNone: () => "A cell", onSome: (field) => fieldLabels[field] })

/** The person's press, named by its field and place. */
const pressLabel = ({ draft, change }: { readonly draft: Draft; readonly change: Change }): string =>
  Change.match(change, {
    Match: ({ choice }) => `${fieldLabels[choice.field]}: ${columnName({ draft, position: choice.column })}`,
    Edit: ({ row, patch }) => `${editedField(patch.column)}, ${rowName(row)}: ${read(patch.value)}`
  })

/** The command that was sent for a choice, where one is known. */
const sentOf = (delivery: ChoiceDelivery): O.Option<ChoiceCommand> => {
  if ("sent" in delivery) return O.some(delivery.sent.command)
  return ChoiceDelivery.guards.Dropped(delivery) ? O.map(delivery.recorded, ({ sent }) => sent.command) : O.none()
}

const commandLabel = O.match({
  onNone: () => "an earlier choice",
  onSome: (command: ChoiceCommand) =>
    ChoiceCommand.guards.DecideRow(command) ? `a choice on ${rowName(command.row)}` : "a column match"
})

/** The press as it reads inside a sentence. */
const choiceName = ({ draft, choice }: { readonly draft: Draft; readonly choice: SharedChoice }): string =>
  O.match(
    A.findFirst(A.appendAll(draft.pending, draft.redo), ({ id }) => id === choice.id),
    { onNone: () => commandLabel(sentOf(choice.delivery)), onSome: ({ change }) => pressLabel({ draft, change }) }
  )

/**
 * What the person pressed, or what is still known of it once the draft no longer lists the press.
 *
 * @category formatting
 */
export const choiceLabel = (input: { readonly draft: Draft; readonly choice: SharedChoice }): string =>
  Str.capitalize(choiceName(input))

/** What keeps a choice waiting for the person, if anything does. */
const holdOf = (delivery: ChoiceDelivery): O.Option<ChoiceHold> =>
  ChoiceDelivery.guards.Unsent(delivery) || ChoiceDelivery.guards.TakeBackOwed(delivery) ? delivery.held : O.none()

/**
 * One choice as the page lists it.
 *
 * @category models
 */
export interface ChoiceLine {
  readonly id: SharedChoice["id"]
  readonly label: string
  readonly tone: Tone
  readonly word: string
  readonly reason: O.Option<string>
  /** What the person's answer is to, when the choice waits for one. */
  readonly hold: O.Option<ChoiceHold>
  readonly settled: boolean
}

const reasonOf = ({ draft, delivery }: { readonly draft: Draft; readonly delivery: ChoiceDelivery }) => {
  if (ChoiceDelivery.guards.Refused(delivery))
    return O.some(
      `${refusalSentence(delivery.reason)} Undo takes back your newest choice first. Undo until this one is gone, then make the later ones again.`
    )
  if (ChoiceDelivery.guards.Dropped(delivery))
    return O.some(O.isSome(delivery.recorded) ? lateWords.undo : lateWords.choice)
  return ChoiceDelivery.guards.Accepted(delivery) && delivery.change === 0
    ? O.some("The import already read that way.")
    : O.map(holdOf(delivery), (hold) =>
        holdSentence({ draft, hold, undoing: ChoiceDelivery.guards.TakeBackOwed(delivery) })
      )
}

/** The choices that need the person come first, then the unsettled ones, then the rest. */
const byNeed = Order.mapInput(Order.Number, ({ hold, tone, settled }: ChoiceLine) => {
  if (O.isSome(hold) || tone === "Danger") return 0
  return settled ? 2 : 1
})

/**
 * Every choice of the draft with its status, the ones that need the person first.
 *
 * @category converting
 */
export const choiceLines = (input: {
  readonly draft: Draft
  readonly shared: SharedDraft
}): ReadonlyArray<ChoiceLine> =>
  A.sort(
    A.map(input.shared.choices, (choice): ChoiceLine => {
      const hold = holdOf(choice.delivery)
      const named = { draft: input.draft, choice }
      const words = O.isSome(hold)
        ? ({ tone: "Warning", word: "Needs a decision" } as const)
        : deliveryWords[choice.delivery.kind]
      return {
        id: choice.id,
        // What waits is the undo. The press alone would name the value it takes away.
        label: ChoiceDelivery.guards.TakeBackOwed(choice.delivery)
          ? `Undo of ${choiceName(named)}`
          : choiceLabel(named),
        ...words,
        reason: reasonOf({ draft: input.draft, delivery: choice.delivery }),
        hold,
        settled: ChoiceDelivery.isAnyOf(["Accepted", "TakenBack", "Cancelled", "Dropped"])(choice.delivery)
      }
    }),
    byNeed
  )

const fileRefused = ({ noNewFiles, reason }: TakesFiles & { readonly reason: SharingRefusal }): string => {
  if (!FileProblem.is(reason)) return `${uploadKeyReused}${noNewFiles ? howToReplaceOnline : howToReplace}`
  return noNewFiles
    ? `${reason.problem}${howToReplaceOnline}${onlineSays}`
    : `${reason.problem} ${reason.todo}${howToReplace}`
}

interface Sends {
  /** Whether the worker saves edits, or could open only the last save. It sends nothing from a last save. */
  readonly access: OwnerAccess
  /** Whether this page may send now. */
  readonly sending: boolean
}

/** Added to a sentence that promises something, while nothing is being sent. Without a network room alone helps nobody. */
const untilSent = ({ access, sending }: Sends): string => {
  if (!sending) return " Nothing is sent until you are online and your access is confirmed."
  return access === "Reading" ? " Nothing is sent until there is room on this device and you retry." : ""
}

/** The answer to the last piece of a file can be lost, so a paused upload may be an import that colleagues see. */
const pausedSentence = SharingState.match({
  Private: () => "On this device only. Sending is paused because your access changed.",
  Uploading: () => "Sending is paused because your access changed. Colleagues may already see the file.",
  Shared: () => "Shared with colleagues. Sending is paused because your access changed.",
  Refused: () => "On this device only. Sending is paused because your access changed."
})

const leftOnline = SharingState.match({
  Private: () => "",
  Uploading: () => " Colleagues may already see the file. If they do, it stays online.",
  Shared: () => " The shared import stays online.",
  Refused: () => ""
})

/**
 * What the removal of this device's work leaves online, or nothing where no import is there.
 *
 * @category formatting
 */
export const staysOnline = ({ state, removed }: { readonly state: SharingState; readonly removed: boolean }): string =>
  removed ? "" : leftOnline(state)

/**
 * Whether a draft stays on this device: nothing says that the person chose its file under the words that it will be
 * shared.
 *
 * @category predicates
 */
export const staysPrivate = ({ state, told }: { readonly state: SharingState; readonly told: boolean }): boolean =>
  !told && SharingState.guards.Private(state)

/**
 * What the person reads above the file choice once the copy of a shared draft is gone.
 *
 * @category formatting
 */
export const copyGoneSentence = (takes: TakesFiles): string =>
  `The import was confirmed and its Result was read on this device, so the copy here is gone. ${nextStep(takes).another}`

const staysPrivateSentence = ({ noNewFiles, paused }: TakesFiles & { readonly paused: boolean }): string => {
  if (paused) return `${staysHere}${changesPaused}`
  return `${staysHere}${noNewFiles ? cannotShare : howToShare}`
}

/**
 * Where the draft is and who can see it.
 *
 * @category formatting
 */
export const sharingSentence = (
  input: Sends & {
    /** Whether this browser may still be given a file, which the ways on from this one depend on. */
    readonly noNewFiles: boolean
    readonly paused: boolean
    readonly state: SharingState
    /** Whether the file was chosen under the words that it will be shared. */
    readonly told: boolean
  }
): string => {
  const { noNewFiles, paused, state, told } = input
  if (staysPrivate({ state, told })) return staysPrivateSentence({ noNewFiles, paused })
  if (paused) return pausedSentence(state)
  return SharingState.match(state, {
    Private: () => `On this device for now. It will be shared with colleagues who can see imports.${untilSent(input)}`,
    Uploading: () => `Sharing the file. Colleagues can see it once all of it has arrived.${untilSent(input)}`,
    Shared: () => `Shared with colleagues who can see imports.${untilSent(input)}`,
    Refused: ({ reason }) => `Not shared. ${fileRefused({ reason, noNewFiles })}`
  })
}

/** Whether Undo can still do something for the newest press: not once the import has it or was confirmed without it. */
const undoReaches = ({ shared, id }: { readonly shared: SharedDraft; readonly id: string }): boolean =>
  !A.some(
    shared.choices,
    (choice) => choice.id === id && ChoiceDelivery.isAnyOf(["Accepted", "Dropped"])(choice.delivery)
  )

const hasRefused = ({ choices }: SharedDraft): boolean =>
  A.some(choices, ({ delivery }) => ChoiceDelivery.guards.Refused(delivery))

/**
 * Whether Undo is offered: there is a press, the import does not have it yet, and Redo could bring it back from here.
 *
 * **Details**
 *
 * An edit undone while the draft waits on Match could not be redone there, so it keeps its place until Review. While the
 * import refuses any choice, Undo is offered there too: nothing else settles that one, the later choices wait for it, and
 * Undo reaches it only through them.
 *
 * @category predicates
 */
export const mayUndo = ({
  draft,
  shared
}: {
  readonly draft: Draft
  readonly shared: O.Option<SharedDraft>
}): boolean =>
  O.exists(A.last(draft.pending), ({ id, change }) =>
    O.match(shared, {
      onNone: () => true,
      onSome: (record) =>
        (draft.reviewing || Change.guards.Match(change) || hasRefused(record)) && undoReaches({ shared: record, id })
    })
  )

/**
 * What is saved, and how many choices of a shared draft the import may still lack.
 *
 * @category formatting
 */
export const savedSentence = (input: { readonly draft: Draft; readonly shared: O.Option<SharedDraft> }): string => {
  const { draft } = input
  const open = O.filter(input.shared, ({ sharing }) => !SharingState.guards.Private(sharing.state))
  if (O.isNone(open)) return `Saved on this device · Pending actions ${draft.pending.length}`
  const left = unsettled(open.value)
  return left === 0
    ? "Saved on this device · Every choice has its answer"
    : `Saved on this device · ${plural(left, "choice", "choices")} without an answer from the import`
}

/**
 * What the online import says about the choices of this device it does not have.
 *
 * **Details**
 *
 * `left` choices can still get in, so they hold Import back. Once none is left, the rest came too late for a confirm.
 *
 * @category formatting
 */
export const deviceDraftSentence = (input: {
  readonly left: number
  readonly omitted: number
}): { readonly title: string; readonly text: string } => {
  const { left, omitted } = input
  return left > 0
    ? {
        title: `This import may still lack ${plural(left, "choice or undo", "choices or undos")} made on this device`,
        text: "Colleagues may not see your work as you left it. The offline workspace names each one and what it waits for."
      }
    : {
        title: `${plural(omitted, "choice or undo", "choices or undos")} made on this device came too late for this import's confirm`,
        text: "The offline workspace names each one."
      }
}
