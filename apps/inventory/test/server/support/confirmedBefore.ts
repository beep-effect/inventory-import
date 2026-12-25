/**
 * A confirm written in D1 alone, as one was before the catalog's model ran: the staged file reviewed with its saved
 * decisions, planned by the same rules and committed through the import store, with nothing sent to the model. A test
 * of what is left of such an import (its Result step, its take-back, its lines in Activity) starts here, because the
 * site refuses to confirm one. The one thing not to break: it is the import's first confirm, so it names no row an
 * earlier one created.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"

import * as English from "@beep/locale/English"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { stampFor } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { confirmPlan, plannedItems } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ConfirmWrite } from "@inventory/catalog-domain/Import/values/ConfirmWrite.value"
import type { Confirmed } from "@inventory/catalog-domain/Import/values/Confirmed.value"
import { noItemsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import { carryDecisions, itemsOfRow, noHistory, review, ruleFixes } from "@inventory/catalog-domain/Review/Review.rules"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

/** Confirms the staged import `id` in D1 alone, as `member`, and answers what the store says of the write. */
export const confirmedBeforeTheModel = Effect.fn("test.confirmedBeforeTheModel")(function* (input: {
  readonly id: ImportId
  readonly member: Member
}): Effect.fn.Return<Confirmed, StorageUnavailable, ImportStore> {
  const { id, member } = input
  const store = yield* ImportStore
  const found = yield* store.find(id, member.organizationId)
  // The caller staged it: a test that finds none has a broken upload, not a refusal to check.
  const draft = yield* Effect.fromOption(found).pipe(Effect.orDie)
  const table = yield* store.table(draft, member.organizationId)
  const choices = yield* store.choices(draft)
  const saved = yield* store.decisions(id, member.organizationId)
  const stored = yield* store.items(member.organizationId)
  const read = { table, choices, itemsOf: itemsOfRow }
  const reviewed = review({
    ...noHistory,
    ...read,
    formatters: englishReviewFormatters,
    decisions: carryDecisions({ ...read, decisions: saved.decisions, mode: ruleFixes }),
    storedItems: A.map(stored, fieldsOf)
  })
  const plan = confirmPlan({ draft: id, review: reviewed, authors: saved.authors })
  const createdAt = yield* DateTime.now
  return yield* store.commit(
    ConfirmWrite.make({
      line: "WithTheWrite",
      finishedLate: O.none(),
      stamp: O.some(stampFor(English.words.tag)),
      draft: id,
      fileName: draft.fileName,
      confirm: ConfirmId.make(SecureRandom.uuidV4Unsafe()),
      expected: draft.revision,
      plan,
      itemIds: A.map(A.filter(plannedItems(plan), PlannedRow.guards.Ready), () =>
        ItemId.make(SecureRandom.uuidV4Unsafe())
      ),
      read: noItemsRead,
      audit: Activity.make({
        id: ActivityId.make(SecureRandom.uuidV4Unsafe()),
        organizationId: member.organizationId,
        actorId: member.id,
        actorName: member.name,
        action: "ImportedItems",
        detail: "",
        agent: O.none(),
        createdAt
      })
    })
  )
})
