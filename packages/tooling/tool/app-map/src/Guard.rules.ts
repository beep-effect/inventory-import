/**
 * Request policy shared by the HTTP and GraphQL interpreters. Paths refer to decoded argument leaves.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { UnknownValue } from "@beep/schema/Wire"

import { openRequests } from "./RecordList.rules.ts"
import { CallEffect, RecordList, Target } from "./Target.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * A guard decision before any request leaves the capture process
 *
 * **Details**
 *
 * The transport can release, delay or refuse a request, or answer a persisted-query miss locally.
 *
 * @see {@link Decision.Encoded} for the input alternatives including `Pass.Encoded` and `Refuse.Encoded`
 * @category models
 */
export const Decision = S.TaggedUnion({
  Pass: {
    unchecked: S.optionalKey(
      S.String.pipe(
        S.Array,
        S.annotateKey({ description: "What the saved schema could not check in a read that passed on its shape alone" })
      )
    )
  },
  Hold: { reason: S.String.pipe(S.annotateKey({ description: "Reason for holding or refusing the request" })) },
  Refuse: { reason: S.String.pipe(S.annotateKey({ description: "Reason for holding or refusing the request" })) },
  PersistedQueryNotFound: {}
}).pipe($I.annotate("Decision", { description: "A guard decision before any request leaves the capture process" }))
export type Decision = typeof Decision.Type

/**
 * Release the intercepted request.
 *
 * @category constructors
 */
export const pass = Decision.cases.Pass.make({})
/**
 * Refuse transmission with a reason safe to report.
 *
 * @category constructors
 */
export const refuse = (reason: string): Decision => Decision.cases.Refuse.make({ reason })
type Rule = Target["rules"][number]

/**
 * The guard's reason for a listed write from a browser that is not recording
 *
 * @category constants
 */
export const heldUntilRecording = "A listed write is held until recording"

const owns = ({ records, id }: { readonly records: RecordList; readonly id: unknown }): boolean => {
  if (!P.isString(id)) return false
  const last = A.findLast(records.entries, (entry) => !RecordList.entry.guards.Pending(entry) && entry.id === id)
  return O.isSome(last) && RecordList.entry.guards.Confirmed(last.value)
}

// The values at a dotted path. Arrays on the way are entered item by item; one at the end is entered too, or kept whole
// when `whole` asks for the value itself.
const walkPath = ({
  value,
  path,
  whole
}: {
  readonly value: unknown
  readonly path: ReadonlyArray<string>
  readonly whole: boolean
}): ReadonlyArray<unknown> => {
  const [key, ...rest] = path
  if (A.isArray(value) && (key !== undefined || !whole))
    return A.flatMap(value, (item) => walkPath({ value: item, path, whole }))
  if (key === undefined) return [value]
  return P.isObject(value)
    ? O.match(R.get(value, key), {
        onNone: () => [],
        onSome: (item) => walkPath({ value: item, path: rest, whole })
      })
    : []
}

// Every scalar at a dotted path, an array at the end entered item by item.
const valuesAt = (input: { readonly value: unknown; readonly path: ReadonlyArray<string> }): ReadonlyArray<unknown> =>
  walkPath({ ...input, whole: false })

const allowedShape = ({
  value,
  path,
  fields
}: {
  readonly value: unknown
  readonly path: string
  readonly fields: ReadonlyArray<string>
}): boolean => {
  // An empty array or object is a value only at a field the rule lists; anywhere else it could select everything.
  if (A.isArray(value))
    return A.isArrayNonEmpty(value)
      ? A.every(value, (item) => allowedShape({ value: item, path, fields }))
      : A.contains(fields, path)
  if (!P.isObject(value)) return A.contains(fields, path)
  if (R.isEmptyReadonlyRecord(value) && !A.contains(["", "body", "route", "query"], path))
    return A.contains(fields, path)
  return A.every(
    R.toEntries(value),
    ([key, item]) =>
      !/^(?:where|filter|selector|__proto__|constructor|prototype)$/i.test(key) &&
      allowedShape({ value: item, path: Str.isEmpty(path) ? key : path + "." + key, fields })
  )
}

// The value itself at a dotted path, an array kept whole at the end; arrays on the way are entered item by item.
const exactlyAt = (input: { readonly value: unknown; readonly path: ReadonlyArray<string> }): ReadonlyArray<unknown> =>
  walkPath({ ...input, whole: true })

const isEmptyValue = (value: unknown): boolean =>
  A.isArray(value) ? !A.isArrayNonEmpty(value) : P.isObject(value) && R.isEmptyRecord(value)

const firstFilled = ({
  args,
  paths
}: {
  readonly args: R.ReadonlyRecord<string, unknown>
  readonly paths: ReadonlyArray<string>
}): O.Option<string> =>
  A.findFirst(paths, (path) => !A.every(exactlyAt({ value: args, path: Str.split(path, ".") }), isEmptyValue))

interface RuleInput {
  readonly target: Target
  readonly records: RecordList
  readonly rule: Rule
  readonly args: R.ReadonlyRecord<string, unknown>
  readonly schemaIds: ReadonlyArray<unknown>
  readonly allowRecordWrite?: boolean | undefined
  /** Whether listed writes are held: the browser that sends the request is not recording. */
  readonly writesHeld?: boolean | undefined
  /** Whether the person is still signing in, before the landing check succeeds. */
  readonly signingIn?: boolean | undefined
}

/**
 * Whether a browser that is not recording may send a request a rule matched: a `Read` call, and a `SignIn` call while
 * the person signs in. A `Write` call, a create, an update, a delete and a child are held until recording.
 *
 * **Details**
 *
 * The answer comes from the rule's declared action alone, never from its address: a target names what each call does.
 *
 * @category predicates
 */
export const sentBeforeRecording = (input: { readonly action: Rule["action"]; readonly signingIn: boolean }): boolean =>
  Target.action.guards.Call(input.action) &&
  (CallEffect.is.Read(input.action.effect) || (input.signingIn && CallEffect.is.SignIn(input.action.effect)))

const referencesOwned = ({ target, records, rule, args, schemaIds }: RuleInput): boolean => {
  const referenced = A.flatMap(rule.idFields, (key) => valuesAt({ value: args, path: Str.split(key, ".") }))
  return A.every([...schemaIds, ...referenced], (id) => records.target === target.id && owns({ records, id }))
}

const createNameAllowed = ({
  args,
  field,
  prefix
}: {
  readonly args: RuleInput["args"]
  readonly field: string
  readonly prefix: string
}): boolean => {
  const names = valuesAt({ value: args, path: Str.split(field, ".") })
  return names.length === 1 && P.isString(names[0]) && Str.startsWith(names[0], prefix)
}

const writePrefix = ({ target, records }: RuleInput) =>
  target.folders.records === undefined || records.target !== target.id ? undefined : target.prefix

const authorizeCreate = (input: {
  readonly args: RuleInput["args"]
  readonly field: string
  readonly prefix: string
}): Decision => (createNameAllowed(input) ? pass : refuse("Missing record prefix"))

const authorizeWrite = (input: RuleInput): Decision => {
  const { action } = input.rule
  if (input.writesHeld === true && !sentBeforeRecording({ action, signingIn: input.signingIn === true }))
    return refuse(heldUntilRecording)
  return authorizeRecordWrite(input)
}

// A call passes; a write to a business record is bound, scoped by its prefix, never while another write waits to be reconciled, and
// only to a record the recording created or owns.
const authorizeRecordWrite = (input: RuleInput): Decision => {
  const { records, rule, args } = input
  const action = rule.action
  if (Target.action.guards.Call(action)) return pass
  if (input.allowRecordWrite === false) return refuse("Business write binding unavailable")
  const prefix = writePrefix(input)
  if (prefix === undefined) return refuse("Write scope is missing")
  if (!HashMap.isEmpty(openRequests(records)))
    return refuse("Reconcile the pending write before changing another record")
  if (Target.action.guards.Create(action)) return authorizeCreate({ args, field: action.nameField, prefix })
  return authorizeOwner({
    records,
    args,
    field: Target.action.guards.Child(action) ? action.parentField : action.idField
  })
}

const authorizeOwner = ({
  records,
  args,
  field
}: {
  readonly records: RecordList
  readonly args: RuleInput["args"]
  readonly field: string
}): Decision => {
  const ids = valuesAt({ value: args, path: Str.split(field, ".") })
  return A.isReadonlyArrayNonEmpty(ids) && A.every(ids, (id) => owns({ records, id })) ? pass : refuse("Unowned record")
}

// One string at the discriminator's path, among the rule's names; a missing, repeated or other value is refused.
const outsideDiscriminator = ({
  args,
  discriminator
}: {
  readonly args: RuleInput["args"]
  readonly discriminator: NonNullable<Rule["discriminator"]>
}): O.Option<string> => {
  const found = exactlyAt({ value: args, path: Str.split(discriminator.path, ".") })
  if (A.isReadonlyArrayEmpty(found))
    return O.some("No value at " + discriminator.path + ", which must name an allowed operation")
  const [value, ...others] = found
  if (A.isReadonlyArrayEmpty(others) && P.isString(value) && A.contains(discriminator.values, value)) return O.none()
  const named = A.isReadonlyArrayEmpty(others) ? value : found
  const shown = O.getOrElse(UnknownValue.FromJson.encodeOption(named), () => String(named))
  return O.some("The value " + shown + " at " + discriminator.path + ", which the rule does not allow")
}

/**
 * Apply an exact rule to the arguments that the server would receive.
 *
 * @category getters
 */
export const judgeRule = (input: RuleInput): Decision => {
  const named =
    input.rule.discriminator === undefined
      ? O.none()
      : outsideDiscriminator({ args: input.args, discriminator: input.rule.discriminator })
  if (O.isSome(named)) return refuse(named.value)
  const filled = firstFilled({ args: input.args, paths: input.rule.emptyFields ?? [] })
  if (O.isSome(filled)) return refuse("A value at " + filled.value + ", which must be empty")
  if (!allowedShape({ value: input.args, path: "", fields: input.rule.fields }))
    return refuse("Unlisted argument or selector")
  if (!referencesOwned(input)) return refuse("Foreign reference")
  return authorizeWrite(input)
}

export declare namespace Decision {
  /**
   * A request the transport may release.
   *
   * @category models
   */
  export type Pass = Extract<Decision, { readonly _tag: "Pass" }>
  /**
   * Wire representation for this decision.
   *
   * @category models
   */
  export namespace Pass {
    /**
     * Fields carried by the encoded representation.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Pass"
      readonly unchecked?: ReadonlyArray<string>
    }
  }
  /**
   * A request the transport must discard.
   *
   * @category models
   */
  export type Refuse = Extract<Decision, { readonly _tag: "Refuse" }>
  /**
   * Wire representation for this decision.
   *
   * @category models
   */
  export namespace Refuse {
    /**
     * Fields carried by the encoded representation.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refuse"
      readonly reason: string
    }
  }
  /**
   * A request waiting for its pace budget.
   *
   * @category models
   */
  export type Hold = Extract<Decision, { readonly _tag: "Hold" }>
  /**
   * Wire representation for this decision.
   *
   * @category models
   */
  export namespace Hold {
    /**
     * Fields carried by the encoded representation.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Hold"
      readonly reason: string
    }
  }
  /**
   * A local response asking the client for its document.
   *
   * @category models
   */
  export type PersistedQueryNotFound = Extract<Decision, { readonly _tag: "PersistedQueryNotFound" }>
  /**
   * Wire representation for this decision.
   *
   * @category models
   */
  export namespace PersistedQueryNotFound {
    /**
     * Fields carried by the encoded representation.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "PersistedQueryNotFound"
    }
  }
  /**
   * Transport decision after serialization.
   *
   * @see {@link Decision} for the schema that distinguishes the cases including `Pass.Encoded` and `Refuse.Encoded`
   * @category models
   */
  export type Encoded = Pass.Encoded | Refuse.Encoded | Hold.Encoded | PersistedQueryNotFound.Encoded
}
