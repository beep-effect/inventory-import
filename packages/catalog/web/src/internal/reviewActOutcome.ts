/**
 * The queue's disposition for a declared review command refusal.
 *
 * @packageDocumentation
 */

import { constant } from "effect/Function"
import * as Match from "effect/Match"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import type * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import type * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import type * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"

type Rejections = {
  readonly row: S.Schema.Type<(typeof DecideRow.Command.rejects)[number]>
  readonly rowUndo: S.Schema.Type<(typeof UndoRowStep.Command.rejects)[number]>
  readonly group: S.Schema.Type<(typeof DecideGroup.Command.rejects)[number]>
  readonly groupUndo: S.Schema.Type<(typeof UndoGroup.Command.rejects)[number]>
}

type Kind = keyof Rejections
type ActRefusal = { readonly [K in Kind]: readonly [kind: K, rejection: Rejections[K]] }[Kind]

/** How the queue settles a refusal or waits for information it needs. */
export const Outcome = LiteralKit([
  "Held",
  "HeldThenSentAgain",
  "ByTheGroupsRows",
  "SentAgainWithout",
  "PressAgain",
  "StaysUntil",
  "NamedAndDropped",
  "NotSaved"
]).annotate({ description: "The queue's disposition for a review command refusal" })
export type Outcome = typeof Outcome.Type
export declare namespace Outcome {
  export type Encoded =
    | "Held"
    | "HeldThenSentAgain"
    | "ByTheGroupsRows"
    | "SentAgainWithout"
    | "PressAgain"
    | "StaysUntil"
    | "NamedAndDropped"
    | "NotSaved"
}

const held = constant(Outcome.Enum.Held)
const heldThenSentAgain = constant(Outcome.Enum.HeldThenSentAgain)
const byTheGroupsRows = constant(Outcome.Enum.ByTheGroupsRows)
const sentAgainWithout = constant(Outcome.Enum.SentAgainWithout)
const pressAgain = constant(Outcome.Enum.PressAgain)
const staysUntil = constant(Outcome.Enum.StaysUntil)
const namedAndDropped = constant(Outcome.Enum.NamedAndDropped)
const notSaved = constant(Outcome.Enum.NotSaved)

const row = Match.type<Rejections["row"]>().pipe(
  Match.withReturnType<Outcome>(),
  Match.tagsExhaustive({
    NotPermitted: notSaved,
    ImportNotFound: notSaved,
    NotOpen: namedAndDropped,
    ConfirmedSince: namedAndDropped,
    GroupedSince: byTheGroupsRows,
    DecidedSince: held,
    PutBackSince: held,
    NoLongerThere: held,
    MatchedSince: sentAgainWithout,
    UndoneSince: held
  })
)

const rowUndo = Match.type<Rejections["rowUndo"]>().pipe(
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

const group = Match.type<Rejections["group"]>().pipe(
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

const groupUndo = Match.type<Rejections["groupUndo"]>().pipe(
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

/** Classify the refusal in the command's own context. The caller keeps the refusal for its details. */
export const outcomeOf = (...[kind, rejection]: ActRefusal): Outcome => {
  if (kind === "row") return row(rejection)
  if (kind === "rowUndo") return rowUndo(rejection)
  if (kind === "group") return group(rejection)
  return groupUndo(rejection)
}
