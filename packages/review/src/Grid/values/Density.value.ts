/**
 * `Density`, the table's row height, as `Density.atoms.ts` first wrote it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/** 36 px rows, or 44 px with more air between them. */
export const Density = LiteralKit(["Compact", "Comfortable"]).pipe(
  $I.annotate("Density", { description: "The table's row height: compact (36 px) or comfortable (44 px)" }),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)
/** The decoded value of `Density`. */
export type Density = typeof Density.Type
/** `Density` as it is stored. */
export declare namespace Density {
  export type Encoded = "Compact" | "Comfortable"
}
