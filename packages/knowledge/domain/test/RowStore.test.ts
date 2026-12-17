/**
 * The projections' rows in memory, as the D1 adapters keep them: each stream under the organization its work item's
 * key names, a read returning one organization's rows only, and an event handed again applied once.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { WorkItemKey } from "@inventory/knowledge-domain/WorkItem/values/WorkItemKey.value"

import { makeRows, writeBatch } from "../src/internal/rowStore.ts"

const prairie = OrganizationId.make("org_prairie")
const northline = OrganizationId.make("org_northline")

/** A projection's input as `writeBatch` reads it: the work item's key, and the event's stream and number. */
const inputOf = (at: { readonly key: string; readonly seq: number }) => ({
  key: { id: at.key },
  envelope: { stream: `WorkItem/${at.key}`, seq: at.seq }
})

it.effect(
  "reads a work item's organization from its key, even with a / in its step",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const [organizationId, , item] = yield* WorkItemKey.decodeEffect("org_prairie/goals/forms#7")
    expect([organizationId, item]).toEqual(["org_prairie", "goals/forms#7"])
    const refused = yield* Effect.isFailure(WorkItemKey.decodeUnknownEffect("goals/forms#7"))
    expect(refused).toBe(true)
  })
)

it.effect(
  "keeps each stream under its key's organization and reads one organization's rows only",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable> {
    const store = yield* makeRows<ReadonlyArray<number>>()
    const write = writeBatch(store)(
      (input: ReturnType<typeof inputOf>) => (previous: O.Option<ReadonlyArray<number>>) =>
        previous.pipe(O.toArray, A.flatten, A.append(input.envelope.seq))
    )
    yield* write([
      inputOf({ key: "org_prairie/goals/forms#7", seq: 1 }),
      inputOf({ key: "org_northline/goals/forms#7", seq: 1 }),
      inputOf({ key: "org_prairie/goals/forms#7", seq: 2 }),
      // Handed again: applied once.
      inputOf({ key: "org_prairie/goals/forms#7", seq: 2 })
    ])
    const ofPrairie = yield* store.rows(prairie)
    const ofNorthline = yield* store.rows(northline)
    const ofNobody = yield* store.rows(OrganizationId.make("org_nobody"))
    expect(ofPrairie).toEqual([[1, 2]])
    expect(ofNorthline).toEqual([[1]])
    expect(ofNobody).toEqual([])
  })
)
