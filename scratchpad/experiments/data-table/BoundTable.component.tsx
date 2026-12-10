/**
 * A derived table drawn from its binding, keyed by it, or why the binding could not be built. The one thing not to
 * break: a row that could not be typed says its refusal, never a guess at a table.
 *
 * @packageDocumentation
 */

import * as Result from "effect/Result"

import type * as React from "react"

import type { HeldTableBinding } from "@inventory/data-table/HeldTable.rules"
import { BuildFailure } from "@inventory/data-table/Table.rules"
import { UntypedNote } from "@inventory/data-table/UntypedNote.component"

import { DataTableResult } from "./DataTableResult.component.tsx"

/**
 * What a bound table is given: what the drawn table takes, but its binding as it was built or refused.
 *
 * @category models
 */
export type BoundTableProps<Row> = Omit<React.ComponentProps<typeof DataTableResult<Row>>, "binding"> & {
  readonly binding: Result.Result<HeldTableBinding<Row>, BuildFailure>
}

/**
 * The table its binding draws, keyed by the binding, or the refusal of a binding that could not be built.
 *
 * @category components
 */
export const BoundTable = <Row,>(props: BoundTableProps<Row>) =>
  Result.match(props.binding, {
    onFailure: (failure) =>
      BuildFailure.$is("Untyped")(failure) ? (
        <UntypedNote fields={failure.fields} />
      ) : (
        <p role="alert">Could not read the table definition.</p>
      ),
    onSuccess: (binding) => <DataTableResult key={binding.id} {...props} binding={binding} />
  })
