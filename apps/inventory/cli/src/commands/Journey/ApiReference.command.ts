/**
 * Send a read-only request from each document in the development API reference.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as Command from "effect/cli/Command"

import type { Browser, Page, Response } from "playwright-core"

import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { servedInChromium, step } from "./Journey.service.ts"

const sendRead = Effect.fnUntraced(function* (input: {
  readonly page: Page
  readonly title: string
  readonly path: string
  readonly url: string
  readonly accepts: (body: unknown) => boolean
}): Effect.fn.Return<void, CommandFailed> {
  const { page, title, path, url, accepts } = input
  yield* step("The document selector did not open.")(() => page.locator(".document-selector button").click())
  yield* step(`The reference did not offer ${title}.`)(() =>
    page.getByRole("option", { name: title, exact: true }).click()
  )
  yield* step(`${title} did not list GET ${path}.`)(() =>
    page.locator(`[data-sidebar-id$="/GET${path}" i]:visible`).click()
  )
  yield* step(`The request client did not open for GET ${path}.`)(() =>
    page.getByRole("button", { name: new RegExp(`^Test Request\\s*\\(get ${path}\\)$`, "i") }).click()
  )

  const reply = yield* Deferred.make<Response>()
  const observed = (response: Response) => {
    const target = new URL(response.url())
    if (target.origin + target.pathname === url && response.request().method() === "GET") {
      Deferred.doneUnsafe(reply, Effect.succeed(response))
    }
  }
  const response = yield* Effect.acquireUseRelease(
    Effect.sync(() => page.on("response", observed)),
    Effect.fnUntraced(function* (): Effect.fn.Return<Response, CommandFailed> {
      yield* step(`The client could not send GET ${path}.`)(() =>
        page.locator('[data-addressbar-action="send"]:visible').click()
      )
      return yield* Deferred.await(reply).pipe(
        Effect.timeoutOrElse({
          duration: "20 seconds",
          orElse: () => CommandFailed.make({ message: `${title} did not send GET ${path} to the expected base.` })
        })
      )
    }),
    () => Effect.sync(() => page.off("response", observed))
  )
  if (response.status() !== 200)
    return yield* CommandFailed.make({ message: `${title} returned HTTP ${response.status()}.` })
  const body: unknown = yield* step(`${title} did not return JSON.`)(() => response.json())
  if (!accepts(body))
    return yield* CommandFailed.make({ message: `${title} returned unexpected data for GET ${path}.` })
  yield* step("The reference request client did not close.")(() =>
    page.getByRole("button", { name: "Close Client", exact: true }).click()
  )
})

/**
 * Send a read from each document of the API reference on a development site that is already served.
 *
 * @see {@link apiReferenceCommand} for the same on a site of its own
 * @category programs
 */
export const readReferences = Effect.fn("journey.readReferences")(function* (site: {
  readonly origin: string
  readonly browser: Browser
}): Effect.fn.Return<void, CommandFailed> {
  const { origin, browser } = site
  const page = yield* step("Chromium did not open.")(() => browser.newPage({ viewport: { width: 1440, height: 900 } }))
  yield* step("The disposable Inventory site did not open.")(() => page.goto(origin))
  yield* step("The disposable browser did not sign in as Dana.")(() =>
    page.getByRole("button", { name: "Dana Whitfield. Settings, theme and sign out", exact: true }).waitFor()
  )
  yield* step("The development API reference did not open.")(() => page.goto(new URL("/api/v1/docs", origin).href))
  yield* sendRead({
    page,
    title: "Authentication",
    path: "/get-session",
    url: new URL("/api/auth/get-session", origin).href,
    accepts: (body) => P.isObject(body) && P.isObject(body["user"]) && body["user"]["name"] === "Dana Whitfield"
  })
  yield* sendRead({
    page,
    title: "Inventory API",
    path: "/api/v1/system/status",
    url: new URL("/api/v1/system/status", origin).href,
    accepts: (body) => P.isObject(body) && P.isObject(body["database"]) && body["database"]["ok"] === true
  })
  yield* Console.log(
    "Authentication returned Dana's session. Inventory API returned database health. Both requests were sent from the reference page."
  )
  yield* step("The reference page did not close.")(() => page.close())
})

/**
 * Send a request from each document in Scalar using the signed-in development browser.
 *
 * @category commands
 */
export const apiReferenceCommand = Command.make("api-reference", {}, () =>
  servedInChromium.pipe(Effect.flatMap(readReferences), Effect.scoped)
).pipe(
  Command.withDescription("Read the signed-in member and database health from the two API reference documents"),
  example({ words: "", does: "Selects Authentication and Inventory API and sends a GET from each" })
)
