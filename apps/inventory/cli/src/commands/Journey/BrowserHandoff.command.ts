/**
 * A member hands their sign-in to another isolated Chromium browser on the same Inventory site.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"
import * as Command from "effect/cli/Command"

import type { Page } from "playwright-core"

import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { Journey, step, withinLimit } from "./Journey.service.ts"

const accountMenu = /\. Settings, theme and sign out$/
const marcus = /^Marcus Oyelaran\. Settings, theme and sign out$/

const signOut = Effect.fnUntraced(function* (page: Page): Effect.fn.Return<void, CommandFailed> {
  yield* step("Could not open the receiving browser's account menu.")(() =>
    page.getByRole("button", { name: accountMenu }).click()
  )
  yield* step("Could not sign the receiving browser out.")(() =>
    page.getByRole("menuitem", { name: /^Sign out\b/ }).click()
  )
  yield* step("The signed-out browser did not offer a handoff.")(() =>
    page.getByText("Use a handoff code", { exact: true }).click()
  )
})

const sessions = Effect.fnUntraced(function* (page: Page): Effect.fn.Return<void, CommandFailed> {
  yield* step("The sender could not open Settings.")(() =>
    page.getByRole("menuitem", { name: "Settings", exact: true }).click()
  )
  yield* step("The sender could not open Sessions.")(() =>
    page.getByRole("link", { name: "Sessions", exact: true }).click()
  )
})

const issue = Effect.fnUntraced(function* (page: Page): Effect.fn.Return<Redacted.Redacted<string>, CommandFailed> {
  yield* step("Could not open the sending browser's account menu.")(() =>
    page.getByRole("button", { name: accountMenu }).click()
  )
  yield* sessions(page)
  yield* step("Could not select the separate sender account.")(() =>
    page.getByRole("button", { name: "Sign in as Marcus Oyelaran" }).click()
  )
  yield* step("The sender did not become Marcus.")(() => page.getByRole("button", { name: marcus }).click())
  yield* sessions(page)
  yield* step("The sender could not create a code.")(() =>
    page.getByRole("button", { name: "Create handoff code" }).click()
  )
  const token = yield* step("The sender did not receive a handoff code.")(() =>
    page.getByLabel("Your handoff code").inputValue()
  )
  return Redacted.make(token)
})

const submit = Effect.fnUntraced(function* (input: {
  readonly page: Page
  readonly token: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed> {
  yield* step("The receiving browser did not accept code entry.")(() =>
    input.page.getByLabel("Code from your signed-in browser").fill(Redacted.value(input.token))
  )
  yield* step("The receiving browser could not submit its code.")(() =>
    input.page.getByRole("button", { name: "Sign in with handoff code" }).click()
  )
})

const play = Effect.gen(function* () {
  const journey = yield* Journey
  const executable = yield* journey.browser
  const origin = yield* journey.servedCatalog
  const browser = yield* journey.launched(executable)
  // Browser.newPage gives each page a separate cookie jar. Only the code passes from the sender to a receiver.
  const freshPage = Effect.fnUntraced(function* (): Effect.fn.Return<Page, CommandFailed> {
    const page = yield* step("Could not open an independent browser.")(() => browser.newPage())
    yield* step("Could not open the Inventory site.")(() => page.goto(origin))
    return page
  })
  const sender = yield* freshPage()
  const receiver = yield* freshPage()
  const other = yield* freshPage()
  yield* signOut(receiver)
  yield* signOut(other)
  const token = yield* issue(sender)
  yield* submit({ page: receiver, token })
  yield* step("The redeemed code did not open Marcus's account.")(() =>
    receiver.getByRole("button", { name: marcus }).waitFor()
  )
  yield* step("Could not leave the sender's settings.")(() =>
    sender.getByRole("link", { name: "Back to Inventory" }).click()
  )
  yield* signOut(sender)
  yield* step("Could not reload the receiving browser after the sender signed out.")(() => receiver.reload())
  yield* step("The sender's sign-out ended the receiving browser's session.")(() =>
    receiver.getByRole("button", { name: marcus }).waitFor()
  )
  yield* submit({ page: other, token })
  yield* step("A reused handoff did not show the refusal on the sign-in screen.")(() =>
    other.getByRole("alert").filter({ hasText: "Could not sign in with that code" }).waitFor()
  )
  yield* Console.log(
    "The Sessions section issued a code. The second browser opened Marcus’s account. The third browser showed the refusal on reuse."
  )
})

/**
 * Exercise handoff and reuse on a disposable local stack in Chromium.
 *
 * @category commands
 */
export const browserHandoffCommand = Command.make("browser-handoff", {}, () =>
  withinLimit({ name: "browser-handoff", play })
).pipe(
  Command.withDescription("Hand an Inventory session to another browser and verify that reuse is refused"),
  example({
    words: "",
    does: "Creates a sign-in code in one browser, uses it in a second and reads the refusal in a third"
  })
)
