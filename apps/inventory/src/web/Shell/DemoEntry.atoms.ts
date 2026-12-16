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

const mayRedeem = (input: {
  readonly trusted: boolean
  readonly checking: boolean
  readonly current: DemoSignIn
  readonly answer: Atom.Type<typeof session>
}) => {
  if (!input.trusted || input.checking) return false
  if (DemoSignIn.is.Opening(input.current) || DemoSignIn.is.Opened(input.current)) return false
  const answer = input.answer
  if (!AsyncResult.isSuccess(answer) || answer.waiting) return false
  return SessionState.guards.SignedOut(answer.value) && O.contains(answer.value.features.demoLinks, true)
}

/**
 * Redeem only on a trusted press after the session check has completed.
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
          registry.set(openedSession, O.some(opened))
          registry.set(refreshSession, undefined)
          registry.set(demoRedemption, DemoSignIn.Enum.Opened)
        }
      })
    )
  })
)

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
      Effect.asVoid,
      Effect.mapError(() => DemoSignIn.Enum.Unavailable)
    )
  })
)
