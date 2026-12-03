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
 * Which of the three an Activity line of a draft is.
 *
 * @category models
 * @since 0.0.0
 */
export const DraftActivityKind = LiteralKit(["upload", "import", "match"]).pipe($I.annotate("DraftActivityKind", {
  description: "An upload's Activity line, a reopen's or a removal's, or a match's"
}))
/**
 * The decoded value of `DraftActivityKind`.
 *
 * @category models
 * @since 0.0.0
 */
export type DraftActivityKind = typeof DraftActivityKind.Type
/**
 * `DraftActivityKind` in memory.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace DraftActivityKind {
  export type Encoded = "upload" | "import" | "match"
}

/**
 * An Activity line of a draft, read with the union's own `match` and `guards`.
 *
 * @category models
 * @since 0.0.0
 */
export const DraftActivityLine = DraftActivityKind.mapMembers(() =>
  Tuple.make(DraftUploadActivity, DraftActivity, DraftMatchActivity)
).pipe(S.toTaggedUnion("kind"))
/**
 * The decoded value of `DraftActivityLine`.
 *
 * @category models
 * @since 0.0.0
 */
export type DraftActivityLine = typeof DraftActivityLine.Type
/**
 * `DraftActivityLine` in memory.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace DraftActivityLine {
  export type Encoded = DraftUploadActivity.Encoded | DraftActivity.Encoded | DraftMatchActivity.Encoded
}
