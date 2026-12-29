/**
 * What part of the copy a member's browser may be sent.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"

import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { ComparisonScope } from "./values/ComparisonScope.value.ts"

/**
 * What the scope is asked.
 *
 * @category services
 */
export interface ShapeScopeShape {
  /**
   * The member's own organization and the published build of its copy. None when nothing was published yet. An
   * unfinished build is never answered.
   */
  readonly of: (member: Member) => Effect.Effect<O.Option<ComparisonScope>, StorageUnavailable>
}

/**
 * Which organization and which build a member may read.
 *
 * **Gotchas**
 *
 * It takes the member the server resolved for this request, never an organization the browser named. It does not ask
 * whether they still belong there: resolve the member again before an answer that waited is sent.
 *
 * @category services
 */
export class ShapeScope extends Context.Service<ShapeScope, ShapeScopeShape>()($I.id("ShapeScope")) {}
