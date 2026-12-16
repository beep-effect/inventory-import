/**
 * Theme names and the utility classes that bind the kit’s semantic tokens to the active palette.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"

import type { Resolved } from "./Theme.atoms.ts"

/**
 * Each theme shown, said as a label reads it ("Switch to dark theme").
 *
 * @category constants
 */
export const themeWords: R.ReadonlyRecord<Resolved, string> = { Light: "light", Dark: "dark" }

/**
 * Map semantic keys to complete utilities so the CSS compiler can discover every treatment.
 *
 * @category constants
 */
export const pillClasses: R.ReadonlyRecord<string, string> = {
  "radius-chip": "rounded-chip",
  success: "bg-success",
  "success-foreground": "text-success-foreground",
  warning: "bg-warning",
  "warning-foreground": "text-warning-foreground",
  danger: "bg-danger",
  "danger-foreground": "text-danger-foreground",
  info: "bg-info",
  "info-foreground": "text-info-foreground",
  secondary: "bg-secondary",
  "secondary-foreground": "text-secondary-foreground",
  input: "border border-input bg-transparent",
  foreground: "text-foreground"
}
