/**
 * The original account shared by the native client and the browser session routes.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as O from "effect/Option"

import { $I } from "./identity.ts"

/** The account whose session must be proved again.
 * @category constants
 */
export const FreshAccount = Context.Reference<O.Option<string>>($I.id("FreshAccount"), { defaultValue: O.none })

/** The precondition checked by the site's Better Auth hooks.
 * @category constants
 */
export const freshAccountHeader = "x-inventory-fresh-account"
