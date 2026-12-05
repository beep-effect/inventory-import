/**
 * Request policy shared by the HTTP and GraphQL interpreters. Paths refer to decoded argument leaves.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import type { RecordList, Target } from "./Target.schema.ts"
import { $I } from "./internal/identity.ts"

/** The transport can release, delay, refuse, or answer a persisted-query miss locally.
 * @category schemas
 */
export const Decision = S.TaggedUnion({
  Pass: {},
  Hold: { reason: S.String.pipe(S.annotateKey({ description: "Reason for holding or refusing the request" })) },
  Refuse: { reason: S.String.pipe(S.annotateKey({ description: "Reason for holding or refusing the request" })) },
  PersistedQueryNotFound: {}
}).pipe($I.annotate("Decision", { description: "A guard decision before any request leaves the capture process" }))
export type Decision = typeof Decision.Type

export const pass = Decision.cases.Pass.make({})
export const refuse = (reason: string): Decision => Decision.cases.Refuse.make({ reason })
export type Rule = Target["rules"][number]

const owns = ({ records, id }: { readonly records: RecordList; readonly id: unknown }): boolean => {
  if (!P.isString(id)) return false
  const last = A.findLast(records.entries, (entry) => entry._tag !== "Pending" && entry.id === id)
  return last._tag === "Some" && last.value._tag === "Confirmed"
}

const valuesAt = ({
  value,
  path
}: {
  readonly value: unknown
  readonly path: ReadonlyArray<string>
}): ReadonlyArray<unknown> => {
  if (A.isArray(value)) return A.flatMap(value, (item) => valuesAt({ value: item, path }))
  const [key, ...rest] = path
  if (key === undefined) return [value]
  return P.isRecord(value) && R.has(value, key) ? valuesAt({ value: value[key], path: rest }) : []
}

const allowedShape = ({
  value,
  path,
  fields
}: {
  readonly value: unknown
  readonly path: string
  readonly fields: ReadonlyArray<string>
}): boolean => {
  if (A.isArray(value)) return value.length > 0 && A.every(value, (item) => allowedShape({ value: item, path, fields }))
  if (!P.isRecord(value)) return A.contains(fields, path)
  if (R.keys(value).length === 0 && !["", "body", "route"].includes(path)) return false
  return A.every(
    R.toEntries(value),
    ([key, item]) =>
      !/^(?:where|filter|selector|__proto__|constructor|prototype)$/i.test(key) &&
      allowedShape({ value: item, path: path === "" ? key : path + "." + key, fields })
  )
}

/** Apply an exact rule to the arguments that the server would receive. */
export const judgeRule = ({
  target,
  records,
  rule,
  args,
  schemaIds
}: {
  readonly target: Target
  readonly records: RecordList
  readonly rule: Rule
  readonly args: Readonly<Record<string, unknown>>
  readonly schemaIds: ReadonlyArray<unknown>
}): Decision => {
  const action = rule.action
  if (
    action._tag !== "Call" &&
    (target.prefix === undefined || target.folders.records === undefined || records.target !== target.id)
  )
    return refuse("Write scope is missing")
  if (!allowedShape({ value: args, path: "", fields: rule.fields })) return refuse("Unlisted argument or selector")
  const referenced = A.flatMap(rule.idFields, (key) => valuesAt({ value: args, path: key.split(".") }))
  if (!A.every([...schemaIds, ...referenced], (id) => records.target === target.id && owns({ records, id })))
    return refuse("Foreign reference")
  if (action._tag === "Call") return pass
  if (action._tag === "Create") {
    const names = valuesAt({ value: args, path: action.nameField.split(".") })
    return names.length === 1 &&
      P.isString(names[0]) &&
      target.prefix !== undefined &&
      names[0].startsWith(target.prefix)
      ? pass
      : refuse("Missing record prefix")
  }
  const key = action._tag === "Child" ? action.parentField : action.idField
  const ids = valuesAt({ value: args, path: key.split(".") })
  return ids.length > 0 && A.every(ids, (id) => owns({ records, id })) ? pass : refuse("Unowned record")
}

/** The transport decision on the wire. */
export declare namespace Decision {
  export type Pass = Extract<Decision, { readonly _tag: "Pass" }>
  export namespace Pass {
    export interface Encoded {
      readonly _tag: "Pass"
    }
  }
  export type Refuse = Extract<Decision, { readonly _tag: "Refuse" }>
  export namespace Refuse {
    export interface Encoded {
      readonly _tag: "Refuse"
      readonly reason: string
    }
  }
  export type Hold = Extract<Decision, { readonly _tag: "Hold" }>
  export namespace Hold {
    export interface Encoded {
      readonly _tag: "Hold"
      readonly reason: string
    }
  }
  export type PersistedQueryNotFound = Extract<Decision, { readonly _tag: "PersistedQueryNotFound" }>
  export namespace PersistedQueryNotFound {
    export interface Encoded {
      readonly _tag: "PersistedQueryNotFound"
    }
  }
  export type Encoded = Pass.Encoded | Refuse.Encoded | Hold.Encoded | PersistedQueryNotFound.Encoded
}
