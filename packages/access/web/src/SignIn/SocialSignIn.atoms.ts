/**
 * Google and Microsoft sign-in, and the Google One Tap prompt, for the signed-out page.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Atom from "effect/reactivity/Atom"

import { promptOneTap } from "@beep/better-auth/Client"
import { perKey } from "@beep/browser/PerKey"

import { location } from "@inventory/ui/Route.atoms"

import { signInSocial } from "../Access/Auth.browser.ts"
import { withPageContext } from "../Access/PageContext.runtime.ts"
import type { SocialProvider } from "./SocialSignIn.catalog.ts"
import { socialReturnProblem } from "./SocialSignIn.rules.ts"

const idlePrompt = Atom.make(Effect.void)

const promptOf = perKey((clientId: string) => Atom.make(withPageContext(promptOneTap(clientId))))

/**
 * Show Google One Tap when the site published a Google client id. With none, nothing is asked.
 *
 * @category constructors
 */
export const googleOneTapPrompt = (clientId: O.Option<string>) =>
  O.match(clientId, { onNone: () => idlePrompt, onSome: (id) => promptOf(id) })

/**
 * Send the person to the provider. The server links only an existing verified account.
 *
 * @category programs
 */
export const signInWithSocial = Atom.fn((provider: SocialProvider) => withPageContext(signInSocial(provider)))

/**
 * The provider error on the address, after a callback returns to this page.
 *
 * @category constants
 */
export const socialReturn = Atom.readable((get) =>
  P.isUndefined(globalThis.window) ? O.none() : socialReturnProblem(get(location).params)
)
