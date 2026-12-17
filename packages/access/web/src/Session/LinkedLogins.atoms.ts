/**
 * The signed-in account's linked social provider names.
 *
 * @packageDocumentation
 */

import * as Atom from "effect/reactivity/Atom"

import { accountSettings } from "@beep/better-auth/Client"
import { perKey } from "@beep/browser/PerKey"
import type { Email } from "@beep/schema/Email"

import { withDisplayedAccount } from "./BrowserAccounts.atoms.ts"

/** Read linked providers only while the account's supported settings section is open.
 * @category constants
 */
export const linkedLoginsOf = perKey((account: Email) =>
  Atom.make(() => accountSettings.listLinkedLogins.pipe(withDisplayedAccount(account)))
)
