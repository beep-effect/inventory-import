/**
 * Track the deliberate sign-in request from an emailed demo link.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { memberPasskeys } from "@beep/better-auth/Client"

import { SessionState } from "@inventory/access-contract/Session/SessionState.read"
import type { DemoSession } from "@inventory/access-contract/Session/values/DemoSession.value"
import { AccountOnlySession } from "@inventory/access-contract/Session/values/DemoSession.value"
import { redeemDemoLink } from "@inventory/access-web/Session/DemoLink.browser"
import {
  refreshSession,
  session,
  sessionView,
  signedInAsked,
  stalePage
} from "@inventory/access-web/Session/Session.atoms"
import { DemoSignIn } from "@inventory/access-web/Session/values/DemoSignIn.value"
import { SessionView } from "@inventory/access-web/Session/values/SessionView.value"
import { demoSampleFor } from "@inventory/catalog-web/Upload/DemoSample.atoms"
import { memberKey } from "@inventory/client/Member.atoms"

import { demoEntry, forgetDemoEntry } from "./DemoLaunch.browser.ts"

const openedSession = Atom.make(O.none<DemoSession>()).pipe(Atom.keepAlive)

/**
 * Browser progress without a link or an address.
 *
 * @category constants
 */
export const demoRedemption = Atom.make<DemoSignIn>(DemoSignIn.Enum.Idle).pipe(Atom.keepAlive)

/**
 * Only the member who redeemed the invitation may receive the sample or enroll a passkey.
 *
 * @category constants
 */
export const currentDemo = Atom.make((get) => {
  const member = get(memberKey)
  return O.filter(get(openedSession), (opened) => O.contains(member, opened.member))
})

/**
 * The launch is over, even if the workspace remounts.
 *
 * @category constants
 */
export const demoClosed = Atom.make(false).pipe(Atom.keepAlive)

/**
 * The session matched and the workspace may be displayed.
 *
 * @category constants
 */
export const demoEntered = Atom.make(false).pipe(Atom.keepAlive)

/**
 * Forget the link and receipt without disturbing the member's saved progress or sample.
 *
 * @category programs
 */
export const dismissDemo = Atom.fnSync((_: void, get) => {
  forgetDemoEntry()
  get.set(demoClosed, true)
  get.set(openedSession, O.none())
})

const disabled = Atom.map(sessionView, (view) => O.exists(view.features, (site) => !O.contains(site.demoLinks, true)))

const settled = Atom.readable((get) => {
  if (get(signedInAsked) || O.isSome(get(stalePage))) return false
  const view = get(sessionView)
  return SessionView.guards.Ready(view) && O.isNone(view.error)
})

/**
 * Advance only once the current session has settled, or dismiss a link on a site without invitations.
 *
 * @category constants
 */
export const demoReady = Atom.readable((get) => {
  if (get(demoClosed) || get(demoEntered)) return false
  if (get(disabled)) return true
  return get(settled) && O.isSome(get(currentDemo))
})

/**
 * Offer a first import only to the verified member, before closing or showing the passkey dialog.
 *
 * @category programs
 */
export const enterDemo = Atom.fnSync((ready: boolean, { registry }) => {
  if (!ready || !registry.get(demoReady)) return
  if (registry.get(disabled)) return registry.set(dismissDemo, undefined)
  const opened = registry.get(currentDemo)
  if (O.isNone(opened)) return
  registry.set(demoEntered, true)
  if (!opened.value.firstUse) return registry.set(dismissDemo, undefined)
  registry.set(demoSampleFor, O.some(opened.value.member))
  const passkey = O.exists(registry.get(sessionView).features, (site) => O.contains(site.passkey, true))
  if (!passkey) registry.set(dismissDemo, undefined)
})

const acceptsDemoLink = (answer: Atom.Type<typeof session>) => {
  if (!AsyncResult.isSuccess(answer) || answer.waiting) return false
  return SessionState.guards.SignedOut(answer.value) && O.contains(answer.value.features.demoLinks, true)
}

const mayRedeem = (input: {
  readonly trusted: boolean
  readonly checking: boolean
  readonly current: DemoSignIn
  readonly answer: Atom.Type<typeof session>
}) => {
  if (!input.trusted || input.checking) return false
  if (DemoSignIn.is.Opening(input.current) || DemoSignIn.is.Opened(input.current)) return false
  return acceptsDemoLink(input.answer)
}

/**
 * Redeem only on a trusted press after the session check has completed. The opening message replaces the button,
 * so the request must outlive its last subscriber until the site answers.
 *
 * @category programs
 */
export const openDemo = Atom.fn((trusted: boolean, get) =>
  Effect.suspend(() => {
    const { registry } = get
    const entry = demoEntry()
    const allowed = mayRedeem({
      trusted,
      checking: registry.get(signedInAsked),
      current: registry.get(demoRedemption),
      answer: registry.get(session)
    })
    if (!allowed || O.isNone(entry)) return Effect.void
    registry.set(demoRedemption, DemoSignIn.Enum.Opening)
    return redeemDemoLink(entry.value).pipe(
      Effect.match({
        onFailure: (state) => {
          if (DemoSignIn.is.InvalidLink(state) || DemoSignIn.is.AccountOpen(state)) forgetDemoEntry()
          if (DemoSignIn.is.AccountOpen(state)) registry.refresh(session)
          registry.set(demoRedemption, state)
        },
        onSuccess: (opened) => {
          forgetDemoEntry()
          if (AccountOnlySession.is(opened)) registry.set(dismissDemo, undefined)
          else registry.set(openedSession, O.some(opened))
          registry.set(refreshSession, undefined)
          registry.set(demoRedemption, DemoSignIn.Enum.Opened)
        }
      })
    )
  })
).pipe(Atom.keepAlive)

/**
 * Offer passkey registration only after the first-use session resolves to the expected member.
 *
 * @category programs
 */
export const addDemoPasskey = Atom.fn((_: void, get) =>
  Effect.suspend(() => {
    const { registry } = get
    const view = registry.get(sessionView)
    const invited = O.exists(registry.get(currentDemo), (opened) => opened.firstUse)
    if (!invited || !SessionView.guards.Ready(view)) return Effect.fail(DemoSignIn.Enum.Unavailable)
    if (registry.get(signedInAsked) || O.isSome(registry.get(stalePage)))
      return Effect.fail(DemoSignIn.Enum.Unavailable)
    if (!O.exists(view.features, (site) => O.contains(site.passkey, true)))
      return Effect.fail(DemoSignIn.Enum.Unavailable)
    return memberPasskeys.add("Inventory import").pipe(
      Effect.tap(() => Effect.sync(() => registry.set(dismissDemo, undefined))),
      Effect.asVoid,
      Effect.mapError(() => DemoSignIn.Enum.Unavailable)
    )
  })
)
