/**
 * A card that keeps who wrote it. It has no command of its own: the decision beside it records on it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as Domain from "@alchemy.run/domain"

/** A card was written by this person. */
export class CardWritten extends Domain.Event("CardWritten", { by: S.String }) {
  static readonly is = S.is(CardWritten)
}

/** One card: who wrote it, or nobody yet. */
export class Card extends Domain.Aggregate("Card", {
  id: S.String,
  state: S.Struct({ by: S.String }),
  initial: { by: "" },
  transitions: {
    ACardKeepsItsAuthor: ({ before, after }) => Str.isEmpty(before.by) || after.by === before.by
  },
  events: [CardWritten],
  evolve: {
    CardWritten: (_card, event) => ({ by: event.by })
  }
}) {}
