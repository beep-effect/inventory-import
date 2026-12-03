/**
 * The words Review shows when a queued command was refused.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"

import { englishFailure } from "@inventory/catalog-contract/Import/ReviewFailure.catalog"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import type { Said } from "@inventory/client/SayError.rules"
import { sayError } from "@inventory/client/SayError.rules"
import { installRejectionSentences } from "@inventory/client/SayError.runtime"
import { Role } from "@inventory/kernel/Role"

import { QueuedCommand } from "./values/QueuedCommand.value.ts"

const Sentence = S.String.annotateKey({ description: "The refusal's explanation" })
const Row = RowId.annotateKey({ description: "The file row affected by the command" })
const ActFailureText = S.TaggedUnion({
  Title: {},
  NotPermitted: { role: Role.annotateKey({ description: "The role required for this decision" }) },
  NotOpen: {},
  ConfirmedSince: {},
  GroupedSince: {},
  DecidedSince: {},
  PutBackSince: {},
  NoLongerThere: {},
  MatchedSince: {},
  UndoneSince: {},
  NotYourStep: {},
  OtherAuthor: {},
  GroupedAfter: {},
  DecidedBeforeTheConfirm: {},
  HistoryEnds: {},
  NotWhatWasUnder: {},
  StepTaken: {},
  ReviewMovedOn: {},
  RowDecision: { row: Row, sentence: Sentence },
  RowUndo: { row: Row, sentence: Sentence },
  GroupDecision: {
    label: S.String.annotateKey({ description: "The description of the group decision" }),
    sentence: Sentence
  },
  GroupUndo: { sentence: Sentence }
})
const actFailureText = {
  cases: ActFailureText,
  en: {
    Title: "The review decision was not saved",
    NotPermitted: "Ask an admin in your organization for the {$role} role.",
    NotOpen: "This import is no longer open for review.",
    ConfirmedSince:
      "This import was confirmed while you were reviewing it. Open the import again to see what was saved.",
    GroupedSince: "A group decision arrived since you last saw the review. Check the current group decision.",
    DecidedSince: "Someone decided this row while you were reviewing it. Look at their decision before choosing again.",
    PutBackSince: "An earlier decision was restored for this row. Check its current decision.",
    NoLongerThere: "The decision you saw was taken back. Check the row before deciding again.",
    MatchedSince: "A column was matched again since you last saw it. Check the updated review before deciding.",
    UndoneSince: "This row's decision was undone while you were reviewing it. Check its current decision.",
    NotYourStep:
      "You can only undo your own steps that are still in effect. If someone else took this step, they need to undo it.",
    OtherAuthor: "Someone else took this step. You can only undo your own steps.",
    GroupedAfter: "A later group decision is still in force. It needs to be undone first.",
    DecidedBeforeTheConfirm:
      "This decision was included in a confirmation. Take back the import to undo what was written.",
    HistoryEnds: "There is no earlier decision to restore for this row.",
    NotWhatWasUnder: "The decision to restore has changed. Check the row before trying again.",
    StepTaken: "This step already recorded a group decision. Check the current group before deciding again.",
    ReviewMovedOn: "The review has changed. Check the current decisions before trying again.",
    RowDecision: "Row {$row}. {$sentence}",
    RowUndo: "Undo on row {$row}. {$sentence}",
    GroupDecision: "{$label}. {$sentence}",
    GroupUndo: "Undo group decision. {$sentence}"
  },
  es: {},
  "es-MX": {},
  parameters: { row: ({ value }) => Str.slice(value, 4) }
} satisfies Book<typeof ActFailureText>

const say = English.words.say(actFailureText)
const text = ActFailureText.cases
const title = say(text.Title.make({}))
const words = (sentence: string) => ({ title, sentence })

const Rejection = S.Union([
  ...DecideRow.Command.rejects,
  ...UndoRowStep.Command.rejects,
  ...DecideGroup.Command.rejects,
  ...UndoGroup.Command.rejects
])

/** Install the same typed Review refusal wording before any of its queue or toast presenters run. */
export const installReviewActFailures = (): void => {
  installRejectionSentences(Rejection, {
    NotPermitted: ({ required }) => words(say(text.NotPermitted.make({ role: required }))),
    ImportNotFound: ({ reason }) => words(englishFailure(reason)),
    NotOpen: () => words(say(text.NotOpen.make({}))),
    ConfirmedSince: () => words(say(text.ConfirmedSince.make({}))),
    GroupedSince: () => words(say(text.GroupedSince.make({}))),
    DecidedSince: () => words(say(text.DecidedSince.make({}))),
    PutBackSince: () => words(say(text.PutBackSince.make({}))),
    NoLongerThere: () => words(say(text.NoLongerThere.make({}))),
    MatchedSince: () => words(say(text.MatchedSince.make({}))),
    UndoneSince: () => words(say(text.UndoneSince.make({}))),
    NotYourStep: ({ otherAuthor }) => words(say(otherAuthor ? text.OtherAuthor.make({}) : text.NotYourStep.make({}))),
    GroupedAfter: () => words(say(text.GroupedAfter.make({}))),
    DecidedBeforeTheConfirm: () => words(say(text.DecidedBeforeTheConfirm.make({}))),
    HistoryEnds: () => words(say(text.HistoryEnds.make({}))),
    NotWhatWasUnder: () => words(say(text.NotWhatWasUnder.make({}))),
    StepTaken: () => words(say(text.StepTaken.make({}))),
    ReviewMovedOn: () => words(say(text.ReviewMovedOn.make({})))
  })
}

/** Name the affected row or group from the command that the refusal is attached to. */
export const sayReviewActFailure = ({
  command,
  rejection
}: {
  readonly command: QueuedCommand
  readonly rejection: unknown
}): Said => {
  const failure = sayError(rejection, { fields: {} })
  const { sentence } = failure
  return {
    ...failure,
    sentence: QueuedCommand.match(command, {
      DecideRow: ({ row }) => say(text.RowDecision.make({ row, sentence })),
      UndoRowStep: ({ row }) => say(text.RowUndo.make({ row, sentence })),
      DecideGroup: ({ label }) => say(text.GroupDecision.make({ label, sentence })),
      UndoGroup: () => say(text.GroupUndo.make({ sentence }))
    })
  }
}
