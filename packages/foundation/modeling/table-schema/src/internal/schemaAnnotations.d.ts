/**
 * The `effect/Schema` augmentation that types a row's default table and each field's column settings.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"

import type { ColumnAnnotation } from "../TableAnnotations.ts"
import type { TableOpening } from "../TableDefinition.ts"

declare module "effect/Schema" {
  namespace Annotations {
    interface Key<T> {
      readonly dataTableColumn?: ColumnAnnotation | undefined
      readonly dataTable?: never
    }
    interface Bottom<T, TypeParameters extends ReadonlyArray<Constraint>> {
      readonly dataTable?:
        | { readonly columns: A.NonEmptyReadonlyArray<string>; readonly opening: TableOpening }
        | undefined
      readonly dataTableColumn?: never
    }
  }
}
