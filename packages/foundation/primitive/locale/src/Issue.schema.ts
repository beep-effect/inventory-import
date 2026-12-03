/**
 * The kind of schema failure and its schema-supplied parameters. Rejected input is never part of the wire value.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import type * as SchemaIssue from "effect/SchemaIssue"

/** A check's stable representation, or a leaf of Effect's issue tree. */
export const Issue = S.TaggedUnion({
  Check: { id: S.String, payload: S.Json },
  InvalidType: {},
  InvalidValue: {},
  MissingKey: {},
  UnexpectedKey: {},
  Forbidden: {},
  OneOf: {},
  AnyOf: {}
}).annotate({ identifier: "LocaleIssue", description: "The schema check or leaf that failed" })
export type Issue = typeof Issue.Type
export declare namespace Issue {
  export type Encoded =
    | { readonly _tag: "Check"; readonly id: string; readonly payload: S.Json }
    | { readonly _tag: "InvalidType" }
    | { readonly _tag: "InvalidValue" }
    | { readonly _tag: "MissingKey" }
    | { readonly _tag: "UnexpectedKey" }
    | { readonly _tag: "Forbidden" }
    | { readonly _tag: "OneOf" }
    | { readonly _tag: "AnyOf" }
}

/** One issue at the location of its value. */
export class LocatedIssue extends S.Opaque<LocatedIssue, { readonly brand: unique symbol }>()(
  S.Struct({ path: S.Array(S.Union([S.String, S.Int])), issue: Issue })
) {}
export declare namespace LocatedIssue {
  export interface Encoded {
    readonly path: ReadonlyArray<string | number>
    readonly issue: Issue.Encoded
  }
}

/** Collect the leaves, keeping the outer check and path as Effect's formatter does. */
export const locatedIssues = ({
  root,
  slot
}: {
  readonly root: SchemaIssue.Issue
  readonly slot: string
}): ReadonlyArray<LocatedIssue> => {
  type Location = {
    readonly issue: SchemaIssue.Issue
    readonly path: ReadonlyArray<string | number>
    readonly check: O.Option<Issue>
  }
  const walk = ({ issue, path, check }: Location): ReadonlyArray<LocatedIssue> => {
    const leaf = (kind: Issue) => [LocatedIssue.make({ path, issue: O.isSome(check) ? check.value : kind })]
    return Match.valueTags(issue, {
      Filter: (filter) =>
        walk({
          issue: filter.issue,
          path,
          check: O.orElse(check, () =>
            O.map(O.fromUndefinedOr(filter.filter.annotations?.representation), ({ id, payload }) =>
              Issue.cases.Check.make({ id, payload })
            )
          )
        }),
      Pointer: (pointer) =>
        walk({
          issue: pointer.issue,
          path: [...path, ...A.map(pointer.path, (key) => (P.isNumber(key) ? key : String(key)))],
          check
        }),
      Encoding: (encoding) => walk({ issue: encoding.issue, path, check }),
      AnyOf: (union) =>
        A.isReadonlyArrayEmpty(union.issues)
          ? leaf(Issue.cases.AnyOf.make({}))
          : A.flatMap(union.issues, (one) => walk({ issue: one, path, check })),
      Composite: (group) => A.flatMap(group.issues, (one) => walk({ issue: one, path, check })),
      MissingKey: () => leaf(Issue.cases.MissingKey.make({})),
      UnexpectedKey: () => leaf(Issue.cases.UnexpectedKey.make({})),
      Forbidden: () => leaf(Issue.cases.Forbidden.make({})),
      OneOf: () => leaf(Issue.cases.OneOf.make({})),
      InvalidType: () => leaf(Issue.cases.InvalidType.make({})),
      InvalidValue: () => leaf(Issue.cases.InvalidValue.make({}))
    })
  }
  return walk({ issue: root, path: [slot], check: O.none() })
}
