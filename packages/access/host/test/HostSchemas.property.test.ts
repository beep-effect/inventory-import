/**
 * The host's own schemas generate only values they accept (docs/standards/schema-first.md, SF-7).
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { StagePassword } from "@inventory/access-host/Config"

const runs = { arbitrary: { runs: 50 } }

/** `schema` generates only values it accepts. */
const generatesOnlyValid: {
  (name: string): <Schema extends S.Top>(schema: Schema) => void
  <Schema extends S.Top>(schema: Schema, name: string): void
} = dual(2, <Schema extends S.Top>(schema: Schema, name: string): void =>
  it.prop(
    name,
    [Arbitrary.schema(schema)],
    ([value]) => {
      expect(S.is(schema)(value)).toBe(true)
    },
    runs
  )
)

describe("every host schema generates only valid values", () => {
  generatesOnlyValid(StagePassword, "StagePassword")
})
