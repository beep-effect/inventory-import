/**
 * {@link passkeySettingsOf} lists, adds and removes a member's passkeys in Security settings.
 * {@link signInWithPasskey} signs in with one. Both use {@link memberPasskeys}.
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
import { accountChangeCompleted } from "./Session.atoms.ts"

/**
 * List and manage passkeys through {@link memberPasskeys} for the member whose Security settings are open.
 * Adding a passkey uses {@link withFreshSignIn} if the server requires another sign-in.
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
 * Verify a passkey through {@link memberPasskeys}. A completed sign-in refreshes the member through
 * {@link accountChangeCompleted}. A second-factor request goes to {@link signInCard} instead.
 *
 * @category constants
 */
export const signInWithPasskey = Atom.fn((_: void, get) =>
  memberPasskeys.signIn.pipe(
    Effect.map(
      SignInOutcome.match({
        SignedIn: () => get.set(accountChangeCompleted, undefined),
        SecondFactorAsked: ({ methods }) =>
          get.set(signInCard, SignInState.Message.cases.SecondFactorAsked.make({ methods }))
      })
    )
  )
).pipe(Atom.keepAlive)
