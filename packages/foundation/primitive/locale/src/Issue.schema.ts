/**
 * The kind of schema failure and its schema-supplied parameters. Rejected input is never part of the wire value.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as SchemaIssue from "effect/SchemaIssue"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/** A check's stable representation, or a leaf of Effect's issue tree. */
export const Issue = S.TaggedUnion({
  Check: {
    id: S.String.annotateKey({ description: "The stable name of the violated schema check" }),
    payload: S.Json.annotateKey({ description: "Public parameters of the check, such as its bounds" })
  },
  InvalidType: {},
  InvalidValue: {},
  MissingKey: {},
  UnexpectedKey: {},
  Forbidden: {},
  OneOf: {},
  AnyOf: {}
}).pipe($I.annotate("Issue", { description: "The schema check or leaf that failed" }))
export type Issue = typeof Issue.Type
export declare namespace Issue {
  export type Check = Extract<Issue, { readonly _tag: "Check" }>
  export namespace Check {
    export type Encoded = { readonly _tag: "Check"; readonly id: string; readonly payload: S.Json }
  }
  export type InvalidType = Extract<Issue, { readonly _tag: "InvalidType" }>
  export namespace InvalidType {
    export type Encoded = { readonly _tag: "InvalidType" }
  }
  export type InvalidValue = Extract<Issue, { readonly _tag: "InvalidValue" }>
  export namespace InvalidValue {
    export type Encoded = { readonly _tag: "InvalidValue" }
  }
  export type MissingKey = Extract<Issue, { readonly _tag: "MissingKey" }>
  export namespace MissingKey {
    export type Encoded = { readonly _tag: "MissingKey" }
  }
  export type UnexpectedKey = Extract<Issue, { readonly _tag: "UnexpectedKey" }>
  export namespace UnexpectedKey {
    export type Encoded = { readonly _tag: "UnexpectedKey" }
  }
  export type Forbidden = Extract<Issue, { readonly _tag: "Forbidden" }>
  export namespace Forbidden {
    export type Encoded = { readonly _tag: "Forbidden" }
  }
  export type OneOf = Extract<Issue, { readonly _tag: "OneOf" }>
  export namespace OneOf {
    export type Encoded = { readonly _tag: "OneOf" }
  }
  export type AnyOf = Extract<Issue, { readonly _tag: "AnyOf" }>
  export namespace AnyOf {
    export type Encoded = { readonly _tag: "AnyOf" }
  }
  export type Encoded =
    | Check.Encoded
    | InvalidType.Encoded
    | InvalidValue.Encoded
    | MissingKey.Encoded
    | UnexpectedKey.Encoded
    | Forbidden.Encoded
    | OneOf.Encoded
    | AnyOf.Encoded
}

const maxPathSegments = 12
const maxPathKeyLength = 128
const maxIssueNodes = 256

/** One issue at the location of its value. */
export class LocatedIssue extends S.Opaque<LocatedIssue, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.Array(
      S.Union([
        S.String.check(S.isMaxLength(maxPathKeyLength)).annotateKey({ description: "The property name" }),
        S.Int.annotateKey({ description: "The array index" })
      ]).annotateKey({
        description: "A property name or an array index"
      })
    )
      .check(S.isMaxLength(maxPathSegments))
      .annotateKey({ description: "The location of the rejected value in the request" }),
    issue: Issue.annotateKey({ description: "The check or leaf at this location" })
  }).pipe($I.annotate("LocatedIssue", { description: "One validation issue at the location of its value" }))
) {
  static readonly FromJson = S.fromJsonString(LocatedIssue).pipe(
    withStatics((codec) => ({
      encodeResult: S.encodeResult(codec)
    }))
  )

  static readonly Collection = S.Array(LocatedIssue).pipe(
    withStatics((collection) => ({
      FromJson: S.fromJsonString(collection).pipe(withStatics((codec) => ({ encodeResult: S.encodeResult(codec) })))
    }))
  )
}
export declare namespace LocatedIssue {
  export interface Encoded {
    readonly path: ReadonlyArray<string | number>
    readonly issue: Issue.Encoded
  }
}

/** The maximum number of issues one rejection sends. */
export const maxRequestIssues = 32
/** The maximum UTF-8 size in bytes of a request rejection body. */
export const maxRequestRejectionBytes = 8192

const utf8 = new TextEncoder()

/** Collect a bounded prefix in Effect's issue order, keeping the outer check and the path of each leaf. */
export const locatedIssues = ({
  root,
  slot
}: {
  readonly root: SchemaIssue.Issue
  readonly slot: string
}): { readonly errors: ReadonlyArray<LocatedIssue>; readonly more: boolean } => {
  const errors: Array<LocatedIssue> = []
  let more = false
  let visited = 0
  // Reserve room for the rejection's envelope. Charge each issue for its JSON and a separating comma.
  let bytesLeft = maxRequestRejectionBytes - 64
  const walk = ({
    issue,
    path,
    check
  }: {
    readonly issue: SchemaIssue.Issue
    readonly path: ReadonlyArray<string | number>
    readonly check: O.Option<Issue>
  }): void => {
    if (more) return
    visited += 1
    if (visited > maxIssueNodes || errors.length === maxRequestIssues) {
      more = true
      return
    }
    const leaf = (kind: Issue) => {
      const located = LocatedIssue.make({ path, issue: O.isSome(check) ? check.value : kind })
      const encoded = LocatedIssue.FromJson.encodeResult(located)
      if (Result.isFailure(encoded)) {
        more = true
        return
      }
      bytesLeft -= utf8.encode(encoded.success).byteLength + 1
      if (bytesLeft < 0) {
        more = true
        return
      }
      errors.push(located)
    }
    const children = (issues: ReadonlyArray<SchemaIssue.Issue>) => {
      for (const child of issues) {
        walk({ issue: child, path, check })
        if (more) break
      }
    }
    Match.valueTags(issue, {
      Filter: (filter) =>
        walk({
          issue: filter.issue,
          path,
          check: O.orElse(check, () =>
            O.map(O.fromUndefinedOr(filter.filter.annotations?.representation), (value) =>
              Issue.cases.Check.make(value)
            )
          )
        }),
      Pointer: (pointer) => {
        if (
          path.length + pointer.path.length > maxPathSegments ||
          A.some(pointer.path, (key) => String(key).length > maxPathKeyLength)
        ) {
          more = true
          return
        }
        walk({
          issue: pointer.issue,
          path: [...path, ...A.map(pointer.path, (key) => (P.isNumber(key) ? key : String(key)))],
          check
        })
      },
      Encoding: (encoding) => walk({ issue: encoding.issue, path, check }),
      AnyOf: (union) =>
        A.isReadonlyArrayEmpty(union.issues) ? leaf(Issue.cases.AnyOf.make({})) : children(union.issues),
      Composite: (group) => children(group.issues),
      MissingKey: () => leaf(Issue.cases.MissingKey.make({})),
      UnexpectedKey: () => leaf(Issue.cases.UnexpectedKey.make({})),
      Forbidden: () => leaf(Issue.cases.Forbidden.make({})),
      OneOf: () => leaf(Issue.cases.OneOf.make({})),
      InvalidType: () => leaf(Issue.cases.InvalidType.make({})),
      InvalidValue: (failure) => {
        const detail = failure.annotations?.["requestIssue"]
        leaf(S.is(Issue.cases.Check)(detail) ? detail : Issue.cases.InvalidValue.make({}))
      }
    })
  }
  const path = [slot]
  walk({ issue: root, path, check: O.none() })
  if (more && A.isReadonlyArrayEmpty(errors)) {
    errors.push(LocatedIssue.make({ path, issue: Issue.cases.InvalidValue.make({}) }))
  }
  return { errors, more }
}
