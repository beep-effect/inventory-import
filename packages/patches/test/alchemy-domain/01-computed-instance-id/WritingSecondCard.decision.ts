/** @packageDocumentation */

import * as Domain from "@alchemy.run/domain"

import { Card, CardWritten } from "./Card.aggregate.ts"
import { WriteCard } from "./WritingCard.decision.ts"

/** Read two distinct streams and overwrite the author only on the second card. */
export class WritingSecondCard extends Domain.Decision(WriteCard, {
  reads: { spare: Card, card: Card },
  keyOf: (cmd: WriteCard) => ({
    spare: `spare/${cmd.boardId}/${cmd.cardId}`,
    card: `${cmd.boardId}/${cmd.cardId}`
  }),
  decide: ({ card }, cmd) => [card.record(CardWritten.make({ by: cmd.by }))]
}) {}
