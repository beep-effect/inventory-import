/**
 * `FixGroup`, as `ReviewRegion.schema.ts` first wrote it.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { Confidence } from "../../Region/values/Confidence.value.ts"
import { Fix } from "../../Region/values/Fix.value.ts"
import { FixSource } from "../../Region/values/FixSource.value.ts"
import { Why } from "../../Region/values/Why.value.ts"
import { $I } from "../../internal/identity.ts"
import { ColumnKey } from "./ColumnKey.value.ts"
import { GroupHeading } from "./GroupHeading.value.ts"
import { RowKey } from "./RowKey.value.ts"
import { Variant } from "./Variant.value.ts"

const FixGroupData = S.Struct({
  id: S.String.pipe(S.annotateKey({ description: "The group's id" })),
  kind: S.String.pipe(S.annotateKey({ description: "The problem kind its fixes settle" })),
  column: ColumnKey.pipe(S.annotateKey({ description: "The column its fixes change" })),
  to: S.String.pipe(S.annotateKey({ description: "The value its fixes put there" })),
  heading: GroupHeading.pipe(
    S.annotateKey({ description: "How its heading and button name the change: its value, a label, or none" })
  ),
  by: S.Option(FixSource).pipe(S.annotateKey({ description: "Who prepared its fixes" })),
  confidence: S.Option(Confidence).pipe(
    S.annotateKey({ description: "How sure the source is; none when it did not say" })
  ),
  variants: S.Array(Variant).pipe(
    S.annotateKey({ description: "The file's spellings and how many rows have each, most common first." })
  ),
  rowIds: S.Array(RowKey).pipe(S.annotateKey({ description: "The rows waiting on the change" })),
  why: Why
}).pipe($I.annotate("FixGroupData", { description: "Rows waiting on the same change: one accept settles them all." }))

/** What a group adds to its fix: its id, how its heading names the change, the file's spellings and its rows. */
type GroupParts = Pick<FixGroup, "id" | "heading" | "variants" | "rowIds">

const groupFromFix: {
  (parts: GroupParts): (fix: Fix) => FixGroup
  (fix: Fix, parts: GroupParts): FixGroup
} = dual(2, (fix: Fix, parts: GroupParts): FixGroup =>
  FixGroupData.make({
    ...parts,
    kind: fix.kind,
    column: fix.column,
    to: fix.to,
    by: fix.by,
    confidence: fix.confidence,
    why: fix.why
  })
)

/**
 * Rows waiting on the same change: one accept settles them all.
 *
 * **Details**
 *
 * Build a group from its fix with `FixGroup.fromFix`.
 *
 * @see {@link FixGroup.Encoded} for fields such as `id` and `kind`
 * @category models
 */
export const FixGroup = FixGroupData.pipe(
  $I.annotate("FixGroup", { description: "Rows waiting on the same change: one accept settles them all." }),
  withStatics(() => ({ fromFix: groupFromFix }))
)

export type FixGroup = typeof FixGroup.Type

/**
 * The value a group's heading names: its label, or the value its rows become; none when each row ends in its own.
 *
 * @category getters
 */
export const headingValue = (group: Pick<FixGroup, "heading" | "to">): O.Option<string> =>
  GroupHeading.match(group.heading, {
    Value: () => O.some(group.to),
    Labelled: ({ label }) => O.some(label),
    Mixed: () => O.none()
  })
export declare namespace FixGroup {
  /**
   * `FixGroup` as it is encoded.
   *
   * @see {@link FixGroup} for the schema that checks fields such as `id` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly kind: string
    readonly column: ColumnKey.Encoded
    readonly to: string
    readonly heading: GroupHeading.Encoded
    readonly by: O.Option<FixSource.Encoded>
    readonly confidence: O.Option<Confidence.Encoded>
    readonly variants: ReadonlyArray<Variant.Encoded>
    readonly rowIds: ReadonlyArray<RowKey.Encoded>
    readonly why: Why.Encoded
  }
}
