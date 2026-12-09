/**
 * The property every schema of the property tests holds: what its arbitrary generates, the schema accepts.
 *
 * @packageDocumentation
 */

import { prop } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as S from "effect/Schema"

/** Registers a property: every value `schema`'s arbitrary generates is one `schema` accepts. */
export const generates = (named: { readonly name: string; readonly schema: S.Constraint }) =>
  prop(`${named.name} generates only valid values`, [Arbitrary.schema(named.schema)], ([value]) => {
    assertTrue(S.is(named.schema)(value))
  })
