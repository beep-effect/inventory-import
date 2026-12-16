/**
 * Case-insensitive literal union helper for TypeScript compiler and watcher options.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

const LowerString = S.String.pipe(S.decodeTo(S.String, SchemaTransformation.toLowerCase()))

/**
 * Decode a string case-insensitively into a literal union; encode the canonical lowercase literal.
 *
 * **Example** (Decode a mixed-case enum value)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { caseInsensitiveLiterals } from "./caseInsensitiveLiterals.ts"
 *
 * const Target = caseInsensitiveLiterals(S.Literals(["es2015", "esnext"]))
 * S.decodeResult(Target)("ES2015")
 * ```
 *
 * @category constructors
 */
export const caseInsensitiveLiterals = <const L extends ReadonlyArray<string>>(literals: S.Literals<L>) =>
  LowerString.pipe(S.decodeTo(literals, SchemaTransformation.passthroughSupertype()))
