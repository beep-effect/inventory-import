/**
 * A person's decisions on an open import, sent to the catalog's model as the screen sends a row's act (`DecideRow`),
 * one act a row, and waited for until `DraftRows` has written them where the review reads its rows. A test that needs
 * a colleague's decision stored before a confirm sends it here. The one thing not to break: each row is sent as the
 * first act on it (no group, no match yet), so a row decided before is sent again only with the change its last
 * decision was recorded at (`saw`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as TestClock from "effect/testing/TestClock"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import type { Member } from "@inventory/kernel/Member"

import { Models } from "../../../src/server/Models.service.ts"

/**
 * Sends each row of `set` as `who`'s act on the import in its `opening` (how many times it was confirmed before: an
 * act of another opening is refused), waits until the review reads them, and answers the change of the import the last
 * act recorded.
 */
export const savedIn = Effect.fn("test.savedIn")(function* (input: {
  readonly who: Member
  readonly id: ImportId
  readonly set: SavedDecisions
  readonly opening: number
  /** The change the decision already on the rows was recorded at, or 0 for rows nobody decided. */
  readonly saw: number
}): Effect.fn.Return<number, S.SchemaError, Models | Scope.Scope> {
  const models = yield* Models
  const member = yield* models.catalogMember
  const headers = R.singleton(actingAsHeader, input.who.id)
  const { saw } = input
  const sent = yield* Effect.forEach(
    R.toEntries(input.set),
    ([row, decision]) =>
      Effect.flatMap(FlagsText.encodeEffect(decision), (flags) =>
        member
          .DecideRow(
            {
              importId: input.id,
              row: RowId.make(row),
              step: `saved-${input.who.id}-${row}-${saw}`,
              sawGroup: 0,
              covered: false,
              asItReads: false,
              opening: input.opening,
              saw,
              sawUndone: 0,
              flags,
              madeOn: 0,
              label: `Decide ${row}`,
              redoes: O.none(),
              notice: ""
            },
            { headers }
          )
          .pipe(Effect.orDie)
      ),
    { concurrency: 1 }
  )
  const last = yield* Effect.fromOption(A.last(sent)).pipe(Effect.orDie)
  // The clock moves on by the host's poll between reads, so its deliveries to `DraftRows` land while this waits.
  yield* Effect.raceFirst(
    member.ImportReview({ importId: input.id }, { atLeast: last.commits, headers }).pipe(Effect.orDie),
    TestClock.adjust("25 millis").pipe(Effect.andThen(Effect.yieldNow), Effect.forever)
  )
  return last.reply.change
}, Effect.scoped)

/** `savedIn` on an import never confirmed: its first opening. */
export const savedBy = (input: { readonly who: Member; readonly id: ImportId; readonly set: SavedDecisions }) =>
  savedIn({ who: input.who, id: input.id, set: input.set, opening: 0, saw: 0 })
