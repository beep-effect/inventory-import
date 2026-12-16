/**
 * Renders a missing optional value.
 * Keep the words "Not set" visible so the missing value has a name.
 *
 * @packageDocumentation
 */

import { screenParts } from "./ScreenParts.data.ts"

/**
 * A missing optional value: words in grey, never "null" or a dash.
 *
 * @category constructors
 */
export function NotSet() {
  return <span className={screenParts.NotSet.className}>{screenParts.NotSet.text}</span>
}
