/**
 * Google and Microsoft buttons, and the Google prompt, when those providers are configured.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomMount, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { readerWording } from "@inventory/client/Reader.atoms"
import { Button } from "@inventory/ui/components/button"

import { socialSignInRefused } from "../Access/AuthWords.data.ts"
import { LastLoginHint } from "./LastLoginHint.component.tsx"
import { googleOneTapPrompt, signInWithSocial, socialReturn } from "./SocialSignIn.atoms.ts"
import { SocialProvider, socialProviderBook } from "./SocialSignIn.catalog.ts"

type SocialSignInProps = { readonly features: O.Option<SignInFeatures> }

/**
 * Offer each configured provider. One Tap appears for Google and a dismissed prompt leaves this form.
 *
 * @category constructors
 */
export function SocialSignIn({ features }: SocialSignInProps) {
  const words = useAtomValue(readerWording)
  const [result, start] = useAtom(signInWithSocial)
  const returned = useAtomValue(socialReturn)
  const clientId = O.flatMap(features, (site) => site.googleClientId)
  const microsoft = O.exists(features, (site) => O.contains(site.microsoft, true))
  useAtomMount(googleOneTapPrompt(clientId))
  if (O.isNone(clientId) && !microsoft) return null
  const refused = AsyncResult.isFailure(result) || O.isSome(returned)
  return (
    <div className="grid gap-2">
      {O.match(clientId, {
        onNone: () => null,
        onSome: () => (
          <div>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={result.waiting}
              onClick={() => start(SocialProvider.Enum.google)}
            >
              {words.say(SocialProvider.Enum.google, socialProviderBook)}
            </Button>
            <LastLoginHint method="google" />
          </div>
        )
      })}
      {microsoft ? (
        <div>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={result.waiting}
            onClick={() => start(SocialProvider.Enum.microsoft)}
          >
            {words.say(SocialProvider.Enum.microsoft, socialProviderBook)}
          </Button>
          <LastLoginHint method="microsoft" />
        </div>
      ) : null}
      {refused ? (
        <p role="alert" className="text-sm">
          {socialSignInRefused}
        </p>
      ) : null}
    </div>
  )
}
