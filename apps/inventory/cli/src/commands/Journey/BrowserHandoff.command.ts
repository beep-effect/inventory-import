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
import { Journey } from "./Journey.service.ts"

/** Playwright errors can include typed text. Each failure identifies only the control that stopped the journey. */
const press =
  (action: string) =>
  <A>(run: Parameters<typeof Effect.promise<A>>[0]) =>
    Effect.tryPromise({ try: run, catch: () => CommandFailed.make({ message: action }) })

const accountMenu = /\. Theme and sign out$/
const marcus = /^Marcus Oyelaran\. Theme and sign out$/

const signOut = Effect.fnUntraced(function* (page: Page): Effect.fn.Return<void, CommandFailed> {
  yield* press("Could not open the receiving browser's account menu.")(() =>
    page.getByRole("button", { name: accountMenu }).click()
  )
  yield* press("Could not sign the receiving browser out.")(() =>
    page.getByRole("menuitem", { name: /^Sign out\b/ }).click()
  )
  yield* press("The signed-out browser did not offer a handoff.")(() =>
    page.getByText("Use a handoff code", { exact: true }).click()
  )
})

const issue = Effect.fnUntraced(function* (page: Page): Effect.fn.Return<Redacted.Redacted<string>, CommandFailed> {
  yield* press("Could not open the sending browser's account menu.")(() =>
    page.getByRole("button", { name: accountMenu }).click()
  )
  yield* press("Could not select the separate sender account.")(() =>
    page.getByRole("menuitem", { name: /^Marcus Oyelaran/ }).click()
  )
  yield* press("The sender did not become Marcus.")(() => page.getByRole("button", { name: marcus }).click())
  yield* press("The sender's menu did not offer a handoff.")(() =>
    page.getByRole("menuitem", { name: "Sign in on another browser" }).click()
  )
  yield* press("The sender could not create a code.")(() =>
    page.getByRole("button", { name: "Create handoff code" }).click()
  )
  const token = yield* press("The sender did not receive a handoff code.")(() =>
    page.getByLabel("Your handoff code").inputValue()
  )
  return Redacted.make(token)
})

const submit = Effect.fnUntraced(function* (input: {
  readonly page: Page
  readonly token: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed> {
  yield* press("The receiving browser did not accept code entry.")(() =>
    input.page.getByLabel("Code from your signed-in browser").fill(Redacted.value(input.token))
  )
  yield* press("The receiving browser could not submit its code.")(() =>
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
    const page = yield* press("Could not open an independent browser.")(() => browser.newPage())
    yield* press("Could not open the Inventory site.")(() => page.goto(origin))
    return page
  })
  const sender = yield* freshPage()
  const receiver = yield* freshPage()
  const other = yield* freshPage()
  yield* signOut(receiver)
  yield* signOut(other)
  const token = yield* issue(sender)
  yield* submit({ page: receiver, token })
  yield* press("The redeemed code did not open Marcus's account.")(() =>
    receiver.getByRole("button", { name: marcus }).waitFor()
  )
  yield* press("Could not leave the sender's handoff dialog.")(() => sender.getByRole("dialog").press("Escape"))
  yield* signOut(sender)
  yield* press("Could not reload the receiving browser after the sender signed out.")(() => receiver.reload())
  yield* press("The sender's sign-out ended the receiving browser's session.")(() =>
    receiver.getByRole("button", { name: marcus }).waitFor()
  )
  yield* submit({ page: other, token })
  yield* press("A reused handoff did not show the refusal on the sign-in screen.")(() =>
    other.getByRole("alert").filter({ hasText: "Could not sign in with that code" }).waitFor()
  )
  yield* Console.log(
    "The account menu issued a code. The second browser opened Marcus’s account. The third browser showed the refusal on reuse."
  )
})

/**
 * Exercise handoff and reuse on a disposable local stack in Chromium.
 *
 * @category commands
 */
export const browserHandoffCommand = Command.make("browser-handoff", {}, () => play.pipe(Effect.scoped)).pipe(
  Command.withDescription("Hand an Inventory session to another browser and verify that reuse is refused"),
  example({
    words: "",
    does: "Creates a sign-in code in one browser, uses it in a second and reads the refusal in a third"
  })
)
