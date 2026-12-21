/**
 * The signed-in account's username and email settings.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import type { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { readerWording } from "@inventory/client/Reader.atoms"

import { ChangeEmailSettings } from "./ChangeEmail.component.tsx"
import { profileSettingsBook } from "./ProfileSettings.catalog.ts"
import { ProfileVerifyAddress } from "./ProfileVerifyAddress.component.tsx"
import { sessionView } from "./Session.atoms.ts"
import { UsernameSettings } from "./Username.component.tsx"

type ProfileSettingsProps = { readonly features: O.Option<SignInFeatures> }

/**
 * Show the current email and offer username, email verification and email change in place.
 * {@link UsernameSettings} handles the username. With an email from {@link sessionView},
 * {@link ProfileVerifyAddress} appears when {@link SignInFeatures} enables `emailCode` or
 * `profileVerification`. {@link ChangeEmailSettings} requires both an email and `emailCode`.
 *
 * @category constructors
 */
export function ProfileSettings({ features }: ProfileSettingsProps) {
  const { email } = useAtomValue(sessionView)
  const say = useAtomValue(readerWording).say(profileSettingsBook)
  const emailCodes = O.exists(features, (site) => O.contains(site.emailCode, true))
  const verification = O.exists(features, (site) => O.contains(site.profileVerification, true))
  return (
    <div className="grid gap-8">
      <UsernameSettings />
      <section className="grid gap-4" aria-labelledby="profile-email">
        <div className="grid gap-1">
          <h2 id="profile-email" className="font-semibold">
            {say("EmailTitle")}
          </h2>
          <p className="text-sm wrap-anywhere">
            {O.match(email, { onNone: () => say("NoEmail"), onSome: Redacted.value })}
          </p>
        </div>
        {(emailCodes || verification) && O.isSome(email) ? <ProfileVerifyAddress email={email.value} /> : null}
        {emailCodes && O.isSome(email) ? <ChangeEmailSettings email={email.value} /> : null}
      </section>
    </div>
  )
}
