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
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { Locator, Page } from "playwright-core"

import type { CommandFailed } from "../../Cli.errors.ts"
import { step } from "../Journey/Journey.service.ts"
import {
  launchTrialChromium,
  leaveSecurity,
  openSecurity,
  signInOnScreen,
  signOutAccountMenu
} from "./TrialBrowser.task.ts"
import { failed, holds, northlineOnly, operator } from "./TrialSite.task.ts"

const waitingHeading = "An operator or an admin adds you to an organization"
const memberMenuButton = /^Northline member\. Settings, theme and sign out$/
const resetEntryText = "Trial operator reset the authenticator."

const signOutMemberMenu = (page: Page) => signOutAccountMenu({ page, menuButton: memberMenuButton })

const openMemberAuthenticator = (page: Page) =>
  openSecurity({ page, menuButton: memberMenuButton, item: "Authenticator app" })

const beginEnrollment = (panel: Locator) =>
  step("Could not start authenticator setup.")(() =>
    panel.getByRole("button", { name: "Set up authenticator", exact: true }).click()
  )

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
  const path = new URL(page.url()).pathname
  yield* holds({
    ok: path === "/sign-in/second-factor",
    message: `Second-factor step opened at ${page.url()} instead of /sign-in/second-factor.`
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
      `Screen [sign-in]: typed ${northlineOnly} and password; read "Northline member. Settings, theme and sign out".`
    )

    // Stage 2: Open Authenticator app panel, read recovery codes and setup key, activate via live TOTP.
    const enrollPanel = yield* openMemberAuthenticator(memberPage)
    yield* beginEnrollment(enrollPanel)
    const enrollPassword = enrollPanel.getByLabel("Current password", { exact: true })
    yield* step("Authenticator enrollment did not ask for the current password.")(() => enrollPassword.waitFor())
    const priorResets = yield* countOperatorResets(enrollPanel.getByRole("region", { name: "Account activity" }))
    yield* step("Could not fill the current password for authenticator enrollment.")(() =>
      enrollPassword.fill(Redacted.value(input.northlinePassword))
    )
    yield* step("Could not continue to setup.")(() =>
      enrollPanel.getByRole("button", { name: "Continue to setup", exact: true }).click()
    )
    yield* step("The authenticator setup key instructions did not appear.")(() =>
      enrollPanel
        .getByText("Scan this QR code with your authenticator app.", {
          exact: true
        })
        .waitFor()
    )
    const rawSetupKey = yield* step("Could not read the authenticator setup key from the screen.")(() =>
      enrollPanel.locator("code").innerText()
    )
    const setupKey = Str.trim(rawSetupKey)
    yield* holds({
      ok: Str.isNonEmpty(setupKey),
      message: "The authenticator setup screen rendered an empty setup key."
    })
    const totpUri = `otpauth://totp/Inventory?secret=${setupKey}`
    const initialTotp = yield* input.computeTotp(totpUri)
    const confirmTotp = enrollPanel.getByLabel("Code from your authenticator", { exact: true })
    yield* step("Could not enter the initial authenticator TOTP code.")(() => confirmTotp.fill(initialTotp))
    yield* step("Could not click Activate authenticator.")(() =>
      enrollPanel.getByRole("button", { name: "Activate authenticator", exact: true }).click()
    )
    yield* step("Activation did not show recovery codes.")(() =>
      enrollPanel.getByRole("heading", { name: "Save your recovery codes" }).waitFor()
    )
    const rawCodes = yield* step("Could not read the recovery codes from the setup screen.")(() =>
      enrollPanel.locator("ul.font-mono li").allInnerTexts()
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
    yield* step("Could not finish saving the recovery codes.")(() =>
      enrollPanel.getByRole("button", { name: "Done", exact: true }).click()
    )
    yield* step("Security did not confirm activation.")(() =>
      enrollPanel.getByText("Your authenticator is enabled.", { exact: false }).waitFor()
    )
    yield* Console.log(
      `Screen [authenticator-enroll]: opened "Authenticator app", typed current password, read setup key (${setupKey.length} chars) and ${backupCodes.length} recovery codes, typed 6-digit TOTP, verified activation.`
    )
    yield* leaveSecurity(memberPage)

    // Stage 3: Exercise /sign-in/second-factor, single-use recovery code, reuse refusal, and TOTP + Trust this browser.
    yield* signOutMemberMenu(memberPage)
    yield* signInOnScreen({ page: memberPage, email: northlineOnly, password: input.northlinePassword })
    yield* expectTwoFactorChallengeUrl(memberPage)
    yield* step("Could not switch the second-factor screen to recovery code mode.")(() =>
      memberPage.getByRole("button", { name: "Use a recovery code", exact: true }).click()
    )
    const recoveryField = memberPage.getByLabel("Recovery code", { exact: true })
    yield* step("The Recovery code field did not appear.")(() => recoveryField.waitFor())
    yield* step("Trust this browser stayed visible in recovery code mode.")(() =>
      memberPage
        .getByRole("checkbox", { name: "Trust this browser for 30 days", exact: true })
        .waitFor({ state: "hidden" })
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
      memberPage
        .getByRole("alert")
        .filter({ hasText: "That recovery code is wrong or was already used. Each recovery code works once." })
        .waitFor()
    )
    yield* step("Could not switch back to the authenticator code form.")(() =>
      memberPage.getByRole("button", { name: "Use your authenticator app", exact: true }).click()
    )
    const challengeTotpField = memberPage.getByLabel("Code from your authenticator", { exact: true })
    yield* step("The authenticator code field did not reappear.")(() => challengeTotpField.waitFor())
    yield* step("Could not select Trust this browser.")(() =>
      memberPage.getByRole("checkbox", { name: "Trust this browser for 30 days", exact: true }).click()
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
    const enabledPanel = yield* openMemberAuthenticator(memberPage)
    yield* step("The signed-in Authenticator panel did not show the enabled summary.")(() =>
      enabledPanel
        .getByText("Your authenticator is enabled. If you lose it, sign in with a recovery code.", { exact: true })
        .waitFor()
    )
    yield* leaveSecurity(memberPage)
    yield* Console.log(
      `Screen [authenticator-challenge]: moved to /sign-in/second-factor ("Confirm your sign-in"), redeemed 1 recovery code, refused reused recovery code ("That recovery code is wrong or was already used. Each recovery code works once."), checked "Trust this browser", signed in with TOTP, and read "Your authenticator is enabled. If you lose it, sign in with a recovery code."`
    )

    // Stage 4: Sign in as the organization-less named operator, open Authenticator app, review and reset Northline member.
    yield* step("Could not open the integration stage in the operator browser.")(() => operatorPage.goto(input.origin))
    yield* signInOnScreen({ page: operatorPage, email: operator, password: input.operatorPassword })
    yield* step("The operator account did not open the page that waits for an organization.")(() =>
      operatorPage.getByRole("heading", { name: waitingHeading, exact: true }).waitFor()
    )
    const opPanel = yield* openSecurity({ page: operatorPage, item: "Authenticator app" })
    yield* step("The operator panel did not offer Review another member’s authenticator.")(() =>
      opPanel.getByRole("heading", { name: "Review another member’s authenticator", exact: true }).waitFor()
    )
    yield* step("Could not enter Northline member's address in the review lookup.")(() =>
      opPanel.getByLabel("Member’s account email", { exact: true }).fill(northlineOnly)
    )
    yield* step("Could not submit Review account.")(() =>
      opPanel.getByRole("button", { name: "Review account", exact: true }).click()
    )
    const reviewed = opPanel.getByRole("region", { name: "Reviewed account" })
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
    yield* step("The operator panel did not confirm the authenticator reset.")(() =>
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
    yield* leaveSecurity(operatorPage)
    yield* step("Could not sign the operator out cleanly.")(() =>
      operatorPage.getByRole("button", { name: "Sign out", exact: true }).click()
    )
    yield* step("Operator sign-out did not return to the sign-in screen.")(() =>
      operatorPage.getByLabel("Email or username", { exact: true }).waitFor()
    )
    yield* Console.log(
      `Screen [operator-recovery]: signed in as ${operator} ("${waitingHeading}"), opened "Authenticator app", reviewed "${northlineOnly}", checked verification box, clicked "Reset authenticator for Northline member", read "Northline member’s authenticator was reset." and ${reviewedCount} "${resetEntryText}" entries.`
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
      ok: new URL(memberPage.url()).pathname !== "/sign-in/second-factor",
      message: `Recovered Northline member remained on challenge URL ${memberPage.url()}.`
    })
    const recoveredPanel = yield* openMemberAuthenticator(memberPage)
    yield* beginEnrollment(recoveredPanel)
    yield* step("Recovered member panel did not return to password enrollment.")(() =>
      recoveredPanel.getByLabel("Current password", { exact: true }).waitFor()
    )
    const recoveredActivity = recoveredPanel.getByRole("region", { name: "Account activity" })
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
    yield* leaveSecurity(memberPage)
    yield* signOutMemberMenu(memberPage)
    yield* Console.log(
      `Screen [member-recovered]: reloading member browser returned to sign-in; signing in again bypassed second factor; opening "Authenticator app" showed "Current password" enrollment form and ${recoveredCount} "${resetEntryText}" entries with timestamp "${Str.trim(momentText)}" (${momentIso}).`
    )
  }
)
