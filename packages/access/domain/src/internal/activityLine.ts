/**
 * One audit line for something a member did: the same stamp People and teams write.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { Activity } from "@inventory/kernel/Activity"
import { ActivityId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"

/**
 * The {@link Activity} recorded for `actor` doing `action`, stamped now.
 *
 * @category constructors
 */
export const activityLine = Effect.fnUntraced(function* (input: {
  readonly actor: Member
  readonly action: string
  readonly detail: string
}): Effect.fn.Return<Activity, never, SecureRandom.SecureRandom> {
  const random = yield* SecureRandom.SecureRandom
  const id = yield* random.uuidV4()
  const createdAt = yield* DateTime.now
  return Activity.make({
    id: ActivityId.make(id),
    organizationId: input.actor.organizationId,
    actorId: input.actor.id,
    actorName: input.actor.name,
    action: input.action,
    detail: input.detail,
    agent: O.none(),
    createdAt
  })
})
