/**
 * What a site that offers importing without a connection shows, and what one that does not refuses.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Scope from "effect/Scope"

import type { Page } from "playwright-core"

import { pageMemberHeader } from "@inventory/access-contract/Access.contract"

import { noNewFilesNote } from "../../../../src/web/Offline/SharedWords.data.ts"
import type { Profile } from "./OfflineBrowser.task.ts"
import { ensure } from "./OfflineProbe.task.ts"
import { prepare, screen, signIn, visible } from "./OfflineScreens.task.ts"
import type { Failure, ReadinessStand } from "./ReadinessStand.task.ts"
import { keepsNothing } from "./ReadinessStand.task.ts"
import { step } from "./Sample.task.ts"
import { opened, people } from "./SharingScreens.task.ts"

const grantPath = "/api/auth/offline-import"

/** A browser that is prepared and holds no file, and one that never opted in. */
interface Browsers {
  readonly prepared: Profile
  readonly never: Profile
}

/**
 * What the page sends to be prepared: whose page it is, and the question.
 *
 * @category models
 */
export interface Asked {
  readonly member: string
  readonly body: string
}

/** Sends the page's own request once more, with this browser's sign-in, and gives the status the site answers with. */
const askAgain = (page: Page) => (asked: Asked) => {
  const { origin } = new URL(page.url())
  return step(() =>
    page.context().request.post(origin + grantPath, {
      headers: { "content-type": "application/json", [pageMemberHeader]: asked.member, origin },
      data: asked.body
    })
  ).pipe(Effect.map((response) => response.status()))
}

const entry = (page: Page) => page.getByRole("link", { name: "Work without a connection", exact: true })

/** The first screen of the import, once it offers to choose a file. */
const importPage = (stand: ReadinessStand) =>
  Effect.fnUntraced(function* (page: Page): Effect.fn.Return<void, Failure> {
    yield* step(() => page.goto(stand.run.origin))
    yield* step(() => page.getByRole("button", { name: "Choose file", exact: true }).waitFor())
  })

/**
 * With the setting on, the import offers the way to work without a connection, and a browser that only looks at it
 * keeps nothing. Gives the request of a browser that did opt in.
 *
 * @category programs
 */
export const offerOn = (stand: ReadinessStand) =>
  Effect.fnUntraced(function* ({
    never,
    prepared
  }: Browsers): Effect.fn.Return<Asked, Failure, FileSystem.FileSystem | Scope.Scope> {
    const looks = yield* opened(stand)({ profile: never, offline: false })
    yield* signIn(stand.run)({ page: looks.page, member: people.marcus })
    yield* importPage(stand)(looks.page)
    yield* screen(stand.run)(looks.page)("20-offer-on")
    yield* step(() => entry(looks.page).click())
    yield* step(() => looks.page.getByRole("button", { name: "Prepare this browser", exact: true }).waitFor())
    yield* keepsNothing(looks.page)("A browser that did not opt in")
    yield* looks.close

    const opts = yield* opened(stand)({ profile: prepared, offline: false })
    const [request] = yield* Effect.all(
      [
        step(() => opts.page.waitForRequest((sent) => new URL(sent.url()).pathname === grantPath)),
        prepare(stand.run)({ page: opts.page, member: people.marcus, name: "21-empty" })
      ],
      { concurrency: "unbounded" }
    )
    const { [pageMemberHeader]: member = "" } = request.headers()
    const asked = { member, body: `${request.postData()}` }
    const status = yield* askAgain(opts.page)(asked)
    yield* ensure(`The site answered a request to prepare with ${status} while it offers that.`)(status === 200)
    yield* opts.close
    return asked
  })

/**
 * With the setting off, no way leads to the preparation, the page and the server both refuse it, and a prepared browser
 * takes no new file.
 *
 * @category programs
 */
export const offerOff = (stand: ReadinessStand) =>
  Effect.fnUntraced(function* ({
    asked,
    never,
    prepared
  }: Browsers & { readonly asked: Asked }): Effect.fn.Return<void, Failure, Scope.Scope> {
    const looks = yield* opened(stand)({ profile: never, offline: false })
    yield* importPage(stand)(looks.page)
    const ways = yield* step(() => entry(looks.page).count())
    yield* ensure("The import still offers to work without a connection.")(ways === 0)
    yield* step(() => looks.page.goto(stand.run.origin + "/prepare-offline-import"))
    yield* visible(looks.page)(
      "You cannot prepare this browser: importing without a connection is turned off here, or needs edit access. Importing online works as usual. Nothing was stored on this device."
    )
    yield* screen(stand.run)(looks.page)("22-offer-off")
    const status = yield* askAgain(looks.page)(asked)
    yield* ensure(`The site answered a request to prepare with ${status} while it does not offer that.`)(status === 403)
    yield* keepsNothing(looks.page)("A browser that could not opt in")
    yield* looks.close

    const session = yield* opened(stand)({ profile: prepared, offline: false })
    yield* session.navigate
    yield* visible(session.page)(noNewFilesNote)
    const choices = yield* step(() => session.page.getByRole("button", { name: "Choose file", exact: true }).count())
    yield* ensure("A prepared browser still takes a new file.")(choices === 0)
    yield* step(() => session.page.getByRole("link", { name: "Import online", exact: true }).waitFor())
    yield* screen(stand.run)(session.page)("23-no-new-files")
    yield* session.close
  })
