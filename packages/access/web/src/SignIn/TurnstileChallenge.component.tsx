/**
 * Display the provider challenge on sites with a public widget configured in {@link SignInFeatures}.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import type { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"

import { signInLabels } from "./SignInWords.atoms.ts"

type TurnstileChallengeProps = { readonly features: O.Option<SignInFeatures> }

/**
 * One verification frame serves every sign-in form on this page. The frame appears only when {@link SignInFeatures} includes a widget site key.
 *
 * @category constructors
 */
export function TurnstileChallenge({ features }: TurnstileChallengeProps) {
  const say = useAtomValue(signInLabels)
  if (
    features.pipe(
      O.flatMap((offered) => offered.widgetSiteKey),
      O.isNone
    )
  )
    return null
  return (
    <iframe
      data-sign-in-verification=""
      title={say("SecondFactorTitle")}
      src="/api/sign-in-challenge"
      className="mb-3 h-24 w-full border-0"
    />
  )
}
