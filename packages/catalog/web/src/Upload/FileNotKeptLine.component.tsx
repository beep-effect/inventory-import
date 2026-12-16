/**
 * When the browser cannot keep the chosen file, show the reason beside its name.
 *
 * @packageDocumentation
 */

import { fileNotKept } from "@inventory/client/SayError.rules"

/**
 * The line for a chosen file the browser would not keep: `sayError`'s own words for it, not an error's colour.
 *
 * @category constructors
 */
export function FileNotKeptLine() {
  return (
    <p className="text-sm text-muted-foreground" aria-live="polite">
      {fileNotKept.title}. {fileNotKept.sentence}
    </p>
  )
}
