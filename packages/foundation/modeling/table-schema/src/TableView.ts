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

import { FormatChoiceId } from "./FormatChoice.ts"
import { GroupPath } from "./Group.ts"
import { PropertyApiName } from "./Identifier.ts"
import { Calculation } from "./Totals.ts"
import { $I } from "./internal/identity.ts"

/**
 * Where a column is held when the table scrolls sideways.
 *
 * **Details**
 *
 * At the start, at the end, or nowhere.
 *
 * @see {@link ColumnPin.Encoded} for the input alternatives including `"None"` and `"End"`
 * @category models
 */
export const ColumnPin = LiteralKit(["Start", "End", "None"]).pipe(
  $I.annotate("ColumnPin", { description: "Where a column is held when the table scrolls sideways." })
)

export type ColumnPin = typeof ColumnPin.Type

export declare namespace ColumnPin {
  /**
   * `ColumnPin` on the wire.
   *
   * @see {@link ColumnPin} for the schema that distinguishes the cases including `"None"` and `"End"`
   * @category models
   */
  export type Encoded = "None" | "End" | "Start"
}

/**
 * The run of columns a column moves within in the View list.
 *
 * **Details**
 *
 * The {@link ColumnPin} positions group columns held at the start, nowhere or at the end, or, for a column the table's definition holds, none (it stays where it is).
 *
 * @see {@link ColumnRun.Encoded} for the input alternatives including `"None"` and `"End"`
 * @category models
 */
export const ColumnRun = LiteralKit(["Start", "None", "End", "Held"]).pipe(
  $I.annotate("ColumnRun", { description: "The run of columns a column moves within in the View list." })
)

export type ColumnRun = typeof ColumnRun.Type

export declare namespace ColumnRun {
  /**
   * `ColumnRun` on the wire.
   *
   * @see {@link ColumnRun} for the schema that distinguishes the cases including `"None"` and `"End"`
   * @category models
   */
  export type Encoded = "None" | "End" | "Start" | "Held"
}

/**
 * A column's width in pixels, from 48 to 800.
 *
 * **Details**
 *
 * A column's width in pixels: a whole number from 48 to 800.
 *
 * @see {@link ColumnWidth.Encoded} for the column width supplied as a number
 * @category models
 */
export const ColumnWidth = S.Int.check(
  S.isBetween(
    { minimum: 48, maximum: 800 },
    {
      title: "Column width",
      description: "A column's width in pixels, from 48 to 800.",
      expected: "a column width from 48 to 800 pixels"
    }
  )
).pipe($I.annotate("ColumnWidth", { description: "A column's width in pixels, from 48 to 800." }))

export type ColumnWidth = typeof ColumnWidth.Type

export declare namespace ColumnWidth {
  /**
   * `ColumnWidth` on the wire.
   *
   * @see {@link ColumnWidth} for the schema that checks the column width supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * One column as the person sees it.
 *
 * **Details**
 *
 * Hidden or shown, pinned or not ({@link ColumnPin}), its {@link ColumnWidth} (none: the column takes the room the others leave, as a held list's column with no width does today), the {@link FormatChoiceId} chosen for it (none: Default, the column's own drawing), and the {@link Calculation} chosen under it in the totals row (none: nothing chosen).
 *
 * @see {@link ColumnView.Encoded} for fields such as `property` and `hidden`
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

export declare namespace ColumnView {
  /**
   * `ColumnView` on the wire.
   *
   * @see {@link ColumnView} for the schema that checks fields such as `property` and `hidden`
   * @category models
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
    expected: "a view that names each property at most once"
  }
)

const groupedOnce = S.makeFilter((names: ReadonlyArray<PropertyApiName>) => A.dedupe(names).length === names.length, {
  title: "Each grouping once",
  description: "A view groups by each property at most once.",
  expected: "a view that groups by each property at most once"
})

/**
 * A table's view: its columns in display order.
 *
 * **Details**
 *
 * Each {@link ColumnView} names a different property. Coverage and column type icons default to off. Grouping columns run from outermost to innermost. Each closed group has a {@link GroupPath}. By default the table has no grouping columns and all groups are open.
 *
 * @see {@link TableView.Encoded} for fields such as `columns` and `coverage`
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

export declare namespace TableView {
  /**
   * `TableView` on the wire.
   *
   * @see {@link TableView} for the schema that checks fields such as `columns` and `coverage`
   * @category models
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
 * How a screen lays one column out when the table opens.
 *
 * **Details**
 *
 * Its {@link ColumnWidth} (none takes the room the others leave) and, for a column that may step aside when the page is short of room, its place in that queue (lowest steps aside first); a column with no place always shows; and where its {@link ColumnPin} holds it when the table scrolls sideways (a held list pins its first column at the start and its end columns at the end). Today's Items columns are written this way (`ItemColumnLayout.data.ts`).
 *
 * @see {@link ColumnLayout.Encoded} for fields such as `property` and `width`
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

export declare namespace ColumnLayout {
  /**
   * `ColumnLayout` on the wire.
   *
   * @see {@link ColumnLayout} for the schema that checks fields such as `property` and `width`
   * @category models
   */
  export interface Encoded {
    readonly property: string
    readonly width?: number
    readonly stepsAside?: number
    readonly pin?: ColumnPin.Encoded
  }
}
