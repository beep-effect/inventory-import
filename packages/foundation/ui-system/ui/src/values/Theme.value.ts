/**
 * What the person chose for the theme: light, dark, or whatever their device is set to, stored as the bare word the
 * pre-paint script (`public/theme-init.js`) reads.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * The bare-word theme choice shared with the pre-paint script.
 *
 * **Details**
 *
 * What the person chose: light, dark, or whatever their device is set to.
 *
 * @category models
 */
export const Theme = LiteralKit(["Light", "Dark", "System"]).pipe(
  $I.annotate("Theme", {
    description: "The bare-word theme choice shared with the pre-paint script."
  })
)

/** The decoded value of `Theme`. */
export type Theme = typeof Theme.Type

export declare namespace Theme {
  /** A theme preference as stored by the browser. */
  export type Encoded = "Light" | "Dark" | "System"
}
