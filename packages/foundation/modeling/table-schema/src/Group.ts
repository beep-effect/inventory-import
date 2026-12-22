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

import { PropertyApiName } from "./Identifier.ts"
import { ScalarValue } from "./Value.ts"
import { $I } from "./internal/identity.ts"

/**
 * The value one group holds in its column, or Not set.
 *
 * **Details**
 *
 * The value one group holds in its column.
 *
 * - `Value`: the wire value ({@link ScalarValue}, the port's operand: a day or an instant as its text, a long or a
 *   decimal as its digits) and, where the column reads a unit from a sibling, that unit: 10 EA and 10 BX are two groups.
 * - `NotSet`: the rows whose value is blank (decision a-calculation-skips-blank-values reads a blank the same way).
 *
 * @see {@link GroupedValue.Encoded} for the scalar and optional unit a group can carry, or the `NotSet` tag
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

export type GroupedValue = typeof GroupedValue.Type

export declare namespace GroupedValue {
  /**
   * `GroupedValue` on the wire.
   *
   * @see {@link GroupedValue} for the schema that distinguishes an empty group key from a value with a unit
   * @category models
   */
  export type Encoded =
    | { readonly value: string | number | boolean; readonly _tag: "Value"; readonly unit?: string }
    | { readonly _tag: "NotSet" }
}

/**
 * A group named by each level's key, outermost first.
 *
 * **Details**
 *
 * A group named from the outermost level in: each level's {@link GroupedValue} as text (`groupedValueText`: the value as the wire carries it, its unit after a space, the empty text for Not set). The view keeps the closed groups this way, and the address writes them so; a path that names no group is kept harmlessly.
 *
 * @see {@link GroupPath.Encoded} for the `readonly [string, ...ReadonlyArray<string>]` input for GroupPath
 * @category models
 */
export const GroupPath = S.NonEmptyArray(
  S.String.annotateKey({ description: "One level's key, as its text; empty for Not set." })
).pipe($I.annotate("GroupPath", { description: "A group named by each level's key, outermost first." }))

export type GroupPath = typeof GroupPath.Type

export declare namespace GroupPath {
  /**
   * `GroupPath` on the wire.
   *
   * @see {@link GroupPath} for the schema that checks the `readonly [string, ...ReadonlyArray<string>]` input for GroupPath
   * @category models
   */
  export type Encoded = readonly [string, ...ReadonlyArray<string>]
}

/**
 * One level a screen asks a source to group rows by.
 *
 * **Details**
 *
 * A {@link PropertyApiName} identifies the grouping column and another names the sibling that supplies its unit, when needed. Each {@link GroupedValue} records one value in one unit.
 *
 * @see {@link GroupLevel.Encoded} for the `property` and `unit` fields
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

export declare namespace GroupLevel {
  /**
   * `GroupLevel` on the wire.
   *
   * @see {@link GroupLevel} for the schema that checks the `property` and `unit` fields
   * @category models
   */
  export interface Encoded {
    readonly property: string
    readonly unit?: string
  }
}
