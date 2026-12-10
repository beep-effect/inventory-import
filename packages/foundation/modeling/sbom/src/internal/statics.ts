/**
 * Shared schema-static builders for `@beep/sbom`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/**
 * Companion statics (`decodeEffect`, `encodeEffect`, `equivalence`) for a value schema.
 *
 * **Example** (Attach value codec statics to a schema)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { withStatics } from "@beep/schema/SchemaUtils"
 * import { codecEffectStatics } from "./statics.ts"
 *
 * const Tag = S.String.pipe(withStatics(codecEffectStatics))
 * void Tag.decodeEffect("ok")
 * ```
 *
 * @category constructors
 */
export const codecEffectStatics = <Schema extends S.Top>(schema: Schema) => ({
  decodeEffect: S.decodeEffect(schema),
  encodeEffect: S.encodeEffect(schema),
  equivalence: S.toEquivalence(schema)
})
