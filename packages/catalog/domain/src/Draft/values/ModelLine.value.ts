/**
 * A confirm's or take-back's line as `ImportBatches` keeps it, read back for Activity, and one read of them: the newest
 * lines, and the ids of the `activity` lines they stand in for. The one thing not to break: a line is read as it was
 * stored, its fact and its time unchanged.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { ActivityId, MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"

/**
 * A confirm's or take-back's line as `ImportBatches` keeps it
 *
 * **Details**
 *
 * The stored columns: the action and detail as written (the fact's tag and no detail, beside a fact), the fact, and
 * when the items it speaks of were written.
 *
 * @category models
 */
export class ModelLine extends S.Opaque<ModelLine, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ActivityId.pipe(S.annotateKey({ description: "The line's id, from the place of the event that wrote it" })),
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the line belongs to" })),
    actorId: MemberId.pipe(S.annotateKey({ description: "The member who pressed Confirm or Take back" })),
    actorName: DisplayName.pipe(
      S.annotateKey({
        description: 'Their name as the member record held it when the line was written, or "A former member"'
      })
    ),
    action: S.String.pipe(S.annotateKey({ description: "The stored action: the fact's tag, or a title" })),
    detail: S.String.pipe(S.annotateKey({ description: "The stored detail: empty beside a fact" })),
    fact: S.Option(ActivityFact).pipe(S.annotateKey({ description: "The recorded fact the line is worded from" })),
    createdAt: S.DateTimeUtc.pipe(S.annotateKey({ description: "When the items the line speaks of were written" }))
  }).pipe($I.annotate("ModelLine", { description: "A confirm's or take-back's line as ImportBatches keeps it" }))
) {}
export declare namespace ModelLine {
  /**
   * The `ModelLine` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: ActivityId.Encoded
    readonly organizationId: OrganizationId.Encoded
    readonly actorId: MemberId.Encoded
    readonly actorName: DisplayName.Encoded
    readonly action: string
    readonly detail: string
    readonly fact: O.Option<ActivityFact.Encoded>
    readonly createdAt: DateTime.Utc
  }
}

/**
 * An organization's newest model lines, and the `activity` lines they stand in for
 *
 * **Details**
 *
 * `standIn` names every `activity` line of the organization written by a confirm or take-back whose own line
 * `ImportBatches` has since stored: the same press, said twice. Those were written while both kept a line, before the
 * confirm and take-back the model takes stopped writing theirs to `activity`.
 *
 * @category models
 */
export class ModelLines extends S.Opaque<ModelLines, { readonly brand: unique symbol }>()(
  S.Struct({
    lines: S.Array(ModelLine).pipe(S.annotateKey({ description: "The newest lines, newest first" })),
    standIn: S.Array(ActivityId).pipe(
      S.annotateKey({ description: "The activity lines the model's lines stand in for: the same press, said twice" })
    )
  }).pipe(
    $I.annotate("ModelLines", {
      description: "An organization's newest model lines, and the activity lines they stand in for"
    })
  )
) {}
export declare namespace ModelLines {
  /**
   * The `ModelLines` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly lines: ReadonlyArray<ModelLine.Encoded>
    readonly standIn: ReadonlyArray<ActivityId.Encoded>
  }
}
