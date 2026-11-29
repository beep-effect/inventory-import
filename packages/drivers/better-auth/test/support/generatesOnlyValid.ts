/**
 * Samples each production schema and verifies that it accepts the values it generates.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as S from "effect/Schema"

/** Register the validity property for one production schema. */
export const generatesOnlyValid =
  <Schema extends S.Top>(schema: Schema) =>
  (name: string) =>
    it.prop(
      `${name} generates only valid values`,
      [Arbitrary.schema(schema)],
      ([value]) => {
        expect(S.is(schema)(value)).toBe(true)
      },
      { arbitrary: { runs: 50 } }
    )
