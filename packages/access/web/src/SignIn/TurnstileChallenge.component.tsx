/**
 * Display the provider challenge on sites with a configured public widget.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import type { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"

import { signInLabels } from "./SignInWords.atoms.ts"

type TurnstileChallengeProps = { readonly features: O.Option<SignInFeatures> }

/**
 * One verification frame serves every sign-in form on this page.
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
