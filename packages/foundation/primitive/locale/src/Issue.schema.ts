/**
 * The kind of schema failure and its schema-supplied parameters. Rejected input is never part of the wire value.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as SchemaIssue from "effect/SchemaIssue"

import { withStatics } from "@beep/schema/SchemaUtils"
import { jsonCollection } from "@beep/schema/Wire"
import * as Utf8 from "@beep/text/Utf8"

import { $I } from "./internal/identity.ts"

/**
 * The schema check or leaf that failed
 *
 * **Details**
 *
 * A check's stable representation, or a leaf of Effect's issue tree.
 *
 * @see {@link Issue.Encoded} for the input alternatives including `Check.Encoded` and `InvalidType.Encoded`
 * @category models
 */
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
  /**
   * A value violated a schema check.
   *
   * @category models
   */
  export type Check = Extract<Issue, { readonly _tag: "Check" }>
  /**
   * The wire representation of this Check issue.
   *
   * @category models
   */
  export namespace Check {
    /**
     * The check identifier and diagnostic for the violated constraint.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "Check"; readonly id: string; readonly payload: S.Json }
  }
  /**
   * The input did not have the expected shape.
   *
   * @category models
   */
  export type InvalidType = Extract<Issue, { readonly _tag: "InvalidType" }>
  /**
   * The wire representation of this InvalidType issue.
   *
   * @category models
   */
  export namespace InvalidType {
    /**
     * The tag for a value with the wrong type.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "InvalidType" }
  }
  /**
   * The input had the expected type but an invalid value.
   *
   * @category models
   */
  export type InvalidValue = Extract<Issue, { readonly _tag: "InvalidValue" }>
  /**
   * The wire representation of this InvalidValue issue.
   *
   * @category models
   */
  export namespace InvalidValue {
    /**
     * The tag for a value the schema does not accept.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "InvalidValue" }
  }
  /**
   * A required property was missing.
   *
   * @category models
   */
  export type MissingKey = Extract<Issue, { readonly _tag: "MissingKey" }>
  /**
   * The wire representation of this MissingKey issue.
   *
   * @category models
   */
  export namespace MissingKey {
    /**
     * The tag for a required key that was not supplied.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "MissingKey" }
  }
  /**
   * An extra property was present.
   *
   * @category models
   */
  export type UnexpectedKey = Extract<Issue, { readonly _tag: "UnexpectedKey" }>
  /**
   * The wire representation of this UnexpectedKey issue.
   *
   * @category models
   */
  export namespace UnexpectedKey {
    /**
     * The tag for a supplied key the schema does not allow.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "UnexpectedKey" }
  }
  /**
   * A required decoding or encoding operation was unavailable.
   *
   * @category models
   */
  export type Forbidden = Extract<Issue, { readonly _tag: "Forbidden" }>
  /**
   * The wire representation of this Forbidden issue.
   *
   * @category models
   */
  export namespace Forbidden {
    /**
     * The tag for an operation the schema forbids.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "Forbidden" }
  }
  /**
   * The input did not select a single alternative.
   *
   * @category models
   */
  export type OneOf = Extract<Issue, { readonly _tag: "OneOf" }>
  /**
   * The wire representation of this OneOf issue.
   *
   * @category models
   */
  export namespace OneOf {
    /**
     * The tag for a failure to select exactly one alternative.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "OneOf" }
  }
  /**
   * The input could not be read by any alternative.
   *
   * @category models
   */
  export type AnyOf = Extract<Issue, { readonly _tag: "AnyOf" }>
  /**
   * The wire representation of this AnyOf issue.
   *
   * @category models
   */
  export namespace AnyOf {
    /**
     * The tag for a failure across all alternative schemas.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "AnyOf" }
  }
  /**
   * The tagged issue shape used at the request boundary.
   *
   * @see {@link Issue} for the schema that distinguishes the cases including `Check.Encoded` and `InvalidType.Encoded`
   * @category models
   */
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

/**
 * One validation issue at the location of its value
 *
 * **Details**
 *
 * One issue at the location of its value.
 *
 * @see {@link LocatedIssue.Encoded} for the `path` and `issue` fields
 * @category models
 */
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

  static readonly Collection = jsonCollection(LocatedIssue)
}
export declare namespace LocatedIssue {
  /**
   * A request issue and the input path it applies to.
   *
   * @see {@link LocatedIssue} for the schema that checks the `path` and `issue` fields
   * @category models
   */
  export interface Encoded {
    readonly path: ReadonlyArray<string | number>
    readonly issue: Issue.Encoded
  }
}

/**
 * The maximum number of issues one rejection sends.
 *
 * @category constants
 */
export const maxRequestIssues = 32
/**
 * The maximum UTF-8 size in bytes of a request rejection body.
 *
 * @category constants
 */
export const maxRequestRejectionBytes = 8192

const issueBudget = ByteSize.bytes(maxRequestRejectionBytes - 64)
const separatorSize = ByteSize.bytes(1)

/** The check a schema or an issue names for a caller (`requestIssue`), or the leaf where it names none. */
const publicIssue = ({
  annotations,
  leaf
}: {
  readonly annotations: S.Annotations.Annotations | undefined
  readonly leaf: Issue
}): Issue => {
  const detail = annotations?.["requestIssue"]
  return S.is(Issue.cases.Check)(detail) ? detail : leaf
}

/** Collect a bounded prefix in Effect's issue order, keeping the outer check and the path of each leaf.
 *
 * @category converting
 */
export const locatedIssues = ({
  root,
  slot
}: {
  readonly root: SchemaIssue.Issue
  readonly slot: string
}): { readonly errors: ReadonlyArray<LocatedIssue>; readonly more: boolean } => {
  let more = false
  let visited = 0
  let accepted = 0
  // Reserve room for the rejection's envelope. Charge each issue for its JSON and a separating comma.
  let bytesLeft = issueBudget
  const walk = function* ({
    issue,
    path,
    check
  }: {
    readonly issue: SchemaIssue.Issue
    readonly path: ReadonlyArray<string | number>
    readonly check: O.Option<Issue>
  }): Generator<LocatedIssue> {
    if (more) return
    visited += 1
    if (visited > maxIssueNodes || accepted === maxRequestIssues) {
      more = true
      return
    }
    const leaf = (kind: Issue): ReadonlyArray<LocatedIssue> => {
      const located = LocatedIssue.make({ path, issue: O.isSome(check) ? check.value : kind })
      const encoded = LocatedIssue.FromJson.encodeResult(located)
      if (Result.isFailure(encoded)) {
        more = true
        return []
      }
      const remaining = ByteSize.subtract(bytesLeft, ByteSize.sum(Utf8.size(encoded.success), separatorSize))
      if (O.isNone(remaining)) {
        more = true
        return []
      }
      bytesLeft = remaining.value
      accepted += 1
      return [located]
    }
    const children = function* (issues: ReadonlyArray<SchemaIssue.Issue>): Generator<LocatedIssue> {
      for (const child of issues) {
        yield* walk({ issue: child, path, check })
        if (more) break
      }
    }
    yield* Match.valueTags(issue, {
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
          return []
        }
        return walk({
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
      UnexpectedKey: (extra) =>
        leaf(publicIssue({ annotations: extra.ast.annotations, leaf: Issue.cases.UnexpectedKey.make({}) })),
      Forbidden: () => leaf(Issue.cases.Forbidden.make({})),
      OneOf: () => leaf(Issue.cases.OneOf.make({})),
      InvalidType: () => leaf(Issue.cases.InvalidType.make({})),
      InvalidValue: (failure) =>
        leaf(publicIssue({ annotations: failure.annotations, leaf: Issue.cases.InvalidValue.make({}) }))
    })
  }
  const path = [slot]
  const errors = A.fromIterable(walk({ issue: root, path, check: O.none() }))
  return {
    errors:
      more && A.isReadonlyArrayEmpty(errors)
        ? [LocatedIssue.make({ path, issue: Issue.cases.InvalidValue.make({}) })]
        : errors,
    more
  }
}
