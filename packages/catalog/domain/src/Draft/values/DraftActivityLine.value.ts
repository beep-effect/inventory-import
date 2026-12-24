/**
 * The Activity lines an import's draft writes, told apart by `kind`: its upload's, a reopen's or a removal's, and a
 * match's. The one thing not to break: a match's line is kept once by its own key, so only a match's line is read for
 * one.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { DraftActivity } from "./DraftActivity.value.ts"
import { DraftMatchActivity } from "./DraftMatchActivity.value.ts"
import { DraftUploadActivity } from "./DraftUploadActivity.value.ts"

/**
 * An upload's Activity line, a reopen's or a removal's, or a match's
 *
 * **Details**
 *
 *
 *
 * @see {@link DraftActivityKind.Encoded} for the input alternatives including `"Upload"` and `"Import"`
 * @category models
 */
export const DraftActivityKind = LiteralKit(["Upload", "Import", "Match"]).pipe(
  $I.annotate("DraftActivityKind", {
    description: "An upload's Activity line, a reopen's or a removal's, or a match's"
  })
)
export type DraftActivityKind = typeof DraftActivityKind.Type
export declare namespace DraftActivityKind {
  /**
   * The `DraftActivityKind` shape as it is encoded.
   *
   * @see {@link DraftActivityKind} for the schema that distinguishes the cases including `"Upload"` and `"Import"`
   * @category models
   */
  export type Encoded = "Upload" | "Import" | "Match"
}

/**
 * An Activity line of a draft, read with the union's own `match` and `guards`.
 *
 * @see {@link DraftActivityLine.Encoded} for the input alternatives including `DraftUploadActivity.Encoded` and `DraftActivity.Encoded`
 * @category models
 */
export const DraftActivityLine = DraftActivityKind.mapMembers(() =>
  Tuple.make(DraftUploadActivity, DraftActivity, DraftMatchActivity)
).pipe(
  $I.annotate("DraftActivityLine", {
    description: "An Activity line of a draft, read with the union's own `match` and `guards`."
  }),
  S.toTaggedUnion("kind")
)
export type DraftActivityLine = typeof DraftActivityLine.Type
export declare namespace DraftActivityLine {
  /**
   * The `DraftActivityLine` shape as it is encoded.
   *
   * @see {@link DraftActivityLine} for the schema that distinguishes the cases including `DraftUploadActivity.Encoded` and `DraftActivity.Encoded`
   * @category models
   */
  export type Encoded = DraftUploadActivity.Encoded | DraftActivity.Encoded | DraftMatchActivity.Encoded
}
