/**
 * The outside-client schema generates only values it accepts (SF-7).
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as S from "effect/Schema"

import { OutsideClient } from "../src/commands/Laws/Clients.schema.ts"

describe("laws clients' schema", () => {
  it.prop("OutsideClient generates valid values", [Arbitrary.schema(OutsideClient)], ([value]) => {
    assertTrue(S.is(OutsideClient)(value))
  })
})
