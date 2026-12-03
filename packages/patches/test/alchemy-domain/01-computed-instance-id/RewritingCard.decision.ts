/**
 * Writes a card again under the author it already has, and leaves a card nobody wrote alone: it keeps
 * `Card.ACardKeepsItsAuthor`. The card's id is built from two fields of the command, so the prover's reading agrees
 * with the real code only when both run on the same card.
 *
 * @packageDocumentation
 */

import * as Str from "effect/String"

import * as Domain from "@alchemy.run/domain"

import { Card, CardWritten } from "./Card.aggregate.ts"
import { WriteCard } from "./WritingCard.decision.ts"

/** The decision behind `WriteCard` that never changes a card's author. */
export class RewritingCard extends Domain.Decision(WriteCard, {
  reads: { card: Card },
  keyOf: (cmd: WriteCard) => ({ card: `${cmd.boardId}/${cmd.cardId}` }),
  decide: ({ card }) => (Str.isEmpty(card.state.by) ? [] : [card.record(CardWritten.make({ by: card.state.by }))])
}) {}
