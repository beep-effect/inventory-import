/**
 * What takes one assistant change back, as the conversation keeps it in this browser. Its stored text is pinned by
 * the table view's test and the stored conversation's: a change to it drops the person's Undo buttons after a
 * release.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { $I } from "../../internal/identity.ts"
import { FilterRestore } from "./FilterRestore.value.ts"
import { Sort } from "./Sort.value.ts"
import { ViewFilter } from "./ViewFilter.value.ts"

/** What takes one change back: each part it holds is put back as it was before the change. */
class StoredPatch extends S.Opaque<StoredPatch, { readonly brand: unique symbol }>()(
  S.Struct({
    sorting: Sort.pipe(
      S.Array,
      S.annotateKey({ description: "The previous order of the table" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    column: S.String.annotateKey({ description: "The column whose prior filters are restored" }).pipe(
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    columnFilters: ViewFilter.pipe(
      S.Array,
      S.annotateKey({ description: "The previous filters on the column named by this patch" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    filters: ViewFilter.pipe(
      S.Array,
      S.annotateKey({ description: "The previous filters on all columns, which take precedence over one column" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    visibility: S.Record(S.String, S.Boolean).pipe(
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    search: S.String.pipe(S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone))
  }).pipe($I.annotate("StoredPatch", { description: "The previous table values restored when one change is undone" }))
) {}
class PatchModel extends S.Opaque<PatchModel, { readonly brand: unique symbol }>()(
  S.Struct({
    sorting: StoredPatch.fields.sorting,
    filterRestore: FilterRestore.pipe(
      S.annotateKey({ description: "Filters restored by undo" }),
      S.withConstructorDefault(Effect.succeed(FilterRestore.cases.None.make({})))
    ),
    visibility: StoredPatch.fields.visibility,
    search: StoredPatch.fields.search
  }).pipe($I.annotate("PatchModel", { description: "The table state restored by undo" }))
) {}

/**
 * A saved table change decoded with the historical undo precedence
 *
 * **Details**
 *
 * The decoded {@link FilterRestore} uses the full filter list when present. Otherwise it restores one column
 * if the patch names one, or leaves the filters alone.
 *
 * @see {@link Patch.Encoded} for fields such as `sorting` and `column`
 * @category models
 */
export const Patch = StoredPatch.pipe(
  S.decodeTo(
    S.toType(PatchModel),
    SchemaTransformation.transform({
      decode: ({ sorting, column, columnFilters, filters, visibility, search }: StoredPatch): PatchModel =>
        PatchModel.make({
          sorting,
          visibility,
          search,
          filterRestore: O.match(filters, {
            onSome: (filters) => FilterRestore.cases.All.make({ filters }),
            onNone: () =>
              O.match(column, {
                onNone: () => FilterRestore.cases.None.make({}),
                onSome: (column) =>
                  FilterRestore.cases.Column.make({
                    column,
                    filters: O.match(columnFilters, { onNone: A.empty, onSome: identity })
                  })
              })
          })
        }),
      encode: ({ sorting, filterRestore, visibility, search }: PatchModel): StoredPatch =>
        StoredPatch.make({
          sorting,
          visibility,
          search,
          ...FilterRestore.match(filterRestore, {
            None: () => ({}),
            Column: ({ column, filters }) => ({ column: O.some(column), columnFilters: O.some(filters) }),
            All: ({ filters }) => ({ filters: O.some(filters) })
          })
        })
    })
  ),
  $I.annotate("Patch", { description: "A saved table change decoded with the historical undo precedence" })
)
export type Patch = typeof Patch.Type
export declare namespace Patch {
  /**
   * The encoded form accepted by the `Patch` schema.
   *
   * @see {@link Patch} for the schema that checks fields such as `sorting` and `column`
   * @category models
   */
  export interface Encoded {
    readonly sorting?: ReadonlyArray<Sort.Encoded>
    readonly column?: string
    readonly columnFilters?: ReadonlyArray<ViewFilter.Encoded>
    readonly filters?: ReadonlyArray<ViewFilter.Encoded>
    readonly visibility?: R.ReadonlyRecord<string, boolean>
    readonly search?: string
  }
}
