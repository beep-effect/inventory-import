/**
 * `NativeDirs` round-trips through its encoded form.
 *
 * @packageDocumentation
 */

import { describe } from "@effect/vitest"

import { roundTrips } from "@beep/schema-tests/RoundTrips"
import { NativeDirs } from "@beep/xdg/NativeDirs"

describe("NativeDirs schema laws", () => {
  roundTrips({ name: "NativeDirs", schema: NativeDirs })
})
