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

import { withStatics } from "@beep/schema/SchemaUtils"

import type { GuardRequest } from "./Guard.schema.ts"
import { matchHttpRule } from "./RequestGuard.rules.ts"
import { RecordList, Target } from "./Target.schema.ts"

const json = S.fromJsonString(S.JsonObject).pipe(
  withStatics((codec) => ({ decodeOption: S.decodeOption(codec), encodeOption: S.encodeOption(codec) }))
)
const identifier = S.NonEmptyString.check(S.isPattern(/^[A-Za-z0-9_-]+$/)).pipe(withStatics((id) => ({ is: S.is(id) })))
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
  if (A.isReadonlyArrayEmpty(rest)) return R.set<string, S.Json, string, S.Json>(object, key, name)
  return S.is(S.JsonObject)(child)
    ? R.set<string, S.Json, string, S.Json>(object, key, setName(child, rest, name))
    : object
})

type Match = NonNullable<ReturnType<typeof matchHttpRule>>
type Action = Exclude<Target["rules"][number]["action"], (typeof Target.action.cases.Call)["Type"]>
type HttpAddress = (typeof Target.address.cases.Http)["Type"]
type Reply = NonNullable<Target["rules"][number]["httpRecordReply"]>
type Receipt = ReadonlyArray<{ readonly id: string; readonly version?: string }>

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

const routeShape = /^(?:\/(?:[A-Za-z0-9_-]+|:[a-zA-Z_]\w*))+$/u

// The rule's HTTP address and write action, when its route has a supported shape.
const businessAddress = (rule: Match["rule"]): O.Option<{ readonly address: HttpAddress; readonly action: Action }> =>
  Target.address.guards.Http(rule.address) &&
  routeShape.test(rule.address.route) &&
  !Target.action.guards.Call(rule.action)
    ? O.some({ address: rule.address, action: rule.action })
    : O.none()

// Each route parameter appears once and is one of the rule's ID fields.
const boundParameters = ({ route, idFields }: { readonly route: string; readonly idFields: ReadonlyArray<string> }) => {
  const parameters = A.filter(Str.split(route, "/"), (segment) => Str.startsWith(segment, ":"))
  return (
    A.dedupe(parameters).length === parameters.length &&
    A.every(parameters, (segment) => A.contains(idFields, "route." + Str.slice(segment, 1)))
  )
}

// A delete's reply carries no version; every other write's reply does.
const versionDeclared = ({ reply, action }: { readonly reply: Reply; readonly action: Action }) =>
  Target.action.guards.Delete(action) ? reply.version === undefined : reply.version !== undefined

const declaredReply = ({ reply, action }: { readonly reply: Reply | undefined; readonly action: Action }) =>
  reply !== undefined && A.contains([200, 201], reply.status) && versionDeclared({ reply, action })
    ? O.some(reply)
    : O.none()

const businessBody = (req: GuardRequest): O.Option<S.JsonObject> =>
  O.filter(req.body === undefined ? O.some({}) : json.decodeOption(req.body), simpleBody)

const selectedField = (action: Action): string | undefined => {
  if (Target.action.guards.Create(action)) return undefined
  return Target.action.guards.Child(action) ? action.parentField : action.idField
}

// The ID an update, delete or child write selects, from a field the rule lists.
const selectedId = ({
  action,
  args,
  fields
}: {
  readonly action: Action
  readonly args: R.ReadonlyRecord<string, unknown>
  readonly fields: ReadonlyArray<string>
}): Effect.Effect<unknown, string> => {
  const selected = selectedField(action)
  const id = selected === undefined ? undefined : at(args, selected)
  return Target.action.guards.Create(action) ||
    (identifier.is(id) && selected !== undefined && A.contains(fields, selected))
    ? Effect.succeed(id)
    : Effect.fail("Unsupported selected record ID binding")
}

// The body path of a create's generated name, from a field the rule lists.
const generatedNamePath = ({
  action,
  body,
  fields
}: {
  readonly action: Action
  readonly body: S.JsonObject
  readonly fields: ReadonlyArray<string>
}): Effect.Effect<string | undefined, string> => {
  if (!Target.action.guards.Create(action)) return Effect.undefined
  const namePath = Str.startsWith(action.nameField, "body.") ? Str.slice(action.nameField, 5) : undefined
  return namePath !== undefined && P.isString(at(body, namePath)) && A.contains(fields, action.nameField)
    ? Effect.succeed(namePath)
    : Effect.fail("Unsupported generated record name binding")
}

const knownRecord = ({ records, id }: { readonly records: RecordList; readonly id: string }) =>
  A.some(records.entries, (entry) => !RecordList.entry.guards.Pending(entry) && entry.id === id)

const versioned = ({ id, version }: { readonly id: string; readonly version: unknown }): Receipt | undefined =>
  isVersion(version) || integerVersion(version) ? [{ id, version: String(version) }] : undefined

// What a reply confirms: the written record's ID and, where the rule declares one, its version.
const confirmReply = ({
  reply,
  creates,
  records,
  status,
  text
}: {
  readonly reply: Reply
  readonly creates: boolean
  readonly records: RecordList
  readonly status: number
  readonly text: string
}): Receipt | undefined => {
  if (status !== reply.status) return undefined
  const decoded = json.decodeOption(text)
  if (O.isNone(decoded)) return undefined
  const returned = at(decoded.value, reply.id)
  if (!identifier.is(returned)) return undefined
  if (creates && knownRecord({ records, id: returned })) return undefined
  if (reply.version === undefined) return [{ id: returned }]
  return versioned({ id: returned, version: at(decoded.value, reply.version) })
}

/** Establish the exact outgoing body, selected IDs, journal operation, and receipt before any transport.
 * @category programs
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
    }) => Receipt | undefined
  },
  string
> {
  const { matched, req } = input
  const { fields, idFields } = matched.rule
  const bound = businessAddress(matched.rule)
  if (O.isNone(bound)) return yield* Effect.fail("Unsupported business route binding")
  const { address, action } = bound.value
  if (!boundParameters({ route: address.route, idFields }))
    return yield* Effect.fail("Unsupported business route parameters")
  const declared = declaredReply({ reply: matched.rule.httpRecordReply, action })
  if (O.isNone(declared)) return yield* Effect.fail("Unsupported business response binding")
  const reply = declared.value

  const body = businessBody(req)
  if (O.isNone(body)) return yield* Effect.fail("Unsupported business body shape")
  const id = yield* selectedId({ action, args: { body: body.value, route: matched.route }, fields })
  const namePath = yield* generatedNamePath({ action, body: body.value, fields })
  const creates = Target.action.guards.Create(action) || Target.action.guards.Child(action)

  return {
    action,
    ids: identifier.is(id) ? [id] : [],
    operation: address.method + " " + address.route,
    bodyFor: (name) => {
      if (namePath === undefined) return O.some(req.body)
      return name === undefined ? O.none() : json.encodeOption(setName(body.value, Str.split(namePath, "."), name))
    },
    receipt: ({ records, status, text }) => confirmReply({ reply, creates, records, status, text })
  }
})
