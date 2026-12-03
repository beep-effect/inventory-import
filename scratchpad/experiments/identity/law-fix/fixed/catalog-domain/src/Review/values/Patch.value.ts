/**
 * What one press did to one row, as a group's act holds it: accept, edit, leave out, keep, put back, revert or answer
 * a stored item. The one thing not to break: a patch names only a field an item has, so none is laid half.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"

import { StoredChoiceKind } from "@inventory/catalog-contract/Import/values/StoredChoice.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"

import { $I } from "../../internal/identity.ts"

// A field of an item as text, as a decision names it (`RowDecision` holds its lists and its typed values by the same
// names): a patch that names anything else is no patch, so none is laid half.
const fieldName = S.String.check(S.isPattern(new RegExp(`^(${A.join(fields, "|")})$`))).annotate({
  description: "A field of an item, by its name"
})

/**
 * What one press did to one row, read from the press and never from the row's later state: an `accept` says whether
 * it also put an undone rule fix back in force (`lift`), because the rows a screen draws change with the decisions and
 * would answer that differently later. `stored` is the answer for a row whose SKU is stored with other values, which a
 * decision holds apart from the typed values.
 */
export const Patch = S.Union([
  S.Struct({
    kind: S.tag("accept"),
    column: fieldName.annotateKey({ description: "The field whose proposal was accepted" }),
    lift: S.Boolean.annotateKey({ description: "True when the accept put an undone rule fix back in force" })
  }),
  S.Struct({
    kind: S.tag("edit"),
    column: fieldName.annotateKey({ description: "The field typed in" }),
    // A decision holds a typed value of at most 32767 characters (the contract's `RowDecision`), so a patch that
    // decodes is one `applyPatch` can lay.
    value: S.String.check(S.isMaxLength(32767)).annotateKey({
      description: "The value typed, as text, at most a spreadsheet cell's 32767 characters"
    })
  }),
  S.Struct({ kind: S.tag("leaveOut") }),
  S.Struct({ kind: S.tag("keep") }),
  S.Struct({ kind: S.tag("putBack") }),
  S.Struct({
    kind: S.tag("revert"),
    column: fieldName.annotateKey({ description: "The field whose fix or proposal was undone" })
  }),
  S.Struct({
    kind: S.tag("stored"),
    choice: StoredChoiceKind.pick(["keep", "replace"]).annotateKey({
      description: "keep: the stored item stays. replace: the file's row replaces it"
    })
  })
]).pipe($I.annotate("Patch", { description: "What one press did to one row" }), S.toTaggedUnion("kind"))
/** The decoded value of `Patch`. */
export type Patch = typeof Patch.Type
/** `Patch` on the wire. */
export declare namespace Patch {
  export type Encoded =
    | { readonly kind: "accept"; readonly column: string; readonly lift: boolean }
    | { readonly kind: "edit"; readonly column: string; readonly value: string }
    | { readonly kind: "leaveOut" }
    | { readonly kind: "keep" }
    | { readonly kind: "putBack" }
    | { readonly kind: "revert"; readonly column: string }
    | { readonly kind: "stored"; readonly choice: "keep" | "replace" }
}
