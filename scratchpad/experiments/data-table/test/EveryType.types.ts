/** Compile-time agreement between the Every type row and its declared encoding. */
import { expectTypeOf } from "vitest"

import { EveryTypeRow } from "../EveryType.data.tsx"

expectTypeOf(EveryTypeRow.Encoded).toEqualTypeOf<EveryTypeRow.Encoded>()
