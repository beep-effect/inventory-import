/**
 * Add a second account, switch organizations through the account menu and leave a shared browser signed out.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Command from "effect/cli/Command"

import type { Page } from "playwright-core"

import { testAccountPassword } from "@inventory/access-host/TestAccounts"

import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { Journey } from "./Journey.service.ts"

const step =
  (message: string) =>
  <A>(run: Parameters<typeof Effect.promise<A>>[0]) =>
    Effect.tryPromise({ try: run, catch: () => CommandFailed.make({ message }) })

const dana = /^Dana Whitfield\. Theme and sign out$/
const elena = /^Elena Sokolova\. Theme and sign out$/

const accounts = Effect.fnUntraced(function* (input: {
  readonly page: Page
  readonly member: RegExp
}): Effect.fn.Return<void, CommandFailed> {
  yield* step("The expected member's menu did not open.")(() =>
    input.page.getByRole("button", { name: input.member }).click()
  )
  yield* step("Could not open Accounts on this browser.")(() =>
    input.page.getByRole("menuitem", { name: "Accounts on this browser", exact: true }).click()
  )
})

const addElena = Effect.fnUntraced(function* (page: Page): Effect.fn.Return<void, CommandFailed> {
  yield* accounts({ page, member: dana })
  const dialog = page.getByRole("dialog", { name: "Accounts on this browser" })
  yield* step("The browser did not offer sign-in to a second account.")(() =>
    dialog.getByRole("button", { name: "Sign in to another account" }).click()
  )
  yield* step("The second account email could not be entered.")(() =>
    dialog.getByLabel(/^Email/).fill("elena@sample-supply.test")
  )
  yield* step("The second account password could not be entered.")(() =>
    dialog.getByLabel("Password", { exact: true }).fill(testAccountPassword)
  )
  yield* step("The second account sign-in could not be submitted.")(() =>
    dialog.getByRole("button", { name: "Sign in", exact: true }).click()
  )
  yield* step("The previous account page did not offer Reload after the sign-in.")(() =>
    page.getByRole("button", { name: "Reload", exact: true }).click()
  )
  yield* step("Elena's account did not open.")(() => page.getByRole("button", { name: elena }).waitFor())
})

const play = Effect.gen(function* () {
  const journey = yield* Journey
  const origin = yield* journey.servedCatalog
  const executable = yield* journey.browser
  const browser = yield* journey.launched(executable)
  const shared = yield* step("Could not open a shared Chromium browser.")(() => browser.newContext())
  const first = yield* step("Could not open the first shared tab.")(() => shared.newPage())
  const stale = yield* step("Could not open the second shared tab.")(() => shared.newPage())
  const independent = yield* step("Could not open the independent browser.")(() => browser.newPage())
  for (const page of [first, stale, independent]) {
    yield* step("The disposable Inventory site did not open.")(() => page.goto(origin))
    yield* step("The fixture did not open as Dana.")(() => page.getByRole("button", { name: dana }).waitFor())
  }
  yield* addElena(first)
  yield* step("Dana's other open tab did not ask to reload.")(() =>
    stale.getByRole("button", { name: "Reload", exact: true }).waitFor()
  )
  yield* accounts({ page: first, member: elena })
  yield* step("The browser did not offer Dana's existing session.")(() =>
    first.getByRole("button", { name: "Switch to Dana Whitfield" }).click()
  )
  yield* step("The account switch did not offer to reload the prior member's page.")(() =>
    first.getByRole("button", { name: "Reload", exact: true }).click()
  )
  yield* step("The account switch did not open Dana's menu.")(() => first.getByRole("button", { name: dana }).click())
  yield* step("The shared browser could not sign all its accounts out.")(() =>
    first.getByRole("menuitem", { name: "Sign out of all accounts on this browser", exact: true }).click()
  )
  yield* step("The shared browser did not return to sign-in.")(() =>
    first.getByRole("heading", { name: "Sign in", exact: true }).waitFor()
  )
  yield* step("Could not reload Dana's separate browser.")(() => independent.reload())
  yield* step("Signing out the shared browser ended Dana's independent session.")(() =>
    independent.getByRole("button", { name: dana }).waitFor()
  )
  yield* Console.log(
    "The shared browser switched from Elena to Dana and signed out. The stale tab asked to reload. Dana remained signed in on the independent browser."
  )
})

/**
 * Exercise a shared browser with two signed-in accounts in Chromium.
 *
 * @category commands
 */
export const browserAccountsCommand = Command.make("browser-accounts", {}, () => play.pipe(Effect.scoped)).pipe(
  Command.withDescription("Switch between two accounts and sign out of the shared browser"),
  example({ words: "", does: "Signs in two synthetic accounts and verifies the stale tab and independent browser" })
)
