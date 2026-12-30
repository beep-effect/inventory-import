/**
 * What the person decides about sharing a draft, saved in the transaction of the command. Nothing is sent here: the
 * delivery reads the record once it is saved.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"

import { eq } from "drizzle-orm"

import type { Builders } from "@beep/pglite/Database"
import { DatabaseFailure } from "@beep/pglite/Database"

import type { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import {
  chosen,
  confirmBlock,
  useMine as minePassed,
  reopened,
  useTheirs as theirsKept
} from "@inventory/catalog-domain/Delivery/ChoiceDelivery.rules"
import { paused, resumed, started } from "@inventory/catalog-domain/Delivery/DraftSharing.rules"
import { ChoiceHold } from "@inventory/catalog-domain/Delivery/values/ChoiceHold.value"
import { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { Sharing, SharingState } from "@inventory/catalog-domain/Delivery/values/Sharing.value"

import type { Draft, KeptBecause } from "../Draft.schema.ts"
import { SharingCommand } from "../Draft.schema.ts"
import { privateDraft } from "./privateDraft.ts"
import { rewrite } from "./privateRows.ts"
import type { SharedRows } from "./sharedRows.ts"
import { insertShared, saveShared } from "./sharedRows.ts"

const refused = () => DatabaseFailure.make({ during: "Transaction" })
const query = Effect.mapError(refused)

/** The draft and its record when a decision reaches them. */
interface Decided {
  readonly tx: Builders
  readonly draft: Draft
  readonly shared: O.Option<SharedRows>
}

const unchanged = O.none<KeptBecause>()

/** Starts to share under the key the file was read with, with every press that is in force as a choice. */
const share = Effect.fnUntraced(function* ({
  tx,
  draft,
  shared
}: Decided): Effect.fn.Return<void, DatabaseFailure | S.SchemaError> {
  if (O.isSome(shared)) return
  const { pending, source } = draft
  const sharing = Sharing.make({ state: SharingState.cases.Private.make({}) })
  const fresh = SharedDraft.make({ draftId: source.id, sharing, choices: [] })
  const held = yield* insertShared({ tx, draft: fresh })
  const withChoices = A.reduce(pending, fresh, (made, { id }) => chosen({ draft: made, id }))
  const next = started({ draft: withChoices, key: source.start.key })
  yield* saveShared({ tx, held, draft: next, intents: pending })
})

/** Changes the record of a draft that is shared. For a private one the decision has nothing to change. */
const step = Effect.fnUntraced(function* (input: {
  readonly decided: Decided
  readonly to: (draft: SharedDraft) => SharedDraft
}): Effect.fn.Return<O.Option<KeptBecause>, DatabaseFailure | S.SchemaError> {
  const { decided, to } = input
  const { shared, tx } = decided
  if (O.isNone(shared)) return O.some("NotShared")
  yield* saveShared({ tx, held: shared.value, draft: to(shared.value.draft), intents: [] })
  return unchanged
})

/** Takes a press out of the history, so that the device no longer shows what the person gave up for the shared value. */
const withoutPress = Effect.fnUntraced(function* (input: {
  readonly tx: Builders
  readonly draft: Draft
  readonly id: Uuid
}): Effect.fn.Return<void, DatabaseFailure | S.SchemaError> {
  const { tx, draft, id } = input
  const { pending, redo, revision, source } = draft
  const at = A.findFirstIndex(pending, (press) => press.id === id)
  if (O.isNone(at)) return
  const kept = A.take(pending, at.value)
  yield* rewrite({ tx, id: source.id, kept, rest: A.appendAll(A.drop(pending, at.value + 1), redo) })
  yield* tx
    .update(privateDraft)
    .set({ cursor: pending.length - 1, revision: revision + 1 })
    .where(eq(privateDraft.id, source.id))
    .pipe(query)
})

const keepTheirs = Effect.fnUntraced(function* (input: {
  readonly decided: Decided
  readonly command: Extract<SharingCommand, { readonly _tag: "UseTheirs" }>
}): Effect.fn.Return<O.Option<KeptBecause>, DatabaseFailure | S.SchemaError> {
  const { decided, command } = input
  const { draft, shared, tx } = decided
  const { choice: id } = command
  const hold = ChoiceHold.make(command.hold)
  const isIn = (held: SharedDraft): boolean => A.some(held.choices, (choice) => choice.id === id)
  const to = (held: SharedDraft): SharedDraft => theirsKept({ draft: held, id, hold })
  if (O.exists(shared, (rows) => isIn(rows.draft) && !isIn(to(rows.draft)))) yield* withoutPress({ tx, draft, id })
  return yield* step({ decided, to })
})

/**
 * Why the draft may not leave the device yet: it is nowhere else, or the server may still record one of its choices.
 * A refused choice does not keep it. The refusal is final for the command that was saved, for the marks it carries
 * only fall further behind the import's.
 */
const staysBecause = (shared: O.Option<SharedRows>): O.Option<KeptBecause> => {
  if (O.isNone(shared)) return O.some("NotShared")
  const { draft } = shared.value
  if (SharingState.isAnyOf(["Private", "Uploading"])(draft.sharing.state)) return O.some("NotShared")
  return O.exists(confirmBlock(draft), ({ uncertain }) => uncertain > 0) ? O.some("Uncertain") : O.none()
}

// The page checks the revision too, but another tab can save a press after that and before this transaction.
const letGo = Effect.fnUntraced(function* (input: {
  readonly decided: Decided
  readonly revision: number
}): Effect.fn.Return<O.Option<KeptBecause>, DatabaseFailure | S.SchemaError> {
  const { decided, revision } = input
  const { draft, shared, tx } = decided
  if (draft.revision !== revision) return O.some("Changed")
  const stays = staysBecause(shared)
  if (O.isSome(stays)) return stays
  yield* tx.delete(privateDraft).where(eq(privateDraft.id, draft.source.id)).pipe(query)
  return unchanged
})

/**
 * Saves the decision, or answers why it changed nothing.
 *
 * **Details**
 *
 * A decision about another draft than the stored one is refused, except letting go: that one is gone already, and the
 * stored one stays.
 *
 * @category programs
 */
export const decide = Effect.fn("PrivateDraft.decide")(function* (input: {
  readonly tx: Builders
  readonly draft: O.Option<Draft>
  readonly shared: O.Option<SharedRows>
  readonly command: SharingCommand
}): Effect.fn.Return<O.Option<KeptBecause>, DatabaseFailure | S.SchemaError> {
  const { tx, draft, shared, command } = input
  const mine = O.filter(draft, ({ source }) => source.id === command.id)
  if (O.isNone(mine)) return SharingCommand.guards.LetGo(command) ? unchanged : yield* refused()
  const decided = { tx, draft: mine.value, shared }
  return yield* SharingCommand.match(command, {
    Share: () => Effect.as(share(decided), unchanged),
    Pause: () => step({ decided, to: paused }),
    Resume: () => step({ decided, to: resumed }),
    UseMine: ({ choice: id, hold }) =>
      step({ decided, to: (held) => minePassed({ draft: held, id, hold: ChoiceHold.make(hold) }) }),
    UseTheirs: (theirs) => keepTheirs({ decided, command: theirs }),
    Opened: ({ opening }) => step({ decided, to: (held) => reopened({ draft: held, opening }) }),
    LetGo: ({ revision }) => letGo({ decided, revision })
  })
})
