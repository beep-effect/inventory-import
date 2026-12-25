/**
 * What the Review step does about a confirm it did not press, as after a reload during the write: an import whose
 * status says it is confirmed is read again, so the page moves on to its Result, and one still open is left alone.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import type * as Cause from "effect/Cause"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import { importViewOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { followConfirmedOf } from "@inventory/catalog-web/Review/ConfirmFollowed.atoms"
import { settle } from "@inventory/client/TestWorld"

import { emptyTable, importNo, registryOnTestClock, registryStart, viewAt } from "../support/catalog.ts"
import { modelWorld } from "../support/modelWorld.ts"
import { memberOf, memberStart } from "../support/session.ts"

type MemberClient = Context.Service.Shape<typeof CatalogMemberApi.Client>

/** The status of an import as the model holds it once a confirm of its one row was taken. */
const confirmed = (state: ImportState.State | null): ImportState.State | null =>
  ImportState.guards.Open(state)
    ? ImportState.Imported.make(
        Struct.assign(state, { status: "Imported" as const, created: 1, updated: 0, already: 0, notImported: 0 })
      )
    : state

/** The review of one import whose status reads as `status` makes it: its first read is open, the later ones confirmed. */
const review = Effect.fnUntraced(function* (input: {
  readonly n: number
  readonly status: (state: ImportState.State | null) => ImportState.State | null
}): Effect.fn.Return<
  { readonly reads: number; readonly shown: O.Option<string> },
  Cause.NoSuchElementError,
  Scope.Scope
> {
  const id = importNo(input.n)
  const owner = yield* Effect.fromOption(memberOf({ ...memberStart, id: "mem_dana", account: "mem_dana" }))
  const world = yield* modelWorld({ importId: id, table: emptyTable, owner, members: [owner] })
  const member = yield* world.memberAs(owner)
  const watch: MemberClient["ImportStatus"]["watch"] = (...asked) =>
    member.ImportStatus.watch(...asked).pipe(
      Stream.map((snapshot) => Struct.assign(snapshot, { state: input.status(snapshot.state) }))
    )
  const client: MemberClient = { ...member, ImportStatus: { ...member.ImportStatus, watch } }
  const reads = MutableRef.make(0)
  const registry = yield* registryOnTestClock({
    ...registryStart,
    model: O.some(client),
    watchedOn: O.some(client),
    endpoints: {
      imports: {
        get: () =>
          Effect.sync(() =>
            MutableRef.updateAndGet(reads, Num.increment) === 1
              ? viewAt({ id, revision: 1 })
              : viewAt({ id, revision: 1, status: "Imported" })
          )
      }
    }
  })
  registry.mount(importViewOf(id))
  yield* settle
  registry.mount(followConfirmedOf(id))
  yield* settle
  yield* settle
  const shown = registry.get(importViewOf(id)).pipe(
    AsyncResult.value,
    O.map((view) => view.status)
  )
  return { reads: MutableRef.get(reads), shown }
})

describe("a confirm the Review step did not press", () => {
  it.effect(
    "takes the page to the import as confirmed, read again once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const page = yield* review({ n: 71, status: confirmed })
      expect(page).toEqual({ reads: 2, shown: O.some("Imported") })
    })
  )

  it.effect(
    "is not made of an import that is still open: it stays in review and is not read again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError, Scope.Scope> {
      const page = yield* review({ n: 72, status: (state) => state })
      expect(page).toEqual({ reads: 1, shown: O.some("Open") })
    })
  )
})
