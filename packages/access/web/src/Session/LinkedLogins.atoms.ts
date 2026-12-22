/**
 * The signed-in account's linked social provider names.
 *
 * @packageDocumentation
 */

import * as P from "effect/Predicate"
import * as Atom from "effect/reactivity/Atom"

import { accountSettings } from "@beep/better-auth/Client"
import { perKey } from "@beep/browser/PerKey"
import type { Email } from "@beep/schema/Email"

import { location } from "@inventory/ui/Route.atoms"

import { withDisplayedAccount } from "./BrowserAccounts.atoms.ts"

/** Read linked providers from {@link accountSettings} only while the supported settings section is open.
 * {@link withDisplayedAccount} binds the read to the displayed account.
 * @category constants
 */
export const linkedLoginsOf = perKey((account: Email) =>
  Atom.make(() => accountSettings.listLinkedLogins.pipe(withDisplayedAccount(account)))
)

/**
 * Start linking Discord to the displayed account through {@link withDisplayedAccount}.
 *
 * @category programs
 */
export const connectDiscordOf = perKey((account: Email) =>
  Atom.fn(() => accountSettings.connectDiscord.pipe(withDisplayedAccount(account)))
)

/**
 * Only a failed Discord link returns with this marker. Ignore the provider's error description.
 *
 * @category constants
 */
export const discordLinkFailed = Atom.readable((get) => {
  if (P.isUndefined(globalThis.window)) return false
  const { params } = get(location)
  return params.get("link") === "discord" && params.has("error")
})
