/**
 * Browser operations for a member's passkeys.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Atom from "effect/reactivity/Atom"

import { memberPasskeys } from "@beep/better-auth/Client"
import { SignInOutcome } from "@beep/better-auth/ClientSchema"
import { perKey } from "@beep/browser/PerKey"

import * as SignInState from "../SignIn/SignIn.state.ts"
import { signInCard } from "../SignIn/SignInCard.atoms.ts"
import { withFreshSignIn } from "./FreshSignIn.atoms.ts"
import { refreshSession } from "./Session.atoms.ts"

/**
 * Whether the member opened passkey settings.
 *
 * @category constants
 */
export const passkeysOpen = Atom.make(false)

/**
 * The current session's passkeys. Each opening fetches the list for the member who opened the dialog.
 *
 * @category constants
 */
export const passkeySettingsOf = perKey((_member: string) => {
  const list = Atom.make(() => memberPasskeys.list)
  return {
    list,
    add: Atom.fn((name: string, get) =>
      memberPasskeys.add(name).pipe(
        withFreshSignIn,
        Effect.tap(() => Effect.sync(() => get.refresh(list)))
      )
    ).pipe(Atom.keepAlive),
    remove: Atom.fn((id: string, get) =>
      memberPasskeys.remove(id).pipe(Effect.tap(() => Effect.sync(() => get.refresh(list))))
    )
  }
})

/**
 * Ask the browser to verify a passkey and refresh Inventory's signed-in member.
 *
 * @category constants
 */
export const signInWithPasskey = Atom.fn((_: void, get) =>
  memberPasskeys.signIn.pipe(
    Effect.map(
      SignInOutcome.match({
        SignedIn: () => get.set(refreshSession, undefined),
        SecondFactorAsked: ({ methods }) =>
          get.set(signInCard, SignInState.Message.cases.SecondFactorAsked.make({ methods }))
      })
    )
  )
).pipe(Atom.keepAlive)
