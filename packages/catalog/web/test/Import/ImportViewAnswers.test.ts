/**
 * Suggestions update the current view without replacing decisions saved while the request is out.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { vi } from "vitest"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { OpenImports, PastImportList } from "@inventory/catalog-contract/Import/Import.read"
import { PressPicture } from "@inventory/catalog-contract/Import/Press.payload"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { importViewOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { openImports, pastImports, reopenImport, takeBackImport } from "@inventory/catalog-web/Import/Imports.atoms"
import { putView } from "@inventory/catalog-web/Import/Imports.runtime"
import { itemsPage } from "@inventory/catalog-web/Items/Items.atoms"
import { settle } from "@inventory/client/TestWorld"

import {
  importId,
  itemsModelStart,
  itemsModelWith,
  registryOnTestClock,
  registryStart,
  viewAt
} from "../support/catalog.ts"

vi.hoisted(() => {
  Object.assign(globalThis, {
    window: Object.assign(new EventTarget(), {
      location: { pathname: "/items", search: "" },
      history: { replaceState: () => undefined }
    })
  })
})

it.effect(
  "an answer never replaces a view of a later change, whatever the revision says",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const registry = yield* registryOnTestClock({
      ...registryStart,
      endpoints: { imports: { get: () => Effect.succeed(viewAt({ change: 1, revision: 3 })) } }
    })
    const read = importViewOf(importId)
    registry.mount(read)
    yield* settle
    // A colleague's decision moves the change and leaves the revision where it was.
    const held = viewAt({ change: 8, revision: 3 })
    registry.set(read, held)
    putView({ registry, view: viewAt({ change: 5, revision: 3 }) })
    expect(read.peek(registry)).toEqual(O.some(held))
    const later = viewAt({ change: 9, revision: 3 })
    putView({ registry, view: later })
    expect(read.peek(registry)).toEqual(O.some(later))
  })
)

it.effect(
  "a Result refresh waits for this import's take-back before it asks the server to recover a cut-off write",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const pressed = viewAt({
      revision: 10,
      status: "Imported",
      press: O.some(PressPicture.make({ seen: 4, shown: "" }))
    })
    const after = viewAt({ revision: 11, status: "TakenBack" })
    const answer = yield* Deferred.make<ImportView>()
    const interrupted = yield* Deferred.make<ImportView>()
    let reads = 0
    const model = yield* itemsModelWith(itemsModelStart)
    const registry = yield* registryOnTestClock({
      ...registryStart,
      endpoints: {
        imports: {
          get: () =>
            Effect.sync(() => {
              reads += 1
              return reads === 1 ? pressed : after
            }),
          takeBack: () => Deferred.await(reads === 1 ? answer : interrupted)
        }
      },
      model: O.some(model),
      watchedOn: O.some(model)
    })
    const read = importViewOf(importId)
    registry.mount(read)
    registry.mount(takeBackImport)
    yield* settle
    expect(reads).toBe(1)
    registry.set(takeBackImport, pressed)
    yield* settle
    // The live status can advance before the request writes D1. The timer and window focus both refresh this read.
    registry.refresh(read)
    yield* settle
    expect(registry.get(takeBackImport).waiting).toBe(true)
    expect(reads).toBe(1)
    yield* Deferred.succeed(answer, after)
    yield* settle
    expect(reads).toBeGreaterThan(1)
    expect(AsyncResult.value(registry.get(read))).toEqual(O.some(after))
    // Even an interrupted request must release a waiting read so the server can recover it.
    const before = reads
    registry.set(takeBackImport, pressed)
    yield* settle
    registry.refresh(read)
    yield* settle
    expect(reads).toBe(before)
    yield* Deferred.interrupt(interrupted)
    yield* settle
    expect(reads).toBeGreaterThan(before)
  })
)

it.effect(
  "takes back the import as the Result step last read it and refreshes Items after the answer",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    // The press names the import's last change the Result step had received (`seen`, from the view's `press`).
    const pressed = viewAt({
      revision: 10,
      status: "Imported",
      press: O.some(PressPicture.make({ seen: 4, shown: "" }))
    })
    const after = viewAt({ revision: 11, status: "TakenBack" })
    const answer = yield* Deferred.make<ImportView>()
    const writes: Array<{ readonly id: typeof importId; readonly seen: number; readonly keptAlive: boolean }> = []
    let reads = 0
    // The catalog's model answers the Items page. Nothing follows the count of finished take-backs in this test, so
    // each read here is one the answer itself asked for.
    const model = yield* itemsModelWith({
      ...itemsModelStart,
      page: () =>
        Effect.sync(() => {
          reads += 1
          return ItemPage.make({ data: [], pageCount: 0, total: 0 })
        })
    })
    const registry = yield* registryOnTestClock({
      ...registryStart,
      endpoints: {
        imports: {
          get: () => Effect.succeed(pressed),
          // The request goes as the browser keeps it when the page is left (`keepalive`): a person who leaves right
          // after pressing still has the import taken back.
          takeBack: ({ params, payload }) =>
            FetchHttpClient.RequestInit.pipe(
              Effect.serviceOption,
              Effect.flatMap((init) => {
                writes.push({
                  id: params.id,
                  seen: payload.seen,
                  keptAlive: O.exists(init, (asked) => asked.keepalive === true)
                })
                return Deferred.await(answer)
              })
            )
        }
      },
      model: O.some(model),
      watchedOn: O.some(model)
    })
    const read = importViewOf(importId)
    registry.mount(read)
    registry.mount(itemsPage)
    registry.mount(takeBackImport)
    yield* settle
    expect(reads).toBe(1)
    registry.set(takeBackImport, pressed)
    yield* settle
    expect(writes).toEqual([{ id: importId, seen: 4, keptAlive: true }])
    expect(AsyncResult.value(registry.get(read))).toEqual(O.some(pressed))
    expect(registry.get(takeBackImport).waiting).toBe(true)
    expect(reads).toBe(1)
    yield* Deferred.succeed(answer, after)
    yield* settle
    expect(AsyncResult.value(registry.get(read))).toEqual(O.some(after))
    expect(registry.get(takeBackImport).waiting).toBe(false)
    expect(reads).toBe(2)
  })
)

it.effect(
  "keeps the confirmed view until reopening answers and then refreshes both import lists",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const confirmed = viewAt({ revision: 10, status: "Imported" })
    const reopened = viewAt({
      revision: 11,
      status: "Open",
      decisions: { "row-1": RowDecision.fromFlags({ out: true }) }
    })
    const answer = yield* Deferred.make<ImportView>()
    const asked: Array<{ readonly id: typeof importId; readonly keptAlive: boolean }> = []
    let openReads = 0
    let pastReads = 0
    // The catalog's model answers the confirmed imports; the first screen's open imports are still the endpoint's.
    const model = yield* itemsModelWith({
      ...itemsModelStart,
      past: () =>
        Effect.sync(() => {
          pastReads += 1
          return PastImportList.make({ imports: [], older: 0 })
        })
    })
    const registry = yield* registryOnTestClock({
      ...registryStart,
      endpoints: {
        imports: {
          get: () => Effect.succeed(confirmed),
          open: () =>
            Effect.sync(() => {
              openReads += 1
              return OpenImports.make({ views: [], older: 0 })
            }),
          // Sent as the browser keeps it when the page is left (`keepalive`), like the take-back.
          reopen: ({ params }) =>
            FetchHttpClient.RequestInit.pipe(
              Effect.serviceOption,
              Effect.flatMap((init) => {
                asked.push({ id: params.id, keptAlive: O.exists(init, (given) => given.keepalive === true) })
                return Deferred.await(answer)
              })
            )
        }
      },
      model: O.some(model)
    })
    const read = importViewOf(importId)
    registry.mount(read)
    registry.mount(openImports)
    registry.mount(pastImports)
    registry.mount(reopenImport)
    yield* settle
    registry.set(reopenImport, importId)
    yield* settle
    expect(asked).toEqual([{ id: importId, keptAlive: true }])
    expect(registry.get(reopenImport).waiting).toBe(true)
    expect(AsyncResult.value(registry.get(read))).toEqual(O.some(confirmed))
    expect([openReads, pastReads]).toEqual([1, 1])
    yield* Deferred.succeed(answer, reopened)
    yield* settle
    expect(AsyncResult.value(registry.get(read))).toEqual(O.some(reopened))
    expect([openReads, pastReads]).toEqual([2, 2])
  })
)
