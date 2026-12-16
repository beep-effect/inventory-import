/**
 * An in-memory {@link AuditTrailStore} for stories and API tests that exercise the access model.
 *
 * **Details**
 *
 * The `AuditTrail` query reads the people events that {@link MemberRows} projects into {@link MemberRowsMemory}.
 * Each read selects one organization and uses the same wording as the D1 store.
 * {@link AuditTrailStore.memory} reads a separate set of lines that the People handlers write to `AccessMemoryRef`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"

import * as English from "@beep/locale/English"
import type { WordsShape } from "@beep/locale/Words"

import { Activity } from "@inventory/kernel/Activity"
import { activityActionCode, sayActivity } from "@inventory/kernel/ActivityCatalog"
import type { OrganizationId } from "@inventory/kernel/Ids"

import type { PeopleLine } from "../People/MemberRowStore.memory.ts"
import { MemberRowsMemory } from "../People/MemberRowStore.memory.ts"
import type { MemberRows } from "../People/MemberRows.projection.ts"
import type { AuditTrailStoreShape } from "./AuditTrailStore.port.ts"
import { AuditTrailStore } from "./AuditTrailStore.port.ts"

const newestFirst = Order.flip(Order.mapInput(DateTime.Order, (line: Activity) => line.createdAt))

/** A people line as the reader reads it, in the reader's words. */
const activityOf: {
  (words: WordsShape): (line: PeopleLine) => Activity
  (line: PeopleLine, words: WordsShape): Activity
} = dual(2, (line: PeopleLine, words: WordsShape): Activity => {
  const { action: actionLabel, detail } = sayActivity(words)(line.fact)
  return Activity.make({
    id: line.id,
    organizationId: line.organizationId,
    actorId: line.actorId,
    actorName: line.actorName,
    action: activityActionCode(line.fact),
    actionLabel,
    detail,
    agent: O.none(),
    operator: O.none(),
    reference: O.none(),
    createdAt: line.at
  })
})

/**
 * An {@link AuditTrailStore} that returns up to 500 people lines per organization, newest first.
 * Its count includes all the organization's lines, even those outside that window.
 *
 * @see {@link MemberRowsMemory} for the projected audit lines used by this store
 * @category layers
 */
export const AuditTrailStoreOverMemberRows: Layer.Layer<AuditTrailStore, never, MemberRowsMemory> = Layer.effect(
  AuditTrailStore,
  Effect.gen(function* () {
    const { ref } = yield* MemberRowsMemory
    const linesOf = Effect.fnUntraced(function* (
      organization: OrganizationId
    ): Effect.fn.Return<ReadonlyArray<PeopleLine>> {
      const state = yield* Ref.get(ref)
      return A.filter(state.lines, (line) => line.organizationId === organization)
    })
    const recent: AuditTrailStoreShape["recent"] = Effect.fn("AuditTrail.recent")(function* (
      query: Parameters<AuditTrailStoreShape["recent"]>[0]
    ): Effect.fn.Return<ReadonlyArray<Activity>> {
      // English where the query names no reader's words, as the D1 store words it.
      const { organization, words } = typeof query === "string" ? { organization: query, words: English.words } : query
      const lines = yield* linesOf(organization)
      // Newest first by the line's own time; a tie puts the later-written line first, as the people twin does.
      return pipe(lines, A.reverse, A.map(activityOf(words)), A.sort(newestFirst), A.take(500))
    })
    const count: AuditTrailStoreShape["count"] = Effect.fn("AuditTrail.count")(function* (
      organization: OrganizationId
    ): Effect.fn.Return<number> {
      const lines = yield* linesOf(organization)
      return lines.length
    })
    return AuditTrailStore.of({ recent, count })
  })
)
