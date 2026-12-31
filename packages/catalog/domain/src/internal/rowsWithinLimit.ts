/**
 * The number of rows a staged file may have, for a schema that keeps its rows as they are.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import type * as S from "effect/Schema"

import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"

/**
 * `kept` with `StagedTable`'s own check on the number of rows, so that the limit is said once.
 *
 * @category combinators
 */
export const rowsWithinLimit = <Row>(kept: S.declare<ReadonlyArray<Row>>): S.declare<ReadonlyArray<Row>> =>
  O.match(O.fromUndefinedOr(StagedTable.fields.rows.ast.checks), {
    onNone: () => kept,
    onSome: (checks) => kept.check(...checks)
  })
