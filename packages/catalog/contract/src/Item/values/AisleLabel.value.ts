/**
 * Free text identifying where an item is kept.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { nullAsNone } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"

/**
 * Free text identifying where an item is kept
 *
 * **Details**
 *
 * Blank text is read as an absent label. An absent label is stored and sent as null.
 *
 * @category models
 */
export const AisleLabel = S.NullOr(S.String).pipe(
  S.decodeTo(
    S.NonEmptyString.check(S.isPattern(/\S/)).pipe(
      nullAsNone({ description: "The item's aisle label; null for none" })
    ),
    SchemaTransformation.transform({
      decode: (value) => (value === null || Str.isEmpty(Str.trim(value)) ? null : value),
      encode: identity
    })
  ),
  $I.annotate("AisleLabel", { description: "Free text identifying where an item is kept" })
)

export type AisleLabel = typeof AisleLabel.Type
