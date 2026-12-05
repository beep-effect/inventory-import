/**
 * Bind a single REST business write to its rule, journal selection and declared reply.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { GuardRequest } from "./Guard.schema.ts"
import { matchHttpRule } from "./RequestGuard.rules.ts"
import { RecordList, Target } from "./Target.schema.ts"

const json = S.fromJsonString(S.JsonObject)
const decodeObject = S.decodeOption(json)
const encodeObject = S.encodeOption(json)
const identifier = S.NonEmptyString.check(S.isPattern(/^[A-Za-z0-9_-]+$/))
const isId = S.is(identifier)
const isVersion = S.is(S.NonEmptyString.check(S.isMaxLength(256)))
const integerVersion = S.is(S.Int.check(S.isBetween({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER })))
const own: {
  (key: string): (value: unknown) => unknown
  (value: unknown, key: string): unknown
} = dual(2, (value: unknown, key: string): unknown =>
  P.isObject(value) && !A.isArray(value) && R.has(value, key) ? value[key] : undefined
)
const at: {
  (path: string): (value: unknown) => unknown
  (value: unknown, path: string): unknown
} = dual(2, (value: unknown, path: string): unknown =>
  A.reduce(Str.split(path, "."), value, (found, key) => own(found, key))
)

const simpleBody = (value: unknown): boolean =>
  !A.isArray(value) &&
  (!P.isObject(value) ||
    A.every(
      R.toEntries(value),
      ([key, item]) => /^(?!__proto__$|constructor$|prototype$)[A-Za-z_][A-Za-z0-9_]*$/.test(key) && simpleBody(item)
    ))

const setName: {
  (path: ReadonlyArray<string>, name: string): (object: S.JsonObject) => S.JsonObject
  (object: S.JsonObject, path: ReadonlyArray<string>, name: string): S.JsonObject
} = dual(3, (object: S.JsonObject, path: ReadonlyArray<string>, name: string): S.JsonObject => {
  const [key, ...rest] = path
  if (key === undefined) return object
  const child = object[key]
  if (A.isReadonlyArrayEmpty(rest)) return { ...object, [key]: name }
  return S.is(S.JsonObject)(child) ? { ...object, [key]: setName(child, rest, name) } : object
})

type Match = NonNullable<ReturnType<typeof matchHttpRule>>
type Action = Exclude<Target["rules"][number]["action"], (typeof Target.action.cases.Call)["Type"]>

/** Find business candidates while leaving reads, calls and GraphQL to the request guard.
 * @category getters
 */
export const businessRoute = ({ target, req }: { readonly target: Target; readonly req: GuardRequest }) => {
  const url = URL.parse(req.url)
  if (
    url === null ||
    url.host !== target.apiHost ||
    A.contains(target.graphqlPaths, url.pathname) ||
    !A.contains(["POST", "PUT", "PATCH", "DELETE"], req.method)
  )
    return undefined
  const matched = matchHttpRule({ target, method: req.method, host: url.host, pathname: url.pathname })
  return matched !== undefined && !Target.action.guards.Call(matched.rule.action) ? matched : undefined
}

/** Establish the exact outgoing body, selected IDs, journal operation, and receipt before any transport.
 * @category getters
 */
export const bindBusinessRoute = Effect.fn("Map.bindBusinessRoute")(function* (input: {
  readonly matched: Match
  readonly req: GuardRequest
}): Effect.fn.Return<
  {
    readonly action: Action
    readonly ids: ReadonlyArray<string>
    readonly operation: string
    readonly bodyFor: (name: string | undefined) => O.Option<string | undefined>
    readonly receipt: (input: {
      readonly status: number
      readonly text: string
      readonly records: RecordList
    }) => ReadonlyArray<{ readonly id: string; readonly version?: string }> | undefined
  },
  string
> {
  const { matched, req } = input
  const { action, address, httpRecordReply: reply, fields, idFields } = matched.rule
  if (
    !Target.address.guards.Http(address) ||
    !/^(?:\/(?:[A-Za-z0-9_-]+|:[a-zA-Z_]\w*))+$/u.test(address.route) ||
    Target.action.guards.Call(action)
  )
    return yield* Effect.fail("Unsupported business route binding")
  const parameters = A.filter(Str.split(address.route, "/"), (segment) => Str.startsWith(segment, ":"))
  if (
    A.dedupe(parameters).length !== parameters.length ||
    !A.every(parameters, (segment) => A.contains(idFields, "route." + Str.slice(segment, 1)))
  )
    return yield* Effect.fail("Unsupported business route parameters")
  if (
    reply === undefined ||
    !A.contains([200, 201], reply.status) ||
    (Target.action.guards.Delete(action) ? reply.version !== undefined : reply.version === undefined)
  )
    return yield* Effect.fail("Unsupported business response binding")

  const body = req.body === undefined ? O.some({}) : decodeObject(req.body)
  if (O.isNone(body) || !simpleBody(body.value)) return yield* Effect.fail("Unsupported business body shape")
  const args = { body: body.value, route: matched.route }
  const create = Target.action.guards.Create(action)
  const selected = create ? undefined : Target.action.guards.Child(action) ? action.parentField : action.idField
  const id = selected === undefined ? undefined : at(args, selected)
  if (!create && (!isId(id) || selected === undefined || !A.contains(fields, selected)))
    return yield* Effect.fail("Unsupported selected record ID binding")

  const namePath = create && Str.startsWith(action.nameField, "body.") ? Str.slice(action.nameField, 5) : undefined
  if (
    create &&
    (namePath === undefined || !P.isString(at(body.value, namePath)) || !A.contains(fields, action.nameField))
  )
    return yield* Effect.fail("Unsupported generated record name binding")

  return {
    action,
    ids: isId(id) ? [id] : [],
    operation: address.method + " " + address.route,
    bodyFor: (name) => {
      if (namePath === undefined) return O.some(req.body)
      return name === undefined ? O.none() : encodeObject(setName(body.value, Str.split(namePath, "."), name))
    },
    receipt: ({ records, status, text }) => {
      if (status !== reply.status) return undefined
      const decoded = decodeObject(text)
      if (O.isNone(decoded)) return undefined
      const returned = at(decoded.value, reply.id)
      if (!isId(returned)) return undefined
      if (
        (create || Target.action.guards.Child(action)) &&
        A.some(records.entries, (entry) => !RecordList.entry.guards.Pending(entry) && entry.id === returned)
      )
        return undefined
      if (reply.version === undefined) return [{ id: returned }]
      const version = at(decoded.value, reply.version)
      return isVersion(version) || integerVersion(version) ? [{ id: returned, version: String(version) }] : undefined
    }
  }
})
