/**
 * Keep the last applied sequence per stream so projection retries cannot repeat writes, and each stream's
 * organization so a read returns one organization's rows.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"

import type { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { storageInBackground } from "@inventory/kernel/Storage"

import type { RowStore } from "../WorkItem/RowStore.port.ts"
import { WorkItemKey } from "../WorkItem/values/WorkItemKey.value.ts"

/**
 * Allocate a separate atomic store for each in-memory projection.
 *
 * @category constructors
 */
export const makeRows = <T>(): Effect.Effect<RowStore<T>> =>
  HashMap.empty<string, { readonly organizationId: OrganizationId; readonly seq: number; readonly value: T }>().pipe(
    Ref.make,
    Effect.map((data): RowStore<T> => ({
      write: ({ organizationId, stream, seq, update }) =>
        Ref.update(data, (rows) => {
          const old = HashMap.get(rows, stream)
          if (O.exists(old, (x) => x.seq >= seq)) return rows
          return HashMap.set(rows, stream, { organizationId, seq, value: update(O.map(old, (x) => x.value)) })
        }),
      rows: (organizationId) =>
        Ref.get(data).pipe(
          Effect.map((rows) =>
            rows.pipe(
              HashMap.values,
              A.fromIterable,
              A.filter((x) => x.organizationId === organizationId),
              A.map((x) => x.value)
            )
          )
        )
    }))
  )

/** The organization owning a work item's stream, read from its key; a key `WorkItem` did not make is a defect. */
const organizationOf = (key: string): Effect.Effect<OrganizationId> =>
  WorkItemKey.decodeUnknownEffect(key).pipe(
    Effect.map(([organizationId]) => organizationId),
    Effect.catchTag("SchemaError", () =>
      Effect.die(Invariant.make({ message: "A work item's key does not name its organization" }))
    )
  )

/**
 * Write one ordered projection batch using stream sequence numbers for replay safety, each stream under the
 * organization its work item's key names; storage that cannot be reached dies with its `StorageUnavailable`, so the
 * batch is given again.
 *
 * @category combinators
 */
export const writeBatch =
  <T>(store: RowStore<T>) =>
  <
    I extends {
      readonly key: { readonly id: string }
      readonly envelope: { readonly stream: string; readonly seq: number }
    }
  >(
    change: (input: I) => (previous: O.Option<T>) => T
  ) =>
  (batch: ReadonlyArray<I>) =>
    Effect.forEach(
      batch,
      (input) =>
        organizationOf(input.key.id).pipe(
          Effect.flatMap((organizationId) =>
            store.write({
              organizationId,
              stream: input.envelope.stream,
              seq: input.envelope.seq,
              update: change(input)
            })
          )
        ),
      { discard: true, concurrency: 1 }
    ).pipe(storageInBackground)
