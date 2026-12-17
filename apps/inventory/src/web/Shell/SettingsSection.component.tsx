/**
 * Settings panels available to the signed-in account on this stage.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import { AccountSessions } from "@inventory/access-web/Session/AccountSessions.component"
import { AuthenticatorSettings } from "@inventory/access-web/Session/Authenticator.component"
import { BrowserAccounts } from "@inventory/access-web/Session/BrowserAccounts.component"
import { BrowserHandoff } from "@inventory/access-web/Session/BrowserHandoff.component"
import { ChangePassword } from "@inventory/access-web/Session/ChangePassword.component"
import { ConnectedApps } from "@inventory/access-web/Session/ConnectedApps.component"
import { LinkedLogins } from "@inventory/access-web/Session/LinkedLogins.component"
import { PasskeySettings } from "@inventory/access-web/Session/Passkey.component"
import { ProfileSettings } from "@inventory/access-web/Session/ProfileSettings.component"
import { sessionView } from "@inventory/access-web/Session/Session.atoms"
import { settingsLabels } from "@inventory/access-web/Session/Settings.atoms"
import { TestAccountsCard } from "@inventory/access-web/SignIn/TestAccountsCard.component"

import type { settingsPages } from "./Pages.data.ts"
import { signInSaid } from "./Shell.atoms.ts"
import { TeamChannel } from "./TeamChannel.component.tsx"

type SettingsSectionProps = { readonly section: (typeof settingsPages)[number]["label"] }

function Security() {
  const { actor, features } = useAtomValue(sessionView)
  if (O.isNone(features)) return null
  const site = features.value
  const member = O.match(actor, { onNone: () => "personal", onSome: (value) => value.id })
  return (
    <>
      <ChangePassword />
      {O.contains(site.passkey, true) ? <PasskeySettings member={member} /> : null}
      {O.contains(site.authenticator, true) ? <AuthenticatorSettings key={member} features={features} /> : null}
      {O.contains(site.linkedAccounts, true) ? <LinkedLogins /> : null}
    </>
  )
}

function DevelopmentAccounts() {
  const { actor, features } = useAtomValue(sessionView)
  const offer = O.flatMap(features, (site) => site.testAccounts)
  const submit = useAtomSet(signInSaid)
  const pending = useAtomValue(signInSaid).waiting
  if (O.isNone(offer) || O.isNone(actor)) return null
  return (
    <TestAccountsCard
      offer={offer.value}
      pending={pending}
      busy={() => pending}
      submit={(account) =>
        submit({ email: account.email, password: offer.value.password, name: account.name, from: actor.value.name })
      }
    />
  )
}

/**
 * Render the active settings section for the current account.
 *
 * @category constructors
 */
export function SettingsSection({ section }: SettingsSectionProps) {
  const { actor, features } = useAtomValue(sessionView)
  const say = useAtomValue(settingsLabels)
  if (section === "Organization")
    return O.isSome(actor) && actor.value.role === "admin" ? <TeamChannel member={actor.value} /> : null
  if (section === "Profile") return <ProfileSettings features={features} />
  if (section === "Security") return <Security />
  if (section === "Apps")
    return O.exists(features, (site) => O.contains(site.connectedApps, true)) ? (
      <ConnectedApps />
    ) : (
      <p>{say("Unavailable")}</p>
    )
  return (
    <>
      <AccountSessions />
      <BrowserAccounts />
      <BrowserHandoff />
      <DevelopmentAccounts />
    </>
  )
}
