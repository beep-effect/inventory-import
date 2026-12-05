/**
 * Claim and replace a sign-in username through account settings on the disposable Inventory site.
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

const saved = "Username saved."
const unavailable = "That username is unavailable. Choose another."

const changeUsername = Effect.fnUntraced(function* (input: {
  readonly page: Page
  readonly username: string
  readonly member: RegExp
  readonly result: typeof saved | typeof unavailable
}): Effect.fn.Return<void, CommandFailed> {
  const { page, username, member, result } = input
  yield* step("The signed-in member's account menu did not open.")(() =>
    page.getByRole("button", { name: member }).click()
  )
  yield* step("The account menu did not open the username setting.")(() =>
    page.getByRole("menuitem", { name: "Sign-in username" }).click()
  )
  const dialog = page.getByRole("dialog", { name: "Sign-in username" })
  yield* step("The username field could not be filled.")(() =>
    dialog.getByLabel("Username", { exact: true }).fill(username)
  )
  yield* step("The username could not be submitted.")(() =>
    dialog.getByRole("button", { name: "Save username" }).click()
  )
  yield* step("The setting did not show the expected result for the username.")(() =>
    dialog.getByText(result, { exact: true }).waitFor()
  )
  yield* step("Could not leave the username setting.")(() => dialog.press("Escape"))
})

const signOut = Effect.fnUntraced(function* (page: Page): Effect.fn.Return<void, CommandFailed> {
  yield* step("The signed-in member did not have Dana's display name.")(() =>
    page.getByRole("button", { name: dana }).click()
  )
  yield* step("Dana's account could not sign out.")(() => page.getByRole("menuitem", { name: /^Sign out\b/ }).click())
  yield* step("The signed-out browser did not offer sign-in.")(() =>
    page.getByLabel("Email or username", { exact: true }).waitFor()
  )
})

const signIn = Effect.fnUntraced(function* (input: {
  readonly page: Page
  readonly identifier: string
}): Effect.fn.Return<void, CommandFailed> {
  const { page, identifier } = input
  yield* step("The identifier field could not be filled.")(() =>
    page.getByLabel("Email or username", { exact: true }).fill(identifier)
  )
  yield* step("The synthetic account password could not be entered.")(() =>
    page.getByLabel("Password", { exact: true }).fill(testAccountPassword)
  )
  yield* step("Password sign-in could not be submitted.")(() =>
    page.getByRole("button", { name: "Sign in", exact: true }).click()
  )
})

const play = Effect.gen(function* () {
  const journey = yield* Journey
  const origin = yield* journey.servedCatalog
  const executable = yield* journey.browser
  const browser = yield* journey.launched(executable)
  const page = yield* step("Could not open Chromium.")(() => browser.newPage())
  yield* step("Could not open the disposable Inventory site.")(() => page.goto(origin))
  yield* changeUsername({ page, username: "Dana.One", member: dana, result: saved })
  yield* signOut(page)
  yield* signIn({ page, identifier: "DANA.ONE" })
  yield* changeUsername({ page, username: "Dana_Two", member: dana, result: saved })
  yield* signOut(page)
  yield* signIn({ page, identifier: "dana.one" })
  yield* step("The form did not explain the refusal for the released username.")(() =>
    page.getByText("The username or password is wrong. Check both, then sign in again.", { exact: true }).waitFor()
  )
  yield* signIn({ page, identifier: "DANA_TWO" })
  yield* signOut(page)
  yield* signIn({ page, identifier: "dana@example-works.test" })
  yield* signOut(page)
  yield* signIn({ page, identifier: "marcus@example-works.test" })
  yield* changeUsername({
    page,
    username: "dana_TWO",
    member: /^Marcus Oyelaran\. Theme and sign out$/,
    result: unavailable
  })
  yield* Console.log(
    "Dana signed in with each username in a different case. The released name was refused. Her email opened the same account. Marcus saw the refusal for a case-insensitive collision."
  )
})

/**
 * Play the username settings and password sign-in journey in Chromium.
 *
 * @category commands
 */
export const usernameCommand = Command.make("username", {}, () => play.pipe(Effect.scoped)).pipe(
  Command.withDescription("Claim and replace a username, then verify username and email sign-in"),
  example({ words: "", does: "Changes Dana's username and checks the released name's refusal in a browser" })
)
