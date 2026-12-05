/**
 * Renders a missing optional value.
 * Keep the words "Not set" visible so the missing value has a name.
 *
 * @packageDocumentation
 */

/**
 * A missing optional value: words in grey, never "null" or a dash.
 *
 * @category constructors
 */
export function NotSet() {
  return <span className="text-muted-foreground">Not set</span>
}
