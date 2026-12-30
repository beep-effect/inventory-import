/**
 * The queue's disposition for a declared review command refusal.
 *
 * @packageDocumentation
 */

import { constant } from "effect/Function"
import * as Match from "effect/Match"
import * as S from "effect/Schema"

import type * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import type * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import type * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import type * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"

import { Outcome } from "./values/Outcome.value.ts"

type Rejections = {
  readonly Row: S.Schema.Type<(typeof DecideRow.Command.rejects)[number]>
  readonly RowUndo: S.Schema.Type<(typeof UndoRowStep.Command.rejects)[number]>
  readonly Group: S.Schema.Type<(typeof DecideGroup.Command.rejects)[number]>
  readonly GroupUndo: S.Schema.Type<(typeof UndoGroup.Command.rejects)[number]>
}

type Kind = keyof Rejections
type ActRefusal = { readonly [K in Kind]: readonly [kind: K, rejection: Rejections[K]] }[Kind]

const held = constant(Outcome.Enum.Held)
const heldThenSentAgain = constant(Outcome.Enum.HeldThenSentAgain)
const byTheGroupsRows = constant(Outcome.Enum.ByTheGroupsRows)
const sentAgainWithout = constant(Outcome.Enum.SentAgainWithout)
const pressAgain = constant(Outcome.Enum.PressAgain)
const staysUntil = constant(Outcome.Enum.StaysUntil)
const namedAndDropped = constant(Outcome.Enum.NamedAndDropped)
const notSaved = constant(Outcome.Enum.NotSaved)

const row = Match.type<Rejections["Row"]>().pipe(
  Match.withReturnType<Outcome>(),
  Match.tagsExhaustive({
    NotPermitted: notSaved,
    ImportNotFound: notSaved,
    NotOpen: namedAndDropped,
    ConfirmedSince: namedAndDropped,
    WithdrawnSince: namedAndDropped,
    GroupedSince: byTheGroupsRows,
    DecidedSince: held,
    PutBackSince: held,
    NoLongerThere: held,
    MatchedSince: sentAgainWithout,
    UndoneSince: held
  })
)

const rowUndo = Match.type<Rejections["RowUndo"]>().pipe(
  Match.withReturnType<Outcome>(),
  Match.tagsExhaustive({
    NotPermitted: notSaved,
    ImportNotFound: notSaved,
    NotOpen: namedAndDropped,
    ConfirmedSince: namedAndDropped,
    GroupedSince: byTheGroupsRows,
    NotYourStep: notSaved,
    UndoneSince: heldThenSentAgain,
    MatchedSince: heldThenSentAgain,
    GroupedAfter: staysUntil,
    DecidedBeforeTheConfirm: notSaved,
    HistoryEnds: notSaved,
    NotWhatWasUnder: notSaved
  })
)

const group = Match.type<Rejections["Group"]>().pipe(
  Match.withReturnType<Outcome>(),
  Match.tagsExhaustive({
    NotPermitted: notSaved,
    ImportNotFound: notSaved,
    NotOpen: namedAndDropped,
    StepTaken: notSaved,
    ConfirmedSince: namedAndDropped,
    ReviewMovedOn: pressAgain,
    MatchedSince: pressAgain
  })
)

const groupUndo = Match.type<Rejections["GroupUndo"]>().pipe(
  Match.withReturnType<Outcome>(),
  Match.tagsExhaustive({
    NotPermitted: notSaved,
    ImportNotFound: notSaved,
    NotOpen: namedAndDropped,
    ConfirmedSince: namedAndDropped,
    NotYourStep: notSaved,
    DecidedBeforeTheConfirm: notSaved,
    GroupedAfter: staysUntil,
    ReviewMovedOn: heldThenSentAgain
  })
)

/**
 * Classify the refusal in the command's own context. The caller keeps the refusal for its details.
 *
 * @category converting
 */
export const outcomeOf = (...[kind, rejection]: ActRefusal): Outcome => {
  if (kind === "Row") return row(rejection)
  if (kind === "RowUndo") return rowUndo(rejection)
  if (kind === "Group") return group(rejection)
  return groupUndo(rejection)
}
