/**
 * What becomes of a large first save whose tab closes before the database wrote it, alone and beside a second tab.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Scope from "effect/Scope"

import type { Page } from "playwright-core"

import { chooseNote } from "../../../../src/web/Offline/SharedWords.data.ts"
import { ensure, interruptNext } from "./OfflineProbe.task.ts"
import { cold, savedChoices, screen, selectFile, visible } from "./OfflineScreens.task.ts"
import type { MadeFile } from "./ReadinessFiles.task.ts"
import { madeCsv } from "./ReadinessFiles.task.ts"
import type { Failure, ReadinessStand, Reading } from "./ReadinessStand.task.ts"
import type { SavedDraft } from "./ReadinessStand.task.ts"
import { alone, isSaved, openedCold, preparedFor, saveFile, unchanged, wholeDraft } from "./ReadinessStand.task.ts"
import { step, stepLimit } from "./Sample.task.ts"
import { anotherTab, opened } from "./SharingScreens.task.ts"

/** Waits until the database of this tab was about to write a save that {@link interruptNext} holds back. */
const heldBack = (page: Page) =>
  step(() => page.waitForFunction(() => window.csvObservations.stopped, undefined, { timeout: 2 * stepLimit })).pipe(
    Effect.asVoid
  )

const largeFile = (stand: ReadinessStand) => (name: string) => madeCsv(stand.run)({ name, rows: 3000, full: true })

/** The whole draft of `file`, on which nobody has made a choice. */
const untouched = (page: Page) =>
  Effect.fnUntraced(function* (file: MadeFile): Effect.fn.Return<SavedDraft, Failure> {
    const saved = yield* wholeDraft(page)(file)
    const { record } = saved
    yield* ensure("The first save of a file came with a choice nobody made.")(
      record.revision === 0 && A.isReadonlyArrayEmpty(record.pending)
    )
    return saved
  })

/**
 * Close the only tab while it saves a large file for the first time, and open the browser again.
 *
 * @category programs
 */
export const closedWhileSaving = Effect.fn("journey.readiness.closedWhileSaving")(function* (
  shared: ReadinessStand
): Effect.fn.Return<Reading, Failure, FileSystem.FileSystem | Scope.Scope> {
  const stand = alone(shared)
  const file = yield* largeFile(stand)("closed-while-saving.csv")
  const profile = yield* preparedFor(stand)("14-closed")
  const { close, page, ...first } = yield* opened(stand)({ profile, offline: true })
  yield* cold({ close, page, ...first })(chooseNote)
  yield* interruptNext(page)
  yield* selectFile(page)(file.path)
  yield* heldBack(page)
  const early = yield* step(() => page.getByText("Saved on this device").count())
  yield* ensure("The page called a file saved that its database had not written.")(early === 0)
  yield* close
  const begun = yield* Clock.currentTimeMillis
  const again = yield* openedCold(stand)({ profile, words: "Review " + file.name })
  yield* isSaved(again.page)
  const recoveredMs = (yield* Clock.currentTimeMillis) - begun
  yield* untouched(again.page)(file)
  yield* screen(stand.run)(again.page)("14-saved-after-closing")
  yield* again.close
  return { bytes: file.bytes, rows: file.rows, recoveredMs }
})

const refusedWords = /were not saved on this device|was not kept on this device|Choose (it|the file) again/

/**
 * Close the tab that holds the database while it saves the large file a second tab chose. The second tab ends with
 * the whole draft, or with none and the words for it.
 *
 * @category programs
 */
export const ownerChanged = Effect.fn("journey.readiness.ownerChanged")(function* (
  shared: ReadinessStand
): Effect.fn.Return<Reading, Failure, FileSystem.FileSystem | Scope.Scope> {
  const stand = alone(shared)
  const file = yield* largeFile(stand)("owner-changed.csv")
  const profile = yield* preparedFor(stand)("15-owner")
  const session = yield* opened(stand)({ profile, offline: true })
  yield* cold(session)(chooseNote)
  const page = yield* anotherTab(stand)(session.context)
  yield* step(() => page.goto(stand.run.origin + "/offline-import/"))
  yield* visible(page)(chooseNote)
  yield* interruptNext(session.page)
  yield* selectFile(page)(file.path)
  yield* heldBack(session.page)
  yield* step(() => session.page.close())
  const saved = page.getByText(savedChoices(0))
  yield* step(() =>
    saved
      .or(page.getByText(refusedWords))
      .first()
      .waitFor({ timeout: 2 * stepLimit })
  )
  const whole = (yield* step(() => saved.count())) > 0
  yield* screen(stand.run)(page)("15-owner-changed")
  if (!whole) yield* saveFile(page)(file)
  const draft = yield* untouched(page)(file)
  yield* session.close
  const again = yield* openedCold(stand)({ profile, words: savedChoices(0) })
  yield* unchanged(again.page)(draft)
  yield* again.close
  return { bytes: file.bytes, rows: file.rows, savedByNextOwner: whole }
})
