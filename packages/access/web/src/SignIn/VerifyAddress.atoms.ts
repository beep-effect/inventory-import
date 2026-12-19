/**
 * {@link verifyAddressOpen} tracks whether the signed-in verify dialog is open.
 *
 * @packageDocumentation
 */

import * as Atom from "effect/reactivity/Atom"

/**
 * Whether the signed-in verify dialog is open.
 *
 * @category constants
 */
export const verifyAddressOpen = Atom.make(false)
