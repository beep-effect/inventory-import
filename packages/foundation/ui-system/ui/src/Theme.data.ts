/**
 * The words of a theme as a person reads them: a switch's label names the theme it switches to in these.
 *
 * @packageDocumentation
 */

import type { Resolved } from "./Theme.atoms.ts"

/**
 * Each theme shown, said as a label reads it ("Switch to dark theme").
 *
 * @category constants
 */
export const themeWords: Readonly<Record<Resolved, string>> = { Light: "light", Dark: "dark" }
