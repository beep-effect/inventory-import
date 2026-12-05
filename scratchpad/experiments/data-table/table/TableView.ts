/**
 * How a person looks at a table, as data: its columns in their order, which are hidden, which are pinned and how
 * wide each is. The query says which rows; the view says how they are laid out.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { $I } from "../internal/identity.ts"
import { FormatChoiceId } from "./FormatChoice.ts"
import { GroupPath } from "./Group.ts"
import { Calculation } from "./Totals.ts"

/**
 * Where a column is held when the table scrolls sideways: at the start, at the end, or nowhere.
 *
 * @category models
 */
export const ColumnPin = LiteralKit(["Start", "End", "None"]).pipe(
  $I.annotate("ColumnPin", { description: "Where a column is held when the table scrolls sideways." })
)

/**
 * Runtime type of {@link ColumnPin}.
 *
 * @category models
 */
export type ColumnPin = typeof ColumnPin.Type

/**
 * Companion namespace for {@link ColumnPin}.
 *
 * @category type-level
 */
export declare namespace ColumnPin {
  /**
   * Encoded form of {@link ColumnPin}.
   *
   * @category type-level
   */
  export type Encoded = typeof ColumnPin.Encoded
}

/**
 * The run of columns a column moves within in the View list: the ones held at the start, the ones held nowhere, the
 * ones held at the end, or, for a column the table's definition holds, none (it stays where it is).
 *
 * @category models
 */
export const ColumnRun = LiteralKit(["Start", "None", "End", "Held"]).pipe(
  $I.annotate("ColumnRun", { description: "The run of columns a column moves within in the View list." })
)

/**
 * Runtime type of {@link ColumnRun}.
 *
 * @category models
 */
export type ColumnRun = typeof ColumnRun.Type

/**
 * Companion namespace for {@link ColumnRun}.
 *
 * @category type-level
 */
export declare namespace ColumnRun {
  /**
   * Encoded form of {@link ColumnRun}.
   *
   * @category type-level
   */
  export type Encoded = typeof ColumnRun.Encoded
}

/**
 * A column's width in pixels: a whole number from 48 to 800.
 *
 * @category models
 */
export const ColumnWidth = S.Int.check(
  S.isBetween(
    { minimum: 48, maximum: 800 },
    {
      title: "Column width",
      description: "A column's width in pixels, from 48 to 800.",
      message: "Expected a column width from 48 to 800 pixels"
    }
  )
).pipe($I.annotate("ColumnWidth", { description: "A column's width in pixels, from 48 to 800." }))

/**
 * Runtime type of {@link ColumnWidth}.
 *
 * @category models
 */
export type ColumnWidth = typeof ColumnWidth.Type

/**
 * One column as the person sees it: hidden or shown, pinned or not, its width (none: the column takes the room
 * the others leave, as a held list's column with no width does today), the format chosen for it (none: Default,
 * the column's own drawing), and the calculation chosen under it in the totals row (none: nothing chosen).
 *
 * @category models
 */
export class ColumnView extends S.Opaque<ColumnView, { readonly brand: unique symbol }>()(
  S.Struct({
    property: PropertyApiName.annotateKey({ description: "The property the column shows." }),
    hidden: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the column is hidden; shown when not said." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    pin: ColumnPin.pipe(
      S.annotateKey({ description: "Where the column is held; nowhere when not said." }),
      S.withDecodingDefaultTypeKey(Effect.succeed<ColumnPin>("None")),
      S.withConstructorDefault(Effect.succeed<ColumnPin>("None"))
    ),
    width: S.OptionFromOptionalKey(ColumnWidth).pipe(
      S.annotateKey({ description: "The column's width; none takes the room the others leave." }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    format: S.OptionFromOptionalKey(FormatChoiceId).pipe(
      S.annotateKey({ description: "The format chosen for the column, by its id; none draws it as it opened." }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    total: S.OptionFromOptionalKey(Calculation).pipe(
      S.annotateKey({
        description: "The calculation chosen under the column in the totals row; none when nothing is."
      }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("ColumnView", { description: "One column as the person sees it." }))
) {}

/**
 * Companion namespace for {@link ColumnView}.
 *
 * @category type-level
 */
export declare namespace ColumnView {
  /**
   * Encoded form of {@link ColumnView}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly property: string
    readonly hidden?: boolean
    readonly pin?: ColumnPin.Encoded
    readonly width?: number
    readonly format?: string
    readonly total?: Calculation.Encoded
  }
}

const eachOnce = S.makeFilter(
  (columns: ReadonlyArray<ColumnView>) =>
    A.dedupe(A.map(columns, (column) => column.property)).length === columns.length,
  {
    title: "Each column once",
    description: "A view names each property at most once.",
    message: "A view names a property twice"
  }
)

const groupedOnce = S.makeFilter((names: ReadonlyArray<PropertyApiName>) => A.dedupe(names).length === names.length, {
  title: "Each grouping once",
  description: "A view groups by each property at most once.",
  message: "A view groups by a property twice"
})

/**
 * A table's view: its columns in display order, each property at most once, whether the coverage line under the
 * headings is on and whether each heading shows its column's type icon (each off when not said, so the table first
 * reads as today's), the columns its rows are grouped by,
 * outermost first (none when not said), and the groups that are closed (all open when not said).
 *
 * @category models
 */
export class TableView extends S.Opaque<TableView, { readonly brand: unique symbol }>()(
  S.Struct({
    columns: S.NonEmptyArray(ColumnView).pipe(
      S.check(eachOnce),
      S.annotateKey({ description: "The columns in display order, each property once." })
    ),
    coverage: S.Boolean.pipe(
      S.annotateKey({ description: "Whether each heading says how many rows hold a value; off when not said." }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    typeIcons: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether each heading shows an icon for its column's data type; off when not said."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    groupBy: S.Array(PropertyApiName).pipe(
      S.check(groupedOnce),
      S.annotateKey({ description: "The columns the rows are grouped by, outermost first; none when not said." }),
      S.withDecodingDefaultTypeKey(Effect.succeed<ReadonlyArray<PropertyApiName>>([])),
      S.withConstructorDefault(Effect.succeed<ReadonlyArray<PropertyApiName>>([]))
    ),
    closed: S.Array(GroupPath).pipe(
      S.annotateKey({ description: "The groups that are closed, each by its path; all open when not said." }),
      S.withDecodingDefaultTypeKey(Effect.succeed<ReadonlyArray<GroupPath>>([])),
      S.withConstructorDefault(Effect.succeed<ReadonlyArray<GroupPath>>([]))
    )
  }).pipe($I.annotate("TableView", { description: "A table's view: its columns in display order." }))
) {}

/**
 * Companion namespace for {@link TableView}.
 *
 * @category type-level
 */
export declare namespace TableView {
  /**
   * Encoded form of {@link TableView}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly columns: A.NonEmptyReadonlyArray<ColumnView.Encoded>
    readonly coverage?: boolean
    readonly typeIcons?: boolean
    readonly groupBy?: ReadonlyArray<string>
    readonly closed?: ReadonlyArray<GroupPath.Encoded>
  }
}

/**
 * How a screen lays one column out when the table opens: its width (none takes the room the others leave) and, for a
 * column that may step aside when the page is short of room, its place in that queue (lowest steps aside first); a
 * column with no place always shows; and where it is held when the table scrolls sideways (a held list pins its first
 * column at the start and its end columns at the end). Today's Items columns are written this way (`ItemColumnLayout.data.ts`).
 *
 * @category models
 */
export class ColumnLayout extends S.Opaque<ColumnLayout, { readonly brand: unique symbol }>()(
  S.Struct({
    property: PropertyApiName.pipe(S.annotateKey({ description: "The property the column shows." })),
    width: ColumnWidth.pipe(
      S.annotateKey({ description: "The column's width; none takes the room the others leave." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    stepsAside: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "Its place in the queue to step aside when short of room; none always shows." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    pin: ColumnPin.pipe(
      S.annotateKey({ description: "Where the column is held when the table opens; nowhere when not said." }),
      S.withDecodingDefaultTypeKey(Effect.succeed<ColumnPin>("None")),
      S.withConstructorDefault(Effect.succeed<ColumnPin>("None"))
    )
  }).pipe($I.annotate("ColumnLayout", { description: "How a screen lays one column out when the table opens." }))
) {}

/**
 * Companion namespace for {@link ColumnLayout}.
 *
 * @category type-level
 */
export declare namespace ColumnLayout {
  /**
   * Encoded form of {@link ColumnLayout}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly property: string
    readonly width?: number
    readonly stepsAside?: number
    readonly pin?: ColumnPin.Encoded
  }
}
