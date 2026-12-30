/**
 * What a colleague, or the member online, does in the Review of an import that was shared from an offline page.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import type { Page } from "playwright-core"

import type { JourneyFailed, StepThrew } from "./Journey.errors.ts"
import { ensure } from "./OfflineProbe.task.ts"
import { press, visible } from "./OfflineScreens.task.ts"
import { step } from "./Sample.task.ts"
import type { SharingStand } from "./SharingScreens.task.ts"
import { fileShows } from "./SharingStore.task.ts"

type Failure = JourneyFailed | StepThrew

/** An import as a browser opens it. */
interface Opened {
  readonly address: string
  readonly fileName: string
}

/**
 * Open the online Review of an import.
 *
 * @category programs
 */
export const openReview = (page: Page) =>
  Effect.fnUntraced(function* ({ address, fileName }: Opened): Effect.fn.Return<void, StepThrew> {
    yield* step(() => page.goto(address))
    yield* visible(page)("Review " + fileName)
  })

const rowPress = (page: Page) => (input: { readonly verb: "Leave out" | "Put back"; readonly name: string }) =>
  step(() =>
    page
      .getByRole("button", { name: new RegExp(`^${input.verb}\\s+${input.name}`) })
      .first()
      .click()
  )

/**
 * Press Leave out on a row of the import, by the name of its item.
 *
 * @category programs
 */
export const leaveOut = (page: Page) => (name: string) => rowPress(page)({ verb: "Leave out", name })

/**
 * Put a left-out row back, by the name of its item.
 *
 * @category programs
 */
export const putBack = (page: Page) =>
  Effect.fnUntraced(function* (name: string): Effect.fn.Return<void, StepThrew> {
    yield* step(() =>
      page
        .getByRole("button", { name: /^Left out/ })
        .first()
        .click()
    )
    yield* rowPress(page)({ verb: "Put back", name })
  })

/**
 * Press Import while choices of this device are unsettled. The page must say why nothing was imported, and must have
 * sent no Confirm.
 *
 * @category programs
 */
export const importRefused = (stand: SharingStand) => (page: Page) =>
  Effect.fnUntraced(function* (input: {
    readonly button: string
    readonly choices: string
    readonly settle: "it" | "them"
  }): Effect.fn.Return<void, Failure> {
    const { button, choices, settle } = input
    const before = yield* stand.confirms
    yield* visible(page)(`This import may still lack ${choices} made on this device`)
    yield* press(page)(button)
    yield* visible(page)(
      `Nothing was imported. ${choices} you made on this device may not be in this import yet. ` +
        `Settle ${settle} in the offline workspace, then press Import again.`
    )
    yield* ensure("A Confirm was sent while a choice of this device was unsettled.")(before === (yield* stand.confirms))
  })

/**
 * Wait until the online Review keeps no decision that the site has not answered. It saves each one in the browser until
 * then, and sends it again when the import is next opened.
 *
 * @category programs
 */
export const decisionsAnswered = (page: Page) =>
  step(() =>
    page.waitForFunction(() => {
      for (let at = 0; at < localStorage.length; at++)
        if (/^progress:.*acts/.test(localStorage.key(at) ?? "")) return false
      return true
    })
  ).pipe(Effect.asVoid)

/**
 * Press Import and wait for the Result. One press must send one Confirm.
 *
 * @category programs
 */
export const imported = (stand: SharingStand) => (page: Page) =>
  Effect.fnUntraced(function* (input: {
    readonly fileName: string
    readonly button: string
    /** The parts of the Result that add up to the 25 rows of the file. */
    readonly parts: string
  }): Effect.fn.Return<void, Failure> {
    const { fileName, button, parts } = input
    const before = yield* stand.confirms
    yield* decisionsAnswered(page)
    yield* press(page)(button)
    yield* visible(page)("Imported " + fileName)
    yield* visible(page)(`${parts} = 25 rows in ${fileName}`)
    const sent = (yield* stand.confirms) - before
    yield* ensure(`One press of Import sent ${sent} Confirm requests.`)(sent === 1)
  })

/**
 * Take a confirmed import back from its Result, so that the next import meets none of its items.
 *
 * @category programs
 */
export const takenBack = (stand: SharingStand) => (page: Page) =>
  Effect.fnUntraced(function* (fileName: string): Effect.fn.Return<void, Failure> {
    yield* press(page)("Take back this import")
    yield* step(() =>
      page
        .getByRole("alertdialog")
        .getByRole("button", { name: /^Take back/ })
        .click()
    )
    yield* fileShows(stand.store)({ fileName, what: "An import taken back", enough: ({ items }) => items === 0 })
  })
