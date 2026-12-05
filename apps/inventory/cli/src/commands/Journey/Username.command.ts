/**
 * Claim and replace a sign-in username through account settings on the disposable Inventory site.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Command from "effect/cli/Command"

import type { Page, Response } from "playwright-core"

import { lastLoginMethodCookie } from "@beep/better-auth/ClientSchema"

import { testAccountPassword } from "@inventory/access-host/TestAccounts"

import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { Journey } from "./Journey.service.ts"

const step =
  (message: string) =>
  <A>(run: Parameters<typeof Effect.promise<A>>[0]) =>
    Effect.tryPromise({ try: run, catch: () => CommandFailed.make({ message }) })

const dana = /^Dana Whitfield\. Theme and sign out$/

const marcus = /^Marcus Oyelaran\. Theme and sign out$/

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
  const dialog = page.getByRole("dialog", { name: "Sign-in username" })
  let status = "no response"
  const observed = (response: Response) => {
    if (new URL(response.url()).pathname === "/api/auth/username/current") status = String(response.status())
  }
  yield* Effect.acquireUseRelease(
    Effect.sync(() => page.on("response", observed)),
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed> {
      yield* step("The account menu did not open the username setting.")(() =>
        page.getByRole("menuitem", { name: "Sign-in username" }).click()
      )
      yield* step("The username settings dialog did not open.")(() => dialog.waitFor())
      const field = dialog.getByRole("textbox", { name: "Username", exact: true })
      const error = dialog.getByRole("alert")
      yield* step("The settings read did not settle.")(() => field.or(error).waitFor())
      if (yield* step("Could not read the username settings state.")(() => error.isVisible()))
        return yield* CommandFailed.make({
          message: `The setting refused its username read before submitting ${username} (HTTP ${status}).`
        })
      yield* step("The visible username field could not be filled.")(() => field.fill(username))
    }),
    () => Effect.sync(() => page.off("response", observed))
  )
  yield* step("The username could not be submitted.")(() =>
    dialog.getByRole("button", { name: "Save username" }).click()
  )
  yield* step("The setting did not show the expected result for the username.")(() =>
    dialog.getByText(result, { exact: true }).waitFor()
  )
  yield* step("Could not leave the username setting.")(() => dialog.press("Escape"))
})

const signOut = Effect.fnUntraced(function* (input: {
  readonly page: Page
  readonly member: RegExp
}): Effect.fn.Return<void, CommandFailed> {
  const { page, member } = input
  yield* step("The signed-in account did not have the expected display name.")(() =>
    page.getByRole("button", { name: member }).click()
  )
  yield* step("The account could not sign out.")(() =>
    page.getByRole("menuitem", { name: "Sign out of all accounts on this browser", exact: true }).click()
  )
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

const checkMarcusOrganizations = Effect.fnUntraced(function* (page: Page): Effect.fn.Return<void, CommandFailed> {
  yield* step("Marcus could not inspect his organizations.")(() =>
    page.getByRole("button", { name: /Choose an organization$/ }).click()
  )
  const organizations = page.getByRole("menu")
  yield* step("Marcus's organization picker did not list Example Works.")(() =>
    organizations.getByRole("menuitem", { name: /^Example Works \(test\)/ }).waitFor()
  )
  const memberships = yield* step("Marcus's organizations could not be counted.")(() =>
    organizations.getByRole("menuitem").count()
  )
  if (memberships !== 1)
    return yield* CommandFailed.make({
      message: "The released username showed an organization outside Marcus's membership."
    })
  yield* step("Could not close Marcus's organization picker.")(() => organizations.press("Escape"))
})

const play = Effect.gen(function* () {
  const journey = yield* Journey
  const origin = yield* journey.servedCatalog
  const executable = yield* journey.browser
  const browser = yield* journey.launched(executable)
  const page = yield* step("Could not open Chromium.")(() => browser.newPage())
  yield* step("Could not open the disposable Inventory site.")(() => page.goto(origin))
  yield* changeUsername({ page, username: "Dana.One", member: dana, result: saved })
  // Start with no remembered method without disturbing the current account or the browser's other cookies.
  yield* step("Could not start the journey without a remembered sign-in method.")(() =>
    page.context().clearCookies({ name: lastLoginMethodCookie })
  )
  const passwordHint = page.getByText("You last signed in with a password on this browser.", { exact: true })
  yield* signOut({ page, member: dana })
  yield* step("The signed-out form unexpectedly showed a previous password sign-in.")(() =>
    passwordHint.waitFor({ state: "hidden" })
  )
  yield* signIn({ page, identifier: "DANA.ONE" })
  yield* changeUsername({ page, username: "Dana_Two", member: dana, result: saved })
  yield* signOut({ page, member: dana })
  yield* step("The username sign-in did not mark the password form as last used.")(() => passwordHint.waitFor())
  yield* signIn({ page, identifier: "dana.one" })
  yield* step("The form did not explain the refusal for the released username.")(() =>
    page.getByText("The username or password is wrong. Check both, then sign in again.", { exact: true }).waitFor()
  )
  yield* step("The released username refusal cleared the last successful password sign-in.")(() =>
    passwordHint.waitFor()
  )
  yield* step("The signed-out page could not be reopened after the refusal.")(() => page.reload())
  yield* step("The remembered password sign-in did not survive reopening the page.")(() => passwordHint.waitFor())
  yield* signIn({ page, identifier: "DANA_TWO" })
  yield* signOut({ page, member: dana })
  yield* signIn({ page, identifier: "dana@example-works.test" })
  yield* signOut({ page, member: dana })
  yield* signIn({ page, identifier: "marcus@example-works.test" })
  yield* changeUsername({ page, username: "dAnA.oNe", member: marcus, result: saved })
  yield* changeUsername({ page, username: "dana_TWO", member: marcus, result: unavailable })
  yield* signOut({ page, member: marcus })
  yield* signIn({ page, identifier: "DANA.ONE" })
  yield* step("The released username did not open Marcus's account.")(() =>
    page.getByRole("button", { name: marcus }).waitFor()
  )
  yield* checkMarcusOrganizations(page)
  yield* signOut({ page, member: marcus })
  yield* signIn({ page, identifier: "DANA_TWO" })
  yield* step("The attempted replacement did not preserve Dana's account.")(() =>
    page.getByRole("button", { name: dana }).waitFor()
  )
  yield* Console.log(
    "The password hint survived a refused username and reload. Dana kept her replacement username and email sign-in. Marcus claimed the released name. A refused rename left him signed in as Marcus on his next sign-in, with only Example Works available."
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
