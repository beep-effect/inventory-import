/**
 * Keep the last applied sequence per stream so projection retries cannot repeat writes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"

import { storageInBackground } from "@inventory/kernel/Storage"

import type { RowStore } from "../WorkItem/RowStore.port.ts"

/**
 * Allocate a separate atomic store for each in-memory projection.
 *
 * @category constructors
 */
export const makeRows = <T>(): Effect.Effect<RowStore<T>> =>
  HashMap.empty<string, { readonly seq: number; readonly value: T }>().pipe(
    Ref.make,
    Effect.map((data): RowStore<T> => ({
      write: ({ stream, seq, update }) =>
        Ref.update(data, (rows) => {
          const old = HashMap.get(rows, stream)
          if (O.exists(old, (x) => x.seq >= seq)) return rows
          return HashMap.set(rows, stream, { seq, value: update(O.map(old, (x) => x.value)) })
        }),
      rows: Ref.get(data).pipe(
        Effect.map((rows) =>
          rows.pipe(
            HashMap.values,
            A.fromIterable,
            A.map((x) => x.value)
          )
        )
      )
    }))
  )

/**
 * Write one ordered projection batch using stream sequence numbers for replay safety; storage that cannot be reached
 * dies with its `StorageUnavailable`, so the batch is given again.
 *
 * @category combinators
 */
export const writeBatch =
  <T>(store: RowStore<T>) =>
  <I extends { readonly envelope: { readonly stream: string; readonly seq: number } }>(
    change: (input: I) => (previous: O.Option<T>) => T
  ) =>
  (batch: ReadonlyArray<I>) =>
    Effect.forEach(
      batch,
      (input) => store.write({ stream: input.envelope.stream, seq: input.envelope.seq, update: change(input) }),
      { discard: true, concurrency: 1 }
    ).pipe(storageInBackground)
