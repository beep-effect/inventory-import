/**
 * The move to the act queue drops the old per-import waiting records.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import {
  legacyReviewQueueKeys,
  otherReviewQueues,
  pendingReviewActs,
  restoreReviewQueue,
  reviewQueueKey,
  saveReviewQueue,
  screenParts,
  tabHasReviewActs
} from "@inventory/catalog-web/Draft/ReviewActStorage.rules"
import { QueuedReviewAct } from "@inventory/catalog-web/Draft/values/QueuedReviewAct.value"
import { ActSaved, ActSent } from "@inventory/catalog-web/Draft/values/ReviewActEntry.value"
import { StoredReviewQueue } from "@inventory/catalog-web/Draft/values/StoredReviewQueue.value"
import { RequestId } from "@inventory/kernel/Ids"
import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"

it.effect(
  "restores each tab's queue status and original command id from its saved entry",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const onDisk =
      String.raw`[{"state":"sent","act":{"commandId":"0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61","command":` +
      String.raw`{"_tag":"DecideRow","importId":"0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60","row":"row-2","step":"one-row",` +
      String.raw`"sawGroup":0,"covered":false,"asItReads":false,"opening":1,"saw":3,"sawUndone":0,` +
      String.raw`"flags":"{\"stored\":\"replace\",\"edits\":{\"name\":\"keep\"}}","madeOn":2,"label":"Replace"}}}]`
    const saved = StoredReviewQueue.pipe(S.fromJsonString)

    const key = reviewQueueKey({
      organizationId: "prairie",
      memberId: "dana",
      importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60"),
      tab: "tab-1"
    })
    const restored = yield* restoreReviewQueue({
      key,
      storage: { keys: () => O.some([]), read: () => O.some(onDisk), remove: () => O.some(undefined) }
    })
    assertSome(restored, [
      ActSent.make({
        act: QueuedReviewAct.make({
          commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61"),
          command: DecideRow.Command.make({
            importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60"),
            row: RowId.make("row-2"),
            step: "one-row",
            sawGroup: 0,
            covered: false,
            asItReads: false,
            opening: 1,
            saw: 3,
            sawUndone: 0,
            flags: '{"edits":{"name":"keep"},"stored":"Replace"}',
            madeOn: 2,
            label: "Replace"
          })
        })
      })
    ])
    const writes: Array<readonly [string, string]> = []
    const removals: Array<string> = []
    const storage = {
      write: dual(2, (key: string, text: string): O.Option<void> => {
        writes.push([key, text])
        return O.some(undefined)
      }),
      remove: (key: string) => {
        removals.push(key)
        return O.some(undefined)
      }
    }
    const wrote = yield* saveReviewQueue({ key, queue: restored, storage })
    const rewritten = yield* S.encodeEffect(saved)(restored)
    expect(wrote).toBe(true)
    expect(writes).toEqual([[key, rewritten]])
    const reloaded = yield* restoreReviewQueue({
      key,
      storage: { ...storage, keys: () => O.some([]), read: () => O.some(rewritten) }
    })
    expect(reloaded).toEqual(restored)
    const removed = yield* saveReviewQueue({ key, queue: O.some([]), storage })
    expect(removed).toBe(true)
    expect(removals).toEqual([key])
  })
)

it("drops only obsolete waiting entries, including an older entry shared by all tabs", () => {
  const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")
  const scope = { organizationId: "org:prairie", memberId: "member%2" }
  const older = progressKey({ ...scope, screen: `import:${importId}:waiting` })
  const oldTab = progressKey({ ...scope, screen: `import:${importId}:waiting:tab-1` })
  const current = reviewQueueKey({ ...scope, importId, tab: "tab-1" })
  const progress = progressKey({ ...scope, screen: `import:${importId}` })
  const dismissed = progressKey({ ...scope, screen: `import:${importId}:takenBack` })
  const badId = progressKey({ ...scope, screen: "import:not-an-import:waiting:tab-1" })
  const otherNamespace = Str.replace("progress:", "elsewhere:")(oldTab)
  expect(legacyReviewQueueKeys([older, oldTab, current, progress, dismissed, badId, otherNamespace])).toEqual([
    older,
    oldTab
  ])
})

it.effect(
  "opening a new queue drops the old entry and opens empty without reading the old payload",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")
    const scope = { organizationId: "prairie", memberId: "dana", importId, tab: "tab-1" }
    const previous = progressKey({ ...scope, screen: `import:${importId}:waiting:${scope.tab}` })
    const read: Array<string> = []
    const erased: Array<string> = []
    const restored = yield* restoreReviewQueue({
      key: reviewQueueKey(scope),
      storage: {
        keys: () => O.some([previous]),
        read: (key) => {
          read.push(key)
          return O.none()
        },
        remove: (key) => {
          erased.push(key)
          return O.some(undefined)
        }
      }
    })
    expect(restored).toEqual(O.none())
    expect(read).toEqual([reviewQueueKey(scope)])
    expect(erased).toEqual([previous])
  })
)

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")
const otherImport = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62")
const scope = { organizationId: "prairie", memberId: "dana" }
const thisTab = "0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c63"
const secondTab = "0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c64"
const thirdTab = "0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c65"
const waitingQueue = `[{"state":"waiting","act":{"commandId":"0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61","command":{"_tag":"UndoGroup","importId":"${importId}","step":"one-group","undo":2,"opening":1,"seen":3}}}]`
const storageOf = (entries: ReadonlyArray<readonly [string, string]>) => ({
  keys: () => O.some(A.map(entries, ([key]) => key)),
  read: (key: string) =>
    O.map(
      A.findFirst(entries, ([at]) => at === key),
      ([, text]) => text
    )
})

it.effect.each([4, 0])(
  "stores a saved act as a sent one with its change %i, which a page of an older build reads and sends again in vain",
  Effect.fnUntraced(function* (change): Effect.fn.Return<void, S.SchemaError> {
    const key = reviewQueueKey({ ...scope, importId, tab: thisTab })
    const command = UndoGroup.Command.make({ importId, step: "one-group", undo: 2, opening: 1, seen: 3 })
    const commandId = RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61")
    const queue = [ActSaved.make({ act: QueuedReviewAct.make({ commandId, command }), change })]
    const written: Array<string> = []
    const storage = {
      write: dual(2, (_key: string, text: string): O.Option<void> => {
        written.push(text)
        return O.some(undefined)
      }),
      remove: () => O.some(undefined)
    }
    yield* saveReviewQueue({ key, queue: O.some(queue), storage })
    const text = A.join(written, "")
    // Breaks when the state is written by its own name: an older page would drop every act of the queue for it.
    expect(text).toContain('"state":"Sent"')
    expect(text).toContain(`"change":${change}`)
    // Breaks when the change is not read back: the page after a reload would send the act again.
    const restored = yield* restoreReviewQueue({ key, storage: { ...storageOf([[key, text]]), ...storage } })
    expect(restored).toEqual(O.some(queue))
    // Breaks when a saved act counts among those a person would lose with the tab.
    expect(pendingReviewActs(text)).toEqual(O.some([]))
    expect(tabHasReviewActs({ tab: thisTab, storage: storageOf([[key, text]]) })).toBe(false)
  })
)

it("says a tab has review acts only for its own non-empty queue of an import", () => {
  const own = reviewQueueKey({ ...scope, importId, tab: thisTab })
  const other = reviewQueueKey({ ...scope, importId, tab: secondTab })
  expect(tabHasReviewActs({ tab: thisTab, storage: storageOf([[own, waitingQueue]]) })).toBe(true)
  expect(tabHasReviewActs({ tab: thisTab, storage: storageOf([[own, "[]"]]) })).toBe(false)
  expect(tabHasReviewActs({ tab: thisTab, storage: storageOf([[other, waitingQueue]]) })).toBe(false)
  expect(
    tabHasReviewActs({
      tab: thisTab,
      storage: storageOf([[Str.replace("progress:", "elsewhere:")(own), waitingQueue]])
    })
  ).toBe(false)
  const notAnImport = progressKey({ ...scope, screen: `import:not-an-import:acts:${thisTab}` })
  expect(tabHasReviewActs({ tab: thisTab, storage: storageOf([[notAnImport, waitingQueue]]) })).toBe(false)
  expect(tabHasReviewActs({ tab: thisTab, storage: { keys: () => O.none(), read: () => O.none() } })).toBe(false)
})

it("adopts only the same import's queues of other tabs whose ids are request ids", () => {
  const key = reviewQueueKey({ ...scope, importId, tab: thisTab })
  const second = reviewQueueKey({ ...scope, importId, tab: secondTab })
  const third = reviewQueueKey({ ...scope, importId, tab: thirdTab })
  const notARequest = reviewQueueKey({ ...scope, importId, tab: "tab-x" })
  const elsewhere = reviewQueueKey({ ...scope, importId: otherImport, tab: secondTab })
  const storage = storageOf(A.map([key, second, notARequest, third, elsewhere], (at) => [at, waitingQueue] as const))
  expect(otherReviewQueues({ key, tab: thisTab, storage })).toEqual([
    { tab: secondTab, key: second },
    { tab: thirdTab, key: third }
  ])
})

it("reads back the parts of a key's screen as they were before the key escaped them", () => {
  const scope = { organizationId: "org:1%", memberId: "member%3A2" }
  // A part with the escape character in it, and one that reads like an escape, come back as they were written.
  assertSome(screenParts(progressKey({ ...scope, screen: "import:ab%c:waiting:t%3A1" })), [
    "import",
    "ab%c",
    "waiting",
    "t%3A1"
  ])
  assertNone(screenParts("progress:v2:o:m:import"))
})
