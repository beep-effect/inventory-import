/**
 * What the person chose for the theme: light, dark, or whatever their device is set to, stored as the bare word the
 * page reads before its first paint.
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
 * @see {@link Theme.Encoded} for the input alternatives including `"Light"` and `"Dark"`
 * @category models
 */
export const Theme = LiteralKit(["Light", "Dark", "System"]).pipe(
  $I.annotate("Theme", {
    description: "The bare-word theme choice shared with the pre-paint script."
  })
)

export type Theme = typeof Theme.Type

export declare namespace Theme {
  /**
   * A theme preference as stored by the browser.
   *
   * @see {@link Theme} for the schema that distinguishes the cases including `"Light"` and `"Dark"`
   * @category models
   */
  export type Encoded = "Light" | "Dark" | "System"
}
