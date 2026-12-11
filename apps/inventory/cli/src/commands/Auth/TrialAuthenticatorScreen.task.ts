/**
 * On the deployed integration stage in headless Chromium: exercise the browser UI for authenticator enrollment,
 * second-factor challenge (single-use recovery code, reuse refusal, TOTP with trusted browser), operator recovery on
 * the organization-less operator screen, and the recovered member's private recovery activity feed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { Locator, Page, Response } from "playwright-core"

import type { CommandFailed } from "../../Cli.errors.ts"
import { step } from "../Journey/Journey.service.ts"
import { failed, holds, launchTrialChromium, northlineOnly, operator, retryAfterDelay } from "./TrialSite.task.ts"

const memberMenuButton = /^Northline member\. Theme and sign out$/
const resetEntryText = "Trial operator reset the authenticator."
const maxSignInAttempts = 3

const waitForChallenge = Effect.fn("TrialAuthenticatorScreen.waitForChallenge")(function* (
  page: Page
): Effect.fn.Return<void, CommandFailed> {
  const iframe = page.locator("iframe[data-sign-in-verification]")
  yield* step("The Turnstile verification iframe did not appear on the sign-in screen.")(() =>
    iframe.waitFor({ state: "attached", timeout: 30_000 })
  )
  const field = page.frameLocator("iframe[data-sign-in-verification]").locator('input[name="cf-turnstile-response"]')
  let fieldSeen = false
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const value = yield* step("Could not read the Turnstile response field.")(() =>
      field.inputValue({ timeout: 1_000 })
    ).pipe(Effect.option)
    if (O.isSome(value)) {
      fieldSeen = true
      if (Str.isNonEmpty(value.value)) return
    }
    yield* Duration.millis(250).pipe(Effect.sleep)
  }
  return yield* failed(
    fieldSeen
      ? "The Turnstile verification field appeared but stayed empty for 30 seconds."
      : "The Turnstile verification iframe loaded but never mounted input[name=cf-turnstile-response] within 30 seconds."
  )
})

const submitSignIn = (page: Page): Effect.Effect<readonly [Response, void], CommandFailed> =>
  Effect.all(
    [
      step("The browser sign-in request did not answer.")(() =>
        page.waitForResponse(
          (response: Response) =>
            new URL(response.url()).pathname === "/api/auth/sign-in/email" && response.request().method() === "POST",
          { timeout: 30_000 }
        )
      ),
      step("Could not submit the browser sign-in form.")(() =>
        page.getByRole("button", { name: "Sign in", exact: true }).click()
      )
    ],
    { concurrency: 2 }
  )

const signInOnScreen = Effect.fn("TrialAuthenticatorScreen.signInOnScreen")(function* (input: {
  readonly page: Page
  readonly email: string
  readonly password: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed> {
  const emailField = input.page.getByLabel("Email or username", { exact: true })
  const passwordField = input.page.getByLabel("Password", { exact: true })
  yield* step("The sign-in email field did not appear.")(() => emailField.waitFor())
  yield* step("The sign-in email field could not be filled.")(() => emailField.fill(input.email))
  yield* step("The sign-in password field could not be filled.")(() =>
    passwordField.fill(Redacted.value(input.password))
  )
  for (let attempt = 0; attempt < maxSignInAttempts; attempt += 1) {
    yield* waitForChallenge(input.page)
    const [response] = yield* submitSignIn(input.page)
    if (response.status() !== 429) return
    const headers = yield* step("Could not read the rate-limit response headers.")(() => response.allHeaders())
    yield* retryAfterDelay(headers).pipe(Effect.sleep)
  }
  return yield* failed("Browser sign-in remained rate-limited after retries.")
})

const signOutMemberMenu = Effect.fn("TrialAuthenticatorScreen.signOutMemberMenu")(function* (
  page: Page
): Effect.fn.Return<void, CommandFailed> {
  yield* step("Could not open Northline member's account menu.")(() =>
    page.getByRole("button", { name: memberMenuButton }).click()
  )
  yield* step("Could not sign out from Northline member's account menu.")(() =>
    page.getByRole("menuitem", { name: "Sign out of all accounts on this browser", exact: true }).click()
  )
  yield* step("Signing out did not return the browser to the sign-in screen.")(() =>
    page.getByLabel("Email or username", { exact: true }).waitFor()
  )
})

const openMemberAuthenticator = Effect.fn("TrialAuthenticatorScreen.openMemberAuthenticator")(function* (
  page: Page
): Effect.fn.Return<Locator, CommandFailed> {
  yield* step("Could not open Northline member's account menu.")(() =>
    page.getByRole("button", { name: memberMenuButton }).click()
  )
  yield* step("The account menu did not offer Authenticator app.")(() =>
    page.getByRole("menuitem", { name: "Authenticator app", exact: true }).click()
  )
  const dialog = page.getByRole("dialog", { name: "Authenticator app" })
  yield* step("The Authenticator app dialog did not open.")(() => dialog.waitFor())
  return dialog
})

const closeAuthenticatorDialog = Effect.fn("TrialAuthenticatorScreen.closeAuthenticatorDialog")(function* (
  dialog: Locator
): Effect.fn.Return<void, CommandFailed> {
  yield* step("Could not dismiss the Authenticator app dialog.")(() => dialog.press("Escape"))
  yield* step("The Authenticator app dialog stayed open after Escape.")(() => dialog.waitFor({ state: "hidden" }))
})

const countOperatorResets = Effect.fn("TrialAuthenticatorScreen.countOperatorResets")(function* (
  activityRegion: Locator
): Effect.fn.Return<number, CommandFailed> {
  yield* step("The Account activity region did not settle.")(() => activityRegion.waitFor())
  return yield* step("Could not count prior operator resets in Account activity.")(() =>
    activityRegion.getByRole("listitem").filter({ hasText: resetEntryText }).count()
  )
})

const expectTwoFactorChallengeUrl = Effect.fn("TrialAuthenticatorScreen.expectTwoFactorChallengeUrl")(function* (
  page: Page
): Effect.fn.Return<void, CommandFailed> {
  yield* step("Signing in did not open the Confirm your sign-in challenge screen.")(() =>
    page.getByRole("heading", { name: "Confirm your sign-in", exact: true }).waitFor()
  )
  const verifyParam = new URL(page.url()).searchParams.get("verify")
  yield* holds({
    ok: verifyParam === "authenticator",
    message: `Second-factor screen opened at ${page.url()} instead of ?verify=authenticator.`
  })
})

/**
 * Drive the Two Factor and Operator Recovery screens in isolated headless Chromium contexts against the live stage.
 *
 * @category programs
 */
export const verifyAuthenticatorScreens = Effect.fn("TrialAuthenticatorScreen.verifyAuthenticatorScreens")(
  function* (input: {
    readonly origin: string
    readonly operatorPassword: Redacted.Redacted<string>
    readonly northlinePassword: Redacted.Redacted<string>
    readonly computeTotp: (uri: string) => Effect.Effect<string, CommandFailed>
  }): Effect.fn.Return<void, CommandFailed | Config.ConfigError, Scope.Scope> {
    const browser = yield* launchTrialChromium("Chromium did not start for authenticator screen checks.")
    const memberContext = yield* step("Chromium could not open the member browser context.")(() => browser.newContext())
    const memberPage = yield* step("Chromium could not open the member page.")(() => memberContext.newPage())
    const operatorContext = yield* step("Chromium could not open the operator browser context.")(() =>
      browser.newContext()
    )
    const operatorPage = yield* step("Chromium could not open the operator page.")(() => operatorContext.newPage())

    // Stage 1: Sign in on screen as Northline member.
    yield* step("Could not open the integration stage in Chromium.")(() => memberPage.goto(input.origin))
    yield* signInOnScreen({ page: memberPage, email: northlineOnly, password: input.northlinePassword })
    yield* step("Signing in as Northline member did not open the signed-in shell.")(() =>
      memberPage.getByRole("button", { name: memberMenuButton }).waitFor()
    )
    yield* Console.log(
      `Screen [sign-in]: typed ${northlineOnly} and password; read "Northline member. Theme and sign out".`
    )

    // Stage 2: Open Authenticator app dialog, read recovery codes and setup key, activate via live TOTP.
    const enrollDialog = yield* openMemberAuthenticator(memberPage)
    const enrollPassword = enrollDialog.getByLabel("Current password", { exact: true })
    yield* step("Authenticator enrollment did not ask for the current password.")(() => enrollPassword.waitFor())
    const priorResets = yield* countOperatorResets(enrollDialog.getByRole("region", { name: "Account activity" }))
    yield* step("Could not fill the current password for authenticator enrollment.")(() =>
      enrollPassword.fill(Redacted.value(input.northlinePassword))
    )
    yield* step("Could not submit Set up authenticator.")(() =>
      enrollDialog.getByRole("button", { name: "Set up authenticator", exact: true }).click()
    )
    yield* step("The authenticator setup key instructions did not appear.")(() =>
      enrollDialog
        .getByText("Add Inventory as a time-based account in your authenticator app using this setup key.", {
          exact: true
        })
        .waitFor()
    )
    const rawSetupKey = yield* step("Could not read the authenticator setup key from the screen.")(() =>
      enrollDialog.locator("code").innerText()
    )
    const setupKey = Str.trim(rawSetupKey)
    yield* holds({
      ok: Str.isNonEmpty(setupKey),
      message: "The authenticator setup screen rendered an empty setup key."
    })
    const rawCodes = yield* step("Could not read the recovery codes from the setup screen.")(() =>
      enrollDialog.locator("ul.font-mono li").allInnerTexts()
    )
    const backupCodes = A.filter(A.map(rawCodes, Str.trim), Str.isNonEmpty)
    yield* holds({
      ok: backupCodes.length === 10,
      message: `The authenticator setup screen showed ${backupCodes.length} recovery codes instead of 10.`
    })
    const firstCodeOption = A.head(backupCodes)
    if (O.isNone(firstCodeOption)) {
      return yield* failed("The authenticator setup screen rendered no first recovery code.")
    }
    const firstCode = firstCodeOption.value
    const totpUri = `otpauth://totp/Inventory?secret=${setupKey}`
    const initialTotp = yield* input.computeTotp(totpUri)
    const confirmTotp = enrollDialog.getByLabel("Code from your authenticator", { exact: true })
    yield* step("Could not enter the initial authenticator TOTP code.")(() => confirmTotp.fill(initialTotp))
    yield* step("Could not click Activate authenticator.")(() =>
      enrollDialog.getByRole("button", { name: "Activate authenticator", exact: true }).click()
    )
    yield* step("The authenticator dialog did not show the enabled confirmation.")(() =>
      enrollDialog.getByRole("status").filter({ hasText: "Your authenticator is now enabled." }).waitFor()
    )
    yield* Console.log(
      `Screen [authenticator-enroll]: opened "Authenticator app", typed current password, read setup key (${setupKey.length} chars) and ${backupCodes.length} recovery codes, typed 6-digit TOTP, read "Your authenticator is now enabled."`
    )
    yield* closeAuthenticatorDialog(enrollDialog)

    // Stage 3: Exercise /?verify=authenticator, single-use recovery code, reuse refusal, and TOTP + Trust this browser.
    yield* signOutMemberMenu(memberPage)
    yield* signInOnScreen({ page: memberPage, email: northlineOnly, password: input.northlinePassword })
    yield* expectTwoFactorChallengeUrl(memberPage)
    yield* step("Could not switch the second-factor screen to recovery code mode.")(() =>
      memberPage.getByRole("button", { name: "Use a recovery code", exact: true }).click()
    )
    const recoveryField = memberPage.getByLabel("Recovery code", { exact: true })
    yield* step("The Recovery code field did not appear.")(() => recoveryField.waitFor())
    yield* step("Trust this browser stayed visible in recovery code mode.")(() =>
      memberPage.getByRole("checkbox", { name: "Trust this browser", exact: true }).waitFor({ state: "hidden" })
    )
    yield* step("Could not enter the first recovery code.")(() => recoveryField.fill(firstCode))
    yield* step("Could not submit the recovery code.")(() =>
      memberPage.getByRole("button", { name: "Sign in", exact: true }).click()
    )
    yield* step("Redeeming the recovery code did not complete sign-in.")(() =>
      memberPage.getByRole("button", { name: memberMenuButton }).waitFor()
    )

    yield* signOutMemberMenu(memberPage)
    yield* signInOnScreen({ page: memberPage, email: northlineOnly, password: input.northlinePassword })
    yield* expectTwoFactorChallengeUrl(memberPage)
    yield* step("Could not switch to recovery code mode to test reuse refusal.")(() =>
      memberPage.getByRole("button", { name: "Use a recovery code", exact: true }).click()
    )
    yield* step("The Recovery code field did not appear on the second sign-in.")(() => recoveryField.waitFor())
    yield* step("Could not enter the reused recovery code.")(() => recoveryField.fill(firstCode))
    yield* step("Could not submit the reused recovery code.")(() =>
      memberPage.getByRole("button", { name: "Sign in", exact: true }).click()
    )
    yield* step("Reusing a recovery code did not show the refusal alert on screen.")(() =>
      memberPage.getByRole("alert").filter({ hasText: "Inventory could not confirm that entry. Try again." }).waitFor()
    )
    yield* step("Could not switch back to the authenticator code form.")(() =>
      memberPage.getByRole("button", { name: "Use authenticator app", exact: true }).click()
    )
    const challengeTotpField = memberPage.getByLabel("Code from your authenticator", { exact: true })
    yield* step("The authenticator code field did not reappear.")(() => challengeTotpField.waitFor())
    yield* step("Could not select Trust this browser.")(() =>
      memberPage.getByRole("checkbox", { name: "Trust this browser", exact: true }).click()
    )
    yield* step("Trust this browser did not enter checked state.")(() =>
      memberPage.locator('#trust-browser[aria-checked="true"]').waitFor()
    )
    const secondTotp = yield* input.computeTotp(totpUri)
    yield* step("Could not fill the TOTP code on the challenge screen.")(() => challengeTotpField.fill(secondTotp))
    yield* step("Could not submit the TOTP code on the challenge screen.")(() =>
      memberPage.getByRole("button", { name: "Sign in", exact: true }).click()
    )
    yield* step("Signing in with TOTP did not open the signed-in shell.")(() =>
      memberPage.getByRole("button", { name: memberMenuButton }).waitFor()
    )
    const enabledDialog = yield* openMemberAuthenticator(memberPage)
    yield* step("The signed-in Authenticator dialog did not show the enabled summary.")(() =>
      enabledDialog
        .getByText("Your authenticator is enabled. If you lose it, sign in with a recovery code.", { exact: true })
        .waitFor()
    )
    yield* closeAuthenticatorDialog(enabledDialog)
    yield* Console.log(
      `Screen [authenticator-challenge]: redirected to /?verify=authenticator ("Confirm your sign-in"), redeemed 1 recovery code, refused reused recovery code ("Inventory could not confirm that entry. Try again."), checked "Trust this browser", signed in with TOTP, and read "Your authenticator is enabled. If you lose it, sign in with a recovery code."`
    )

    // Stage 4: Sign in as the organization-less named operator, open Authenticator app, review and reset Northline member.
    yield* step("Could not open the integration stage in the operator browser.")(() => operatorPage.goto(input.origin))
    yield* signInOnScreen({ page: operatorPage, email: operator, password: input.operatorPassword })
    yield* step("The operator account did not open Create your organization.")(() =>
      operatorPage.getByRole("heading", { name: "Create your organization", exact: true }).waitFor()
    )
    const operatorAuthButton = operatorPage.getByRole("button", { name: "Authenticator app", exact: true })
    yield* step("The organization-less operator screen did not offer Authenticator app.")(() =>
      operatorAuthButton.waitFor()
    )
    yield* step("Could not click Authenticator app on the operator screen.")(() => operatorAuthButton.click())
    const opDialog = operatorPage.getByRole("dialog", { name: "Authenticator app" })
    yield* step("The operator Authenticator app dialog did not open.")(() => opDialog.waitFor())
    yield* step("The operator dialog did not offer Review another member’s authenticator.")(() =>
      opDialog.getByRole("heading", { name: "Review another member’s authenticator", exact: true }).waitFor()
    )
    yield* step("Could not enter Northline member's address in the review lookup.")(() =>
      opDialog.getByLabel("Member’s account email", { exact: true }).fill(northlineOnly)
    )
    yield* step("Could not submit Review account.")(() =>
      opDialog.getByRole("button", { name: "Review account", exact: true }).click()
    )
    const reviewed = opDialog.getByRole("region", { name: "Reviewed account" })
    yield* step("The Reviewed account section did not open.")(() => reviewed.waitFor())
    yield* Effect.all(
      [
        step("The Reviewed account section did not show Northline member's name.")(() =>
          reviewed.getByRole("heading", { name: "Northline member", exact: true }).waitFor()
        ),
        step("The Reviewed account section did not show Northline member's email.")(() =>
          reviewed.getByText(northlineOnly, { exact: true }).waitFor()
        ),
        step("The Reviewed account section did not show the reset warning.")(() =>
          reviewed
            .getByText("Resetting signs Northline member out on every browser and clears their trusted browsers.", {
              exact: true
            })
            .waitFor()
        )
      ],
      { concurrency: 3 }
    )
    yield* step("Could not check the operator identity-verification box.")(() =>
      reviewed.getByRole("checkbox", { name: /I verified this member’s identity/ }).click()
    )
    yield* step("The operator verification checkbox did not become checked.")(() =>
      reviewed.locator('#verified-recovery-member[aria-checked="true"]').waitFor()
    )
    yield* step("Could not submit Reset authenticator for Northline member.")(() =>
      reviewed.getByRole("button", { name: "Reset authenticator for Northline member", exact: true }).click()
    )
    yield* step("The operator dialog did not confirm the authenticator reset.")(() =>
      reviewed.getByRole("status").filter({ hasText: "Northline member’s authenticator was reset." }).waitFor()
    )
    const reviewedActivity = reviewed.getByRole("region", { name: "Account activity" })
    const reviewedResetItems = reviewedActivity.getByRole("listitem").filter({ hasText: resetEntryText })
    yield* step("The reviewed member's Account activity did not show the new operator reset entry.")(() =>
      reviewedResetItems.nth(priorResets).waitFor()
    )
    const reviewedCount = yield* step("Could not count the reviewed member's Account activity entries.")(() =>
      reviewedResetItems.count()
    )
    yield* holds({
      ok: reviewedCount === priorResets + 1,
      message: `Reviewed member activity showed ${reviewedCount} reset entries instead of ${priorResets + 1}.`
    })
    yield* closeAuthenticatorDialog(opDialog)
    yield* step("Could not sign the operator out cleanly.")(() =>
      operatorPage.getByRole("button", { name: "Sign out", exact: true }).click()
    )
    yield* step("Operator sign-out did not return to the sign-in screen.")(() =>
      operatorPage.getByLabel("Email or username", { exact: true }).waitFor()
    )
    yield* Console.log(
      `Screen [operator-recovery]: signed in as ${operator} ("Create your organization"), opened "Authenticator app", reviewed "${northlineOnly}", checked verification box, clicked "Reset authenticator for Northline member", read "Northline member’s authenticator was reset." and ${reviewedCount} "${resetEntryText}" entries.`
    )

    // Stage 5: Reload recovered member browser, verify session ended, bypass 2FA on fresh sign-in, read Account activity.
    yield* step("Could not reload Northline member's browser after operator reset.")(() => memberPage.reload())
    yield* step("Reloading Northline member's browser did not return to the sign-in screen.")(() =>
      memberPage.getByLabel("Email or username", { exact: true }).waitFor()
    )
    yield* signInOnScreen({ page: memberPage, email: northlineOnly, password: input.northlinePassword })
    yield* step("Recovered Northline member could not sign in without a second factor.")(() =>
      memberPage.getByRole("button", { name: memberMenuButton }).waitFor()
    )
    yield* holds({
      ok: new URL(memberPage.url()).searchParams.get("verify") === null,
      message: `Recovered Northline member remained on challenge URL ${memberPage.url()}.`
    })
    const recoveredDialog = yield* openMemberAuthenticator(memberPage)
    yield* step("Recovered member dialog did not return to password enrollment.")(() =>
      recoveredDialog.getByLabel("Current password", { exact: true }).waitFor()
    )
    const recoveredActivity = recoveredDialog.getByRole("region", { name: "Account activity" })
    const recoveredResetItems = recoveredActivity.getByRole("listitem").filter({ hasText: resetEntryText })
    yield* step("Recovered member Account activity did not display the new reset entry.")(() =>
      recoveredResetItems.nth(priorResets).waitFor()
    )
    const recoveredCount = yield* step("Could not count recovered member Account activity entries.")(() =>
      recoveredResetItems.count()
    )
    yield* holds({
      ok: recoveredCount === priorResets + 1,
      message: `Recovered member activity showed ${recoveredCount} reset entries instead of ${priorResets + 1}.`
    })
    const timeTag = recoveredResetItems.first().locator("time")
    const momentText = yield* step("The Account activity entry showed no formatted timestamp.")(() =>
      timeTag.innerText()
    )
    const momentIso = yield* step("The Account activity entry carried no datetime attribute.")(() =>
      timeTag.getAttribute("datetime")
    )
    if (!P.isString(momentIso) || Str.isEmpty(Str.trim(momentIso)) || Str.isEmpty(Str.trim(momentText))) {
      return yield* failed("The newest Account activity timestamp was empty.")
    }
    yield* closeAuthenticatorDialog(recoveredDialog)
    yield* signOutMemberMenu(memberPage)
    yield* Console.log(
      `Screen [member-recovered]: reloading member browser returned to sign-in; signing in again bypassed second factor; opening "Authenticator app" showed "Current password" enrollment form and ${recoveredCount} "${resetEntryText}" entries with timestamp "${Str.trim(momentText)}" (${momentIso}).`
    )
  }
)
