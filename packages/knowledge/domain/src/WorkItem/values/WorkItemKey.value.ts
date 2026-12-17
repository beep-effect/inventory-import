/**
 * A work item's key read into its organization and its step: the key `WorkItem` gives each instance, and so each event
 * stream, is `<organization>/<step>`. The organization's id holds no `/`, so a step with a `/` in it still reads whole.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { OrganizationId } from "@inventory/kernel/Ids"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"

import { $I } from "../../internal/identity.ts"

/**
 * A work item's key read into its organization and its step. The organization is the one that owns the item,
 * and the step is numbered.
 *
 * **When to use**
 *
 * Where a projection's input names its work item only by key and a row must say its organization: the rows
 * `ProposalRows` and `VersionRows` keep are each one organization's.
 *
 * **Details**
 *
 * `WorkItem` keys an instance `${organizationId}/${item}`, so the organization is the text before the first `/`.
 *
 * **Example** (Reading a work item's organization)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { WorkItemKey } from "@inventory/knowledge-domain/WorkItem/values/WorkItemKey.value"
 *
 * const organizationOf = await WorkItemKey.decodeEffect("org_prairie/goals/forms#7").pipe(
 *   Effect.map(([organizationId]) => organizationId),
 *   Effect.runPromise
 * )
 * organizationOf
 * // => "org_prairie"
 * ```
 *
 * @see {@link WorkItemKey.Encoded} for the key as the aggregate writes it.
 * @category models
 */
export const WorkItemKey = S.TemplateLiteralParser([OrganizationId, "/", WorkItemRef]).pipe(
  $I.annotate("WorkItemKey", { description: "A work item's key read into its organization and its step." }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)
export type WorkItemKey = typeof WorkItemKey.Type
export declare namespace WorkItemKey {
  /**
   * A work item's key as the aggregate writes it.
   *
   * @see {@link WorkItemKey} for reading its organization and step.
   * @category models
   */
  export type Encoded = `${string}/${string}`
}
