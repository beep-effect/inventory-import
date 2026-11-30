/**
 * Catalog live reads for plain Vite, whose in-memory Worker cannot push WebSocket updates across requests.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"
import * as Stream from "effect/Stream"

import * as Read from "@alchemy.run/domain/Read"

import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"

type CatalogClient = Context.Service.Shape<typeof CatalogMemberApi.Client>
type Entry = { readonly envelope: { readonly seq: number } }
type Page<A> = { readonly entries: ReadonlyArray<A>; readonly cursor: number | null }

const interval = "500 millis"

/** Drain history before signaling CaughtUp, then ask only for entries after the last delivered cursor. */
const followHistory = <A extends Entry, E>(input: {
  readonly after: O.Option<number>
  readonly page: (after: number) => Effect.Effect<Page<A>, E>
}): Stream.Stream<A | Read.CaughtUp, E> =>
  Stream.paginate(
    { after: O.match(input.after, { onNone: () => 0, onSome: (after) => after }), caughtUp: false, delay: false },
    ({ after, caughtUp, delay }) =>
      Effect.map(delay ? Effect.delay(input.page(after), interval) : input.page(after), ({ entries, cursor }) => {
        const nextPage = O.fromNullOr(cursor)
        const next = O.match(
          O.orElse(nextPage, () => O.map(A.last(entries), (entry) => entry.envelope.seq)),
          {
            onNone: () => after,
            onSome: (seq) => seq
          }
        )
        const atEnd = O.isNone(nextPage)
        const marker = atEnd && !caughtUp ? [Read.CaughtUp.make({ cursor: next })] : []
        return [[...entries, ...marker], O.some({ after: next, caughtUp: caughtUp || atEnd, delay: atEnd })] as const
      })
  )

/** Give a plain-Vite tab the live-read interface using the member API's finite, authenticated HTTP reads. */
export const catalogViteReads = (client: CatalogClient): CatalogClient => ({
  ...client,
  ImportStatus: {
    ...client.ImportStatus,
    watch: (key, options) =>
      Stream.fromEffectSchedule(
        client.ImportStatus.snapshot(key, { ...options, atLeast: [] }).pipe(
          Effect.catchTag("ConsistencyTimeout", Effect.die)
        ),
        Schedule.spaced(interval)
      ).pipe(Stream.changesWith((before, after) => before.cursor === after.cursor)),
    events: (key, options) =>
      followHistory({
        after: O.fromUndefinedOr(options?.after),
        page: (after) =>
          client.ImportStatus.list(key, { ...options, after, atLeast: [] }).pipe(
            Effect.catchTag("ConsistencyTimeout", Effect.die)
          )
      })
  },
  ImportActs: {
    ...client.ImportActs,
    watch: (key, options) =>
      Stream.fromEffectSchedule(
        client.ImportActs.peek(key, { ...options, atLeast: [] }).pipe(
          Effect.catchTag("ConsistencyTimeout", Effect.die),
          Effect.map((state) => ({
            state,
            cursor: O.match(O.fromNullOr(state), { onNone: () => 0, onSome: (entry) => entry.envelope.seq })
          }))
        ),
        Schedule.spaced(interval)
      ).pipe(Stream.changesWith((before, after) => before.cursor === after.cursor)),
    events: (key, options) =>
      followHistory({
        after: O.fromUndefinedOr(options?.after),
        page: (after) =>
          client.ImportActs.list(key, { ...options, after, atLeast: [] }).pipe(
            Effect.catchTag("ConsistencyTimeout", Effect.die)
          )
      })
  }
})
