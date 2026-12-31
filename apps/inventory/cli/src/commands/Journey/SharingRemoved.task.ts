/**
 * A colleague removes a shared import. The offline copy is the only one left, so the page keeps it and signing out asks
 * before it goes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Scope from "effect/Scope"

import type { Page } from "playwright-core"

import { importRemoved } from "../../../../src/web/Offline/SharedWords.data.ts"
import { shownDialog } from "./Evidence.task.ts"
import type { JourneyFailed, StepThrew } from "./Journey.errors.ts"
import { privateCounts } from "./OfflineAccess.task.ts"
import { ensure } from "./OfflineProbe.task.ts"
import { press, screen, visible } from "./OfflineScreens.task.ts"
import { step } from "./Sample.task.ts"
import type { SharingStand } from "./SharingScreens.task.ts"
import { anotherTab, people, readsQuantity, sharedDraft } from "./SharingScreens.task.ts"
import { fileShows } from "./SharingStore.task.ts"

type Failure = JourneyFailed | StepThrew

const fileName = "removed-online.csv"
const leave = "Sign out of all accounts on this browser"

const removedBy = (stand: SharingStand) =>
  Effect.fnUntraced(function* (dana: Page): Effect.fn.Return<void, Failure> {
    yield* step(() => dana.goto(stand.run.origin + "/import"))
    yield* step(() =>
      dana
        .getByRole("button", { name: new RegExp(`^Remove.*${fileName}`) })
        .first()
        .click()
    )
    yield* step(() =>
      dana
        .getByRole("alertdialog")
        .getByRole("button", { name: /^Remove/ })
        .click()
    )
    yield* fileShows(stand.store)({
      fileName,
      what: "An import a colleague removed",
      enough: ({ drafts }) => A.isReadonlyArrayEmpty(drafts)
    })
  })

const asked = Effect.fnUntraced(function* (page: Page): Effect.fn.Return<void, StepThrew> {
  yield* press(page)(people.marcus + ". Settings, theme and sign out")
  yield* step(() => page.getByRole("menuitem", { name: leave, exact: true }).click())
  yield* visible(page)("Sign out and discard unsaved work?")
  yield* visible(page)("1 file not uploaded")
  yield* shownDialog(page)
})

/**
 * Remove a shared import online. Its offline copy stays readable, and only a confirmed sign-out deletes it.
 *
 * @category programs
 */
export const removedImport = (stand: SharingStand) =>
  Effect.fn("journey.sharing.removedImport")(function* (
    dana: Page
  ): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
    const { run } = stand
    const { session } = yield* sharedDraft(stand)({ member: people.marcus, name: "60-removed", fileName })
    const { page, context } = session
    yield* removedBy(stand)(dana)
    // Nobody touches the offline page. It learns of the removal by asking.
    yield* visible(page)(importRemoved)
    yield* readsQuantity(page)({ sku: "SHH-9574", value: "3846" })
    yield* screen(run)(page)("61-removed")
    const site = yield* anotherTab(stand)(context)
    yield* step(() => site.goto(run.origin))
    yield* asked(site)
    yield* screen(run)(site)("62-sign-out-asks")
    yield* press(site)("Stay signed in")
    yield* step(() => page.reload())
    yield* visible(page)(importRemoved)
    yield* readsQuantity(page)({ sku: "SHH-9574", value: "3846" })
    yield* asked(site)
    yield* step(() => site.getByRole("alertdialog").getByRole("button", { name: leave, exact: true }).click())
    yield* step(() => site.getByRole("heading", { name: "Sign in", exact: true }).waitFor())
    const left = yield* privateCounts(site)
    yield* ensure("Signing out left the copy of a removed import on this device.")(
      left.files === 0 && left.databases === 0 && left.enrolled === 0
    )
    yield* session.close
  })
