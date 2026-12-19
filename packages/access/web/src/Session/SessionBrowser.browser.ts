/**
 * Inventory's account codecs and cancellable, untraced browser transport for the session driver.
 *
 * @packageDocumentation
 */

import { makeSessionBrowser } from "@beep/better-auth/Client"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { request } from "@inventory/client/Http.browser"
import { UserId } from "@inventory/kernel/Ids"

/**
 * Browser account, handoff and recovery operations built by {@link makeSessionBrowser} using {@link request}
 * and the {@link UserId} and {@link AccountEmail} schemas.
 *
 * @category constants
 */
export const sessionBrowser = makeSessionBrowser({ request, userId: UserId, email: AccountEmail })
