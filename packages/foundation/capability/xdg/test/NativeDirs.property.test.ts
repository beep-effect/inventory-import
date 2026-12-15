/**
 * `NativeDirs` round-trips through its encoded form.
 *
 * @packageDocumentation
 */

import { describe } from "@effect/vitest"

import { NativeDirs } from "@beep/xdg/NativeDirs"

import { roundTrips } from "./support/roundTrips.ts"

describe("NativeDirs schema laws", () => {
  roundTrips({ name: "NativeDirs", schema: NativeDirs })
})
