/**
 * {@link SocialSignIn} shows the configured provider buttons, and the Google prompt, when those providers are configured.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/provider-button.tsx#L1

import { useAtom, useAtomMount, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"

import type { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { readerWording } from "@inventory/client/Reader.atoms"
import { Button } from "@inventory/ui/components/button"

import { LastLoginHint } from "./LastLoginHint.component.tsx"
import { googleOneTapPrompt, signInWithSocial, socialReturn } from "./SocialSignIn.atoms.ts"
import {
  SocialProvider,
  SocialSignInProblem,
  socialProviderBook,
  socialSignInProblemBook
} from "./SocialSignIn.catalog.ts"

type SocialSignInProps = { readonly features: O.Option<SignInFeatures> }

/**
 * Offer each provider configured by {@link SignInFeatures}. {@link googleOneTapPrompt} shows One Tap for Google.
 * Dismissing the prompt leaves the form in place.
 *
 * @category constructors
 */
export function SocialSignIn({ features }: SocialSignInProps) {
  const words = useAtomValue(readerWording)
  const [result, start] = useAtom(signInWithSocial)
  const returned = useAtomValue(socialReturn)
  const clientId = O.flatMap(features, (site) => site.googleClientId)
  const microsoft = O.exists(features, (site) => O.contains(site.microsoft, true))
  const discord = O.exists(features, (site) => site.discord)
  useAtomMount(googleOneTapPrompt(clientId))
  if (O.isNone(clientId) && !microsoft && !discord) return null
  const problem = result.waiting
    ? O.none()
    : AsyncResult.match(result, {
        onInitial: () => returned,
        onSuccess: () => O.none(),
        onFailure: () =>
          O.some(
            result.pipe(
              AsyncResult.error,
              O.exists((error) => BetterAuthRefused.is(error) && O.contains(error.code, "BANNED_USER"))
            )
              ? SocialSignInProblem.Enum.Banned
              : SocialSignInProblem.Enum.Unavailable
          )
      })
  return (
    <div className="grid gap-2">
      {O.match(clientId, {
        onNone: () => null,
        onSome: () => (
          <Button
            type="button"
            variant="outline"
            size="touch"
            className="w-full"
            disabled={result.waiting}
            onClick={() => start(SocialProvider.Enum.google)}
          >
            <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="currentColor">
              <path d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.7 4.7 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.2 3-7.3z" />
              <path d="M12 22c2.7 0 5-.9 6.6-2.5L15.4 17a6 6 0 0 1-9-3.2H3.1v2.6A10 10 0 0 0 12 22z" />
              <path d="M6.4 13.8a6 6 0 0 1 0-3.6V7.6H3.1a10 10 0 0 0 0 8.8l3.3-2.6z" />
              <path d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A9.5 9.5 0 0 0 12 2a10 10 0 0 0-8.9 5.6l3.3 2.6A6 6 0 0 1 12 6z" />
            </svg>
            {words.say(SocialProvider.Enum.google, socialProviderBook)}
            <LastLoginHint method="google" />
          </Button>
        )
      })}
      {microsoft ? (
        <Button
          type="button"
          variant="outline"
          size="touch"
          className="w-full"
          disabled={result.waiting}
          onClick={() => start(SocialProvider.Enum.microsoft)}
        >
          <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="currentColor">
            <path d="M2 2h9v9H2zM13 2h9v9h-9zM2 13h9v9H2zM13 13h9v9h-9z" />
          </svg>
          {words.say(SocialProvider.Enum.microsoft, socialProviderBook)}
          <LastLoginHint method="microsoft" />
        </Button>
      ) : null}
      {discord ? (
        <Button
          type="button"
          variant="outline"
          size="touch"
          className="w-full"
          disabled={result.waiting}
          onClick={() => start(SocialProvider.Enum.discord)}
        >
          {words.say(SocialProvider.Enum.discord, socialProviderBook)}
          <LastLoginHint method="discord" />
        </Button>
      ) : null}
      {O.isSome(problem) ? (
        <p role="alert" className="text-sm text-destructive">
          {words.say(problem.value, socialSignInProblemBook)}
        </p>
      ) : null}
    </div>
  )
}
