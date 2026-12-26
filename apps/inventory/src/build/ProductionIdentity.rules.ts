/**
 * Identifies test-only dependencies in a production Worker bundle by the runtime strings they retain after
 * minification. The build reports matching markers in declaration order so diagnostics are stable across chunks.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Str from "effect/String"

/**
 * The string Better Auth's Test Utils plugin carries in a bundle (its OTP capture's prefixes), and no other code of
 * Better Auth 1.7.29 does.
 *
 * @category constants
 */
export const testUtilsMarker = "phone-verification-otp-"

/**
 * The strings that must not appear in the Worker's production bundle. The test identity's own refusal sentence, and
 * the header it reads; the drivers' test layers (`@beep/d1/D1Test` starts a local database through Miniflare,
 * `@beep/openrouter/OpenRouterTest` plays scripted replies); and the models' test sessions: the log annotation of a
 * session given outright (the catalog model's `sessionAs` and the usage model's `sessionOf`, in their tests' support)
 * and the header the usage model's `SessionTest` reads; and Better Auth's
 * Test Utils plugin (`withTestUtils` in `@inventory/access-host/AccessTest`), which opens a session for any user with
 * no sign-in, by the one string only its code holds: the prefix it strips from a captured phone code. None belongs in
 * what is deployed.
 *
 * @category constants
 */
export const markers: ReadonlyArray<string> = [
  "The test identity names no member",
  "x-acting-as",
  "getPlatformProxy",
  "wrangler.d1-test.jsonc",
  "The D1 test database could not be reached",
  "The script has no replies",
  "session given by a test, with no sign-in",
  "x-test-person",
  testUtilsMarker
]

/**
 * The markers `text` holds, in the list's order: none for a bundle file that may be deployed.
 *
 * **Example** (Finding the test identity header in a bundle)
 *
 * ```ts
 * import { markersIn } from "./ProductionIdentity.rules.ts"
 *
 * markersIn('headers["x-acting-as"]') // => ["x-acting-as"]
 * ```
 *
 * @category getters
 */
export const markersIn = (text: string): ReadonlyArray<string> =>
  A.filter(markers, (marker) => Str.includes(marker)(text))
