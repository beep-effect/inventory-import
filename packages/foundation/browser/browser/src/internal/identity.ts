/**
 * The identity composer of the browser library (browser), composed from the root of `@beep/identity/packages`, which has
 * no entry for it, so the identifiers read `@beep/browser/...`, as they would from one.
 *
 * @packageDocumentation
 */

import { $I } from "@beep/identity/packages"

/** Identity composer for `@beep/browser`. */
export const $BrowserId = $I.compose("browser").$BrowserId
