/**
 * Two tabs hold the copy of a confirmed import. One lets it go while the other still takes a change. The change stays,
 * and is listed as too late once the browser is online.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { Page } from "playwright-core"

import { copyGoneNote, deliveryWords } from "../../../../src/web/Offline/SharedWords.data.ts"
import type { JourneyFailed, StepThrew } from "./Journey.errors.ts"
import { ensure } from "./OfflineProbe.task.ts"
import { press, screen, visible } from "./OfflineScreens.task.ts"
import { step } from "./Sample.task.ts"
import { imported, openReview, takenBack } from "./SharingColleague.task.ts"
import type { SharingStand } from "./SharingScreens.task.ts"
import { anotherTab, choiceSays, people, readsQuantity, sharedDraft, typeQuantity } from "./SharingScreens.task.ts"
import { sharedFile } from "./SharingStore.task.ts"

type Failure = JourneyFailed | StepThrew

declare global {
  interface Window {
    /** What a drill holds back inside one tab. */
    sharingHeld?: { count: number; release: () => void }
  }
}

const fileName = "two-tabs.csv"

/** Hold the tab's request to let the copy go, after the browser's index was marked and before the draft goes. */
const holdLettingGo = (page: Page) =>
  step(() =>
    page.addInitScript(() => {
      if (location.pathname !== "/offline-import/") return
      const post = BroadcastChannel.prototype.postMessage
      const waiting: Array<() => void> = []
      const held = {
        count: 0,
        release: () => {
          BroadcastChannel.prototype.postMessage = post
          for (const send of waiting) send()
        }
      }
      window.sharingHeld = held
      BroadcastChannel.prototype.postMessage = function (message: any) {
        if (message?.command?._tag !== "LetGo") return post.call(this, message)
        held.count++
        waiting.push(() => post.call(this, message))
      }
    })
  )

/** Keep what other tabs write in the browser's index from this one, as a tab that has not run yet since. */
const holdNews = (page: Page) =>
  step(() =>
    page.addInitScript(() => {
      if (location.pathname !== "/offline-import/") return
      const waiting: Array<StorageEvent> = []
      const held = {
        count: 0,
        release: () => {
          window.removeEventListener("storage", hold, true)
          for (const { key, oldValue, newValue } of waiting)
            window.dispatchEvent(new StorageEvent("storage", { key, oldValue, newValue, storageArea: localStorage }))
        }
      }
      const hold = (event: StorageEvent) => {
        event.stopImmediatePropagation()
        held.count++
        waiting.push(event)
      }
      window.sharingHeld = held
      window.addEventListener("storage", hold, true)
    })
  )

const met = (page: Page) =>
  step(() => page.waitForFunction(() => window.sharingHeld !== undefined && window.sharingHeld.count > 0))

const released = (page: Page) => step(() => page.evaluate(() => window.sharingHeld?.release()))

/**
 * Change a row in one tab after another tab marked the copy to go. The copy must stay, with the change in it.
 *
 * @category programs
 */
export const twoTabs = (stand: SharingStand) =>
  Effect.fn("journey.sharing.twoTabs")(function* (
    dana: Page
  ): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
    const { run, store } = stand
    const { session, address } = yield* sharedDraft(stand)({ member: people.marcus, name: "50-tabs", fileName })
    const { page, context } = session
    const site = `${run.origin}/offline-import/`
    // A page opened without a network sends nothing, so the choice made there is still waiting and never uncertain.
    yield* step(() => context.setOffline(true))
    yield* step(() => page.goto(site))
    yield* typeQuantity(page)({ sku: "GZN-1338", value: "290" })
    yield* choiceSays(page)({ choice: "Quantity on hand, row 3: 290", word: deliveryWords.Unsent.word })
    yield* visible(page)("Saved on this device · 1 choice without an answer from the import")
    // A page that only navigates away can still hear that the network is back, and would begin a check it never ends.
    yield* step(() => page.close())
    yield* openReview(dana)({ address, fileName })
    yield* imported(stand)(dana)({ fileName, button: "Import 25 items", parts: "Imported 25" })
    yield* session.reconnect
    const online = yield* anotherTab(stand)(context)
    yield* step(() => online.goto(Str.replace("step=review", "step=result")(address)))
    yield* visible(online)("Imported " + fileName)
    yield* step(() => context.setOffline(true))
    const first = yield* anotherTab(stand)(context)
    const second = yield* anotherTab(stand)(context)
    yield* holdLettingGo(first)
    yield* holdNews(second)
    yield* step(() => first.goto(site))
    yield* readsQuantity(first)({ sku: "GZN-1338", value: "290" })
    yield* step(() => second.goto(site))
    yield* readsQuantity(second)({ sku: "GZN-1338", value: "290" })
    // The waiting choice goes, so the Result this browser shows lacks nothing and the first tab lets the copy go.
    yield* press(first)("Undo")
    yield* met(first)
    const choice = "Quantity on hand, row 5: 1000"
    yield* typeQuantity(second)({ sku: "ZMQ-7740", value: "1000" })
    yield* choiceSays(second)({ choice, word: deliveryWords.Unsent.word })
    yield* released(first)
    // The first tab takes no press until its request was answered.
    yield* step(() => first.getByRole("button", { name: "Undo", exact: true, disabled: false }).waitFor())
    yield* choiceSays(first)({ choice, word: deliveryWords.Unsent.word })
    yield* readsQuantity(first)({ sku: "ZMQ-7740", value: "1000" })
    yield* screen(run)(first)("51-kept")
    yield* released(second)
    yield* readsQuantity(second)({ sku: "ZMQ-7740", value: "1000" })
    yield* step(() => first.close())
    yield* session.reconnect
    yield* visible(second)("This import lacks 1 choice or undo made on this device:")
    yield* screen(run)(second)("52-too-late")
    yield* visible(second)(copyGoneNote)
    const file = yield* sharedFile(store)(fileName)
    yield* ensure("A choice made after the Confirm reached the import.")(file.edits === 1 && file.items === 25)
    yield* session.close
    yield* takenBack(stand)(dana)(fileName)
  })
