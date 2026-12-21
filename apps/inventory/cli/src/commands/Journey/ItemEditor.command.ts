/**
 * The item editor's retry journey on an already running local app with the clean sample imported. Chromium holds
 * one edit while the row shows Saving, refuses its cost, and then lets the corrected edit reach the real server.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as HttpApiError from "effect/http-api/HttpApiError"

import type { Page, Route } from "playwright-core"

import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { noBrowser } from "./GridKeys.rules.ts"
import type { BrowserMissing } from "./Journey.errors.ts"
import { StepThrew } from "./Journey.errors.ts"
import { Journey } from "./Journey.service.ts"

const sku = "SHH-9574"
const name = "Oak Foam Insert"
const refusedCost = "0.21"
const refusedWords = "Unit cost was not accepted. Check it and try again."

const refused = HttpApiError.BadRequestProblem.make({
  errors: [{ path: ["payload", "unitCost"], message: "Refused for this test" }]
})

const step = <A>(run: Parameters<typeof Effect.promise<A>>[0]): Effect.Effect<A, StepThrew> =>
  Effect.tryPromise({ try: run, catch: (thrown) => StepThrew.make({ thrown }) })

const check = ({ holds, words }: { readonly holds: boolean; readonly words: string }): Effect.Effect<void, StepThrew> =>
  holds ? Effect.void : Effect.fail(StepThrew.make({ thrown: words }))

const play = Effect.fnUntraced(function* ({
  page,
  origin
}: {
  readonly page: Page
  readonly origin: URL
}): Effect.fn.Return<void, StepThrew, Scope.Scope> {
  yield* step(() => page.goto(new URL(`/items?search=${sku}`, origin).href))

  const edit = page.getByRole("button", { name: `Edit ${name}`, exact: true })
  const dialog = page.getByRole("dialog")
  const saving = page.getByRole("button", { name: `Saving ${name}`, exact: true })
  const cost = dialog.getByRole("textbox", { name: "Unit cost ($)", exact: true })
  yield* step(() => edit.click())
  const original = yield* step(() => cost.inputValue())
  const goodCost = original === "12.34" ? "12.33" : "12.34"
  const pending = yield* Deferred.make<Route>()
  const forwarded = yield* Queue.unbounded<Route>()
  yield* Queue.take(forwarded).pipe(
    Effect.flatMap((route) => step(() => route.fallback())),
    Effect.forever,
    Effect.forkScoped
  )
  yield* step(() =>
    page.route("**/api/model/catalog/member/**", (route) => {
      // Queries share this URL. Hold only the first EditItem command.
      if (
        O.exists(O.fromNullOr(route.request().postData()), Str.includes('"tag":"EditItem"')) &&
        Deferred.doneUnsafe(pending, Effect.succeed(route))
      )
        return
      Queue.offerUnsafe(forwarded, route)
    })
  )
  yield* step(() => cost.fill(refusedCost))
  yield* step(() => dialog.getByRole("button", { name: "Save", exact: true }).click())
  yield* step(() => saving.waitFor())
  const disabled = yield* step(() => saving.isDisabled())
  yield* check({ holds: disabled, words: "The row still offered Edit while the save was out." })
  yield* step(() => dialog.waitFor({ state: "hidden" }))

  const request = yield* Deferred.await(pending).pipe(
    Effect.timeoutOrElse({
      duration: "30 seconds",
      orElse: () => Effect.fail(StepThrew.make({ thrown: "Save sent no EditItem command." }))
    })
  )
  const problem = yield* S.encodeEffect(HttpApiError.BadRequestProblem)(refused).pipe(StepThrew.mapError())
  yield* step(() => request.fulfill({ status: 400, contentType: "application/problem+json", json: problem }))
  yield* step(() => edit.waitFor())
  const refusal = page.getByRole("listitem").filter({ hasText: `${name} was not saved.` })
  yield* step(() => refusal.getByRole("button", { name: "Edit again", exact: true }).click())
  yield* step(() => dialog.getByText(refusedWords, { exact: true }).waitFor())
  const reopenedCost = yield* step(() => cost.inputValue())
  yield* check({ holds: reopenedCost === refusedCost, words: "Edit again lost the typed unit cost." })
  const invalid = yield* step(() => cost.getAttribute("aria-invalid"))
  yield* check({ holds: invalid === "true", words: "The refused cost was not marked." })
  yield* step(() => dialog.locator('input[name="unitCost"]:focus').waitFor())
  yield* step(() => page.keyboard.press("Tab"))
  yield* step(() => dialog.getByText(refusedWords, { exact: true }).waitFor())

  yield* step(() => cost.fill(goodCost))
  yield* step(() => dialog.getByText(refusedWords, { exact: true }).waitFor({ state: "hidden" }))
  yield* step(() => dialog.getByRole("button", { name: "Save", exact: true }).click())
  yield* step(() => page.getByText(`Saved ${sku}`, { exact: true }).waitFor())
  yield* step(() => saving.waitFor({ state: "hidden" }))
  yield* step(() => edit.click())
  const firstCost = yield* step(() => cost.inputValue())
  yield* check({ holds: firstCost === goodCost, words: "The next edit reopened on the old cost." })
  const nextCost = goodCost === "12.34" ? "12.35" : "12.36"
  yield* step(() => cost.fill(nextCost))
  yield* step(() => dialog.getByRole("button", { name: "Save", exact: true }).click())
  yield* step(() => dialog.waitFor({ state: "hidden" }))
  yield* step(() => edit.waitFor())
  yield* step(() => page.reload())
  yield* step(() => edit.click())
  const storedCost = yield* step(() => cost.inputValue())
  yield* check({ holds: storedCost === nextCost, words: "The second save was not stored after reload." })
  yield* Console.log(
    `${sku}: saw Saving, the refusal on Unit cost, focus on that box, and two successive saves with the second cost after reload.`
  )
})

const launch = Effect.fnUntraced(function* (
  origin: URL
): Effect.fn.Return<void, StepThrew | BrowserMissing, Journey | Scope.Scope> {
  const tools = yield* Journey
  const executable = yield* tools.browser
  const browser = yield* tools.launched(executable)
  const page = yield* step(() => browser.newPage({ viewport: { width: 1440, height: 900 } }))
  yield* play({ page, origin })
})

const journey = (origin: URL): Effect.Effect<void, CommandFailed, Journey> =>
  Effect.scoped(launch(origin)).pipe(
    Effect.catchTags({
      BrowserMissing: (error) => CommandFailed.make({ message: noBrowser(error.places) }),
      StepThrew: (error) => CommandFailed.make({ message: Formatter.format(error.thrown) })
    })
  )

const origin = Flag.String("origin").pipe(
  Flag.withSchema(S.URLFromString),
  Flag.withDescription("The already running local app, with items_clean.csv imported in Example Works (test)")
)

/** Drives Save, Edit again, and Save in Chromium. */
export const itemEditorCommand = Command.make("item-editor", { origin }, ({ origin }) => journey(origin)).pipe(
  Command.withDescription("Refuse an item edit, reopen its marked box, then save a correction"),
  example({
    words: "--origin http://localhost:5173",
    does: "Refuses an item edit, reopens it and saves a correction, in the app running at that address"
  })
)
