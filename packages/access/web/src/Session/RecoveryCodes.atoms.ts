/**
 * Replacement codes live only in the open account settings.
 *
 * @packageDocumentation
 */

import { authenticatorFlow } from "./Authenticator.atoms.ts"
import { runReplacement } from "./Authenticator.browser.ts"
import * as RecoveryCodesState from "./RecoveryCodes.state.ts"

/**
 * A new replacement flow for each visit to the settings.
 *
 * **Details**
 *
 * {@link authenticatorFlow} holds the visit's {@link RecoveryCodesState.State} and delegates replacement
 * requests to {@link runReplacement}.
 *
 * @category constants
 */
export const RecoveryCodesScope = authenticatorFlow<
  RecoveryCodesState.State,
  RecoveryCodesState.Message,
  RecoveryCodesState.Intent
>({
  initial: RecoveryCodesState.initial,
  update: RecoveryCodesState.update,
  run: runReplacement
})
