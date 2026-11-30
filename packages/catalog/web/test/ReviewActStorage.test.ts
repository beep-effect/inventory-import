/**
 * The move to the act queue drops the old per-import waiting records.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { progressKey } from "@inventory/review/SavedProgress"

import {
  StoredReviewQueue,
  legacyReviewQueueKeys,
  restoreReviewQueue,
  reviewQueueKey,
  saveReviewQueue
} from "../src/internal/reviewActStorage.ts"

it.effect(
  "restores each tab's queue status and original command id from its saved entry",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const onDisk = `[{"state":"sent","act":{"commandId":"0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61","command":{"_tag":"UndoGroup","importId":"0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60","step":"one-group","undo":2,"opening":1,"seen":3}}}]`
    const saved = StoredReviewQueue.pipe(S.fromJsonString)
    const restored = yield* S.decodeEffect(saved)(onDisk)
    expect(O.isSome(restored)).toBe(true)
    const key = reviewQueueKey({
      organizationId: "prairie",
      memberId: "dana",
      importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60"),
      tab: "tab-1"
    })
    const writes: Array<readonly [string, string]> = []
    const removals: Array<string> = []
    const storage = {
      write: (key: string, text: string) => {
        writes.push([key, text])
        return O.some(undefined)
      },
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
    expect(rewritten).toContain("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61")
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
