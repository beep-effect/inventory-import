/**
 * Reads the account's OAuth consents and revokes the selected grant only.
 * @packageDocumentation
 */

import { accountSettings } from "@beep/better-auth/Client"

import { accountList } from "./AccountSessionsList.runtime.ts"

/** OAuth consents for the signed-in account, managed by {@link accountList}. @category getters */
export const connectedApps = accountList({
  list: accountSettings.listConsentedApps,
  remove: ({ id }) => accountSettings.revokeConsent(id)
})
