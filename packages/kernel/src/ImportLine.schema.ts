/**
 * A confirm's or take-back's line of Activity that the catalog's model keeps, and one read of them: the newest lines,
 * and the ids of the trail's own lines they stand in for. The catalog reads them and Activity shows them, so both
 * speak this one schema. The one thing not to break: a line is read as it was stored, its fact and its time unchanged,
 * and a line of the trail named in `standIn` is never shown beside the model's line for the same press.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { absentAsNone } from "@beep/schema/Wire"

import { ActivityFact } from "./Activity.catalog.ts"
import { ActivityId, MemberId, OrganizationId } from "./Ids.id.ts"
import { DisplayName } from "./Text.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * A confirm's or take-back's line the catalog's model keeps
 *
 * **Details**
 *
 * The line as it is stored, before it is worded for the reader: who pressed, the action and detail as written (the
 * fact's tag and no detail, beside a fact), the recorded fact and when the items it speaks of were written. It has no
 * agent or reference: the model's lines carry neither.
 *
 * @see {@link ImportLine.Encoded} for fields such as `id` and `organizationId`
 * @category models
 */
export class ImportLine extends S.Opaque<ImportLine, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ActivityId.pipe(S.annotateKey({ description: "The line's own id, from the place of the event that wrote it" })),
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the line belongs to" })),
    actorId: MemberId.pipe(S.annotateKey({ description: "The member who pressed Confirm or Take back" })),
    actorName: DisplayName.pipe(
      S.annotateKey({
        description: 'Their name as the member record held it when the line was written, or "A former member"'
      })
    ),
    operator: DisplayName.pipe(
      absentAsNone({
        description:
          "The operator signed in as the member when the line was written; left out when the member acted themselves"
      }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    action: S.String.pipe(S.annotateKey({ description: "The stored action: the fact's tag, or a historical title" })),
    detail: S.String.pipe(S.annotateKey({ description: "The stored detail: empty beside a fact" })),
    fact: S.Option(ActivityFact).pipe(
      S.annotateKey({ description: "The recorded fact the line is worded from. None: the stored words are shown" })
    ),
    createdAt: S.DateTimeUtc.pipe(S.annotateKey({ description: "When the items the line speaks of were written" }))
  }).pipe($I.annotate("ImportLine", { description: "A confirm's or take-back's line the catalog's model keeps" }))
) {}
export declare namespace ImportLine {
  /**
   * The `ImportLine` shape as it is encoded.
   *
   * @see {@link ImportLine} for the schema that checks fields such as `id` and `organizationId`
   * @category models
   */
  export interface Encoded {
    readonly id: ActivityId.Encoded
    readonly organizationId: OrganizationId.Encoded
    readonly actorId: MemberId.Encoded
    readonly actorName: DisplayName.Encoded
    readonly operator?: DisplayName.Encoded
    readonly action: string
    readonly detail: string
    readonly fact: O.Option<ActivityFact.Encoded>
    readonly createdAt: DateTime.Utc
  }
}

/**
 * The model's newest lines of an organization, and the trail's lines they stand in for
 *
 * **Details**
 *
 * `lines` are the newest lines the model keeps, newest first. `standIn` names every line of the trail (`activity`)
 * that a confirm or take-back wrote where the model has since kept its own line for that same press: the same press,
 * said twice. Activity shows the model's line and leaves the trail's out.
 *
 * **Gotchas**
 *
 * `standIn` is every such line of the organization, not only the newest: a read that leaves them out of a page has to
 * read that many more of the trail to fill it.
 *
 * @see {@link ImportLines.Encoded} for the `lines` and `standIn` fields
 * @category models
 */
export class ImportLines extends S.Opaque<ImportLines, { readonly brand: unique symbol }>()(
  S.Struct({
    lines: S.Array(ImportLine).pipe(S.annotateKey({ description: "The model's newest lines, newest first" })),
    standIn: S.Array(ActivityId).pipe(
      S.annotateKey({ description: "The trail's lines the model's lines stand in for: the same press, said twice" })
    )
  }).pipe(
    $I.annotate("ImportLines", {
      description: "The model's newest lines of an organization, and the trail's lines they stand in for"
    })
  )
) {
  /** No line kept by a model, and none of the trail's stood in for: a server that runs no catalog model. */
  static readonly none: ImportLines = ImportLines.make({ lines: [], standIn: [] })
}
export declare namespace ImportLines {
  /**
   * The `ImportLines` shape as it is encoded.
   *
   * @see {@link ImportLines} for the schema that checks the `lines` and `standIn` fields
   * @category models
   */
  export interface Encoded {
    readonly lines: ReadonlyArray<ImportLine.Encoded>
    readonly standIn: ReadonlyArray<ActivityId.Encoded>
  }
}
