/**
 * What one press did to one row, as a group's act holds it: accept, edit, leave out, keep, put back, revert or answer
 * a stored item. The one thing not to break: a patch names only a field an item has, so none is laid half.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { StoredChoiceKind } from "@inventory/catalog-contract/Import/values/StoredChoice.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"

import { $I } from "../../internal/identity.ts"

// A field of an item as text, as a decision names it (`RowDecision` holds its lists and its typed values by the same
// names): a patch that names anything else is no patch, so none is laid half.
const fieldName = S.String.check(S.isPattern(new RegExp(`^(${A.join(fields, "|")})$`))).annotate({
  description: "A field of an item, by its name"
})

/**
 * What one press did to one row
 *
 * **Details**
 *
 * What one press did to one row, read from the press and never from the row's later state: an `Accept` says whether
 * it also put an undone rule fix back in force (`lift`), because the rows a screen draws change with the decisions and
 * would answer that differently later. `stored` is the answer for a row whose SKU is stored with other values, which a
 * decision holds apart from the typed values.
 *
 * @see {@link Patch.Encoded} for the cases tagged `Accept` and `Edit` among others
 * @category models
 */
export const Patch = S.Union([
  S.Struct({
    kind: S.tag("Accept"),
    column: fieldName.annotateKey({ description: "The field whose proposal was accepted" }),
    lift: S.Boolean.annotateKey({ description: "True when the accept put an undone rule fix back in force" })
  }),
  S.Struct({
    kind: S.tag("Edit"),
    column: fieldName.annotateKey({ description: "The field typed in" }),
    // A decision holds a typed value of at most 32767 characters (the contract's `RowDecision`), so a patch that
    // decodes is one `applyPatch` can lay.
    value: S.String.check(S.isMaxLength(32767)).annotateKey({
      description: "The value typed, as text, at most a spreadsheet cell's 32767 characters"
    })
  }),
  S.Struct({ kind: S.tag("LeaveOut") }),
  S.Struct({ kind: S.tag("Keep") }),
  S.Struct({ kind: S.tag("PutBack") }),
  S.Struct({
    kind: S.tag("Revert"),
    column: fieldName.annotateKey({ description: "The field whose fix or proposal was undone" })
  }),
  S.Struct({
    kind: S.tag("Stored"),
    choice: StoredChoiceKind.pick(["Keep", "Replace"]).annotateKey({
      description: "keep: the stored item stays. replace: the file's row replaces it"
    })
  })
]).pipe(
  $I.annotate("ReviewPatch", { description: "What one press did to one row" }),
  S.toTaggedUnion("kind"),
  withStatics((schema) => ({
    equivalence: S.toEquivalence(schema),
    is: S.is(schema)
  }))
)
export type Patch = typeof Patch.Type
export declare namespace Patch {
  /**
   * The `Patch` shape as it is encoded.
   *
   * @see {@link Patch} for the schema that checks the cases tagged `Accept` and `Edit` among others
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Accept"; readonly column: string; readonly lift: boolean }
    | { readonly kind: "Edit"; readonly column: string; readonly value: string }
    | { readonly kind: "LeaveOut" }
    | { readonly kind: "Keep" }
    | { readonly kind: "PutBack" }
    | { readonly kind: "Revert"; readonly column: string }
    | { readonly kind: "Stored"; readonly choice: "Keep" | "Replace" }
}
