/**
 * `roundTrips` registers a passing property for a schema whose encoding round-trips: a string, a boolean, and a struct with an optional key.
 *
 * @packageDocumentation
 */

import { describe } from "@effect/vitest"
import * as S from "effect/Schema"

import { roundTrips } from "@beep/schema-tests/RoundTrips"

describe("@beep/schema-tests/RoundTrips", () => {
  roundTrips({ name: "String", schema: S.String })
  roundTrips({ name: "Boolean", schema: S.Boolean })
  roundTrips({ name: "Optional", schema: S.Struct({ label: S.optionalKey(S.String) }) })
})
