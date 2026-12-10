/**
 * The names of declarations in `@beep/workflow`.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import type * as S from "effect/Schema"

import * as Identity from "@beep/identity/Identity"

/**
 * Identity composer for `@beep/workflow`.
 *
 * @category constants
 */
export const $I = Identity.make("@beep/workflow")

/**
 * Attaches a key description and keeps the schema's own type.
 *
 * **Details**
 *
 * `annotateKey` rebuilds an `S.Opaque` class as its inner struct, so a field typed from that rebuild loses the brand.
 * The cast puts the class type back. Decoding is unchanged.
 *
 * @category converting
 */
export const described: {
  (description: string): <Schema extends S.Top>(schema: Schema) => Schema
  <Schema extends S.Top>(schema: Schema, description: string): Schema
} = dual(
  2,
  <Schema extends S.Top>(schema: Schema, description: string): Schema =>
    schema.annotateKey({ description }) as unknown as Schema
)
