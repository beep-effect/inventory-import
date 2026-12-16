/**
 * Reads the audit trail from {@link AuditTrailStore} for the organization identified by {@link CurrentActor}.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { WordsShape } from "@beep/locale/Words"

import type { Activity } from "@inventory/kernel/Activity"
import { CurrentActor } from "@inventory/kernel/Actor"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { AuditTrailStore } from "./AuditTrailStore.port.ts"

/**
 * Who did what in the actor's organization, newest first. Any member may read it.
 *
 * @see {@link AuditTrailStore} for the organization-scoped activity read
 * @category programs
 */
export const recentActivity = Effect.fnUntraced(function* (
  words?: WordsShape
): Effect.fn.Return<ReadonlyArray<Activity>, StorageUnavailable, CurrentActor | AuditTrailStore> {
  const actor = yield* CurrentActor
  const store = yield* AuditTrailStore
  return yield* store.recent(
    O.match(O.fromUndefinedOr(words), {
      onNone: () => actor.organizationId,
      onSome: (readerWords) => ({ organization: actor.organizationId, words: readerWords })
    })
  )
})

/**
 * How many audit lines the actor's organization has.
 *
 * @see {@link AuditTrailStore} for the organization-scoped activity read
 * @category programs
 */
export const activityCount = Effect.fnUntraced(function* (): Effect.fn.Return<
  number,
  StorageUnavailable,
  CurrentActor | AuditTrailStore
> {
  const actor = yield* CurrentActor
  const store = yield* AuditTrailStore
  return yield* store.count(actor.organizationId)
})
