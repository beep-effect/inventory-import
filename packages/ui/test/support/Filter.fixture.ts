/** Builds column filter fixtures with the same operator and variant domains as the table.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { ColumnFilterItem } from "@inventory/ui/components/data-table/data-table-types"
import { FilterOperators, FilterVariants } from "@inventory/ui/components/data-table/data-table-utils"

class FilterFixture extends S.Opaque<FilterFixture, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.annotateKey({ description: "The filtered column identifier" }),
    variant: FilterVariants.annotateKey({ description: "The column's filter variant" }),
    operator: FilterOperators.annotateKey({ description: "The predicate applied to the column" }),
    value: S.Union([S.String, S.String.pipe(S.Array, S.mutable)]).annotateKey({ description: "The predicate input" }),
    filterId: S.String.annotateKey({ description: "The identifier of this filter entry" })
  }).annotate({ description: "A column filter fixture shared by the address and row-model tests." })
) {}

const decodeFilterFixture = S.decodeUnknownResult(FilterFixture)
export const filterFixture = (input: unknown): ColumnFilterItem =>
  Result.getOrThrowWith(decodeFilterFixture(input), identity)
