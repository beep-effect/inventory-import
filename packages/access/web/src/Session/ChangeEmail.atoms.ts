/**
 * Whether the dialog that changes the signed-in account's address is open. Its two codes are the code step's.
 *
 * @packageDocumentation
 */

import * as Atom from "effect/reactivity/Atom"

/**
 * Whether the change-email dialog is open.
 *
 * @category constants
 */
export const changeEmailOpen = Atom.make(false)
