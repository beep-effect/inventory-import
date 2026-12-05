/**
 * Groups as data: which value of a column a group holds (its key), how a group is named in the view and the address
 * (its path, each level's key as text), and one level a screen asks a source to group by (the column, and the sibling
 * its unit is read from). Rows are grouped by the exact values of one or more columns, nested in the order chosen
 * (decision exact-groups-nested-with-subtotals); the groups themselves come back in the summary (`Totals.ts`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { ScalarValue } from "../core/Value/Value.model.ts"
import { $I } from "../internal/identity.ts"

/**
 * The value one group holds in its column.
 *
 * - `Value`: the value as the wire carries it (the port's operand: a day or an instant as its text, a long or a
 *   decimal as its digits) and, where the column reads a unit from a sibling, that unit: 10 EA and 10 BX are two groups.
 * - `NotSet`: the rows whose value is blank (decision a-calculation-skips-blank-values reads a blank the same way).
 *
 * @category models
 */
export const GroupedValue = S.TaggedUnion({
  Value: {
    value: ScalarValue.annotateKey({ description: "The value the group's rows hold, as the wire carries it." }),
    unit: S.OptionFromOptionalKey(S.String).pipe(
      S.annotateKey({ description: "The unit the group's rows hold beside it; none where the column reads no unit." })
    )
  },
  NotSet: {}
}).pipe($I.annotate("GroupedValue", { description: "The value one group holds in its column, or Not set." }))

/**
 * Runtime type of {@link GroupedValue}.
 *
 * @category models
 */
export type GroupedValue = typeof GroupedValue.Type

/**
 * Companion namespace for {@link GroupedValue}.
 *
 * @category type-level
 */
export declare namespace GroupedValue {
  /**
   * Encoded form of {@link GroupedValue}.
   *
   * @category type-level
   */
  export type Encoded =
    | { readonly _tag: "Value"; readonly value: ScalarValue.Encoded; readonly unit?: string }
    | { readonly _tag: "NotSet" }
}

/**
 * A group named from the outermost level in: each level's key as its text (`groupedValueText`: the value as the wire
 * carries it, its unit after a space, the empty text for Not set). The view keeps the closed groups this way, and the
 * address writes them so; a path that names no group is kept harmlessly.
 *
 * @category models
 */
export const GroupPath = S.NonEmptyArray(
  S.String.annotateKey({ description: "One level's key, as its text; empty for Not set." })
).pipe($I.annotate("GroupPath", { description: "A group named by each level's key, outermost first." }))

/**
 * Runtime type of {@link GroupPath}.
 *
 * @category models
 */
export type GroupPath = typeof GroupPath.Type

/**
 * Companion namespace for {@link GroupPath}.
 *
 * @category type-level
 */
export declare namespace GroupPath {
  /**
   * Encoded form of {@link GroupPath}.
   *
   * @category type-level
   */
  export type Encoded = readonly [string, ...ReadonlyArray<string>]
}

/**
 * One level a screen asks a source to group rows by: the column, and the sibling whose text is its unit (none where its
 * own format reads no unit), so a group holds one value in one unit.
 *
 * @category models
 */
export class GroupLevel extends S.Opaque<GroupLevel, { readonly brand: unique symbol }>()(
  S.Struct({
    property: PropertyApiName.annotateKey({ description: "The column the rows are grouped by." }),
    unit: S.OptionFromOptionalKey(PropertyApiName).pipe(
      S.annotateKey({
        description: "The sibling the column's own format reads its unit from; none when it reads none."
      }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("GroupLevel", { description: "One level a screen asks a source to group rows by." }))
) {}

/**
 * Companion namespace for {@link GroupLevel}.
 *
 * @category type-level
 */
export declare namespace GroupLevel {
  /**
   * Encoded form of {@link GroupLevel}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly property: string
    readonly unit?: string
  }
}
