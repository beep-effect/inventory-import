/**
 * Inspect a GraphQL document with the schema used by the target. No resolver runs here.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js"
import * as G from "graphql"

import { Decision, judgeRule, pass, refuse } from "./Guard.rules.ts"
import type { RecordList } from "./Target.schema.ts"
import { Target } from "./Target.schema.ts"
import { $I } from "./internal/identity.ts"

// Each GraphQL refusal names the check that failed, so the terminal line says what to look at.
const refused = {
  envelope: "A GraphQL request's envelope has a field or value the guard does not read",
  noQuery: "A GraphQL request carries no query",
  persistedHash: "A GraphQL query does not match its persisted hash",
  parse: "A GraphQL query does not parse, or is longer than 4096 tokens",
  schema: "A GraphQL query does not validate against the saved schema",
  unsafe: "A GraphQL query asks for introspection or an unsupported directive",
  operation: "A GraphQL request names no single operation of its document",
  variables: "A GraphQL request's variables do not fit its operation",
  subscription: "A GraphQL subscription is sent over a socket only",
  batch: "A GraphQL batch is empty or longer than 64"
} as const

const invalid = (reason: (typeof refused)[keyof typeof refused]) => refuse(reason)

/** Traverse coerced values with their input types, including lists and nested input objects. */
const idsIn = ({
  type: inputType,
  value
}: {
  readonly type: G.GraphQLInputType
  readonly value: unknown
}): ReadonlyArray<unknown> => {
  if (P.isNullish(value)) return []
  const type = G.isNonNullType(inputType) ? inputType.ofType : inputType
  if (G.isListType(type)) return listIds({ type: type.ofType, value })
  if (G.isInputObjectType(type) && P.isObject(value))
    return A.flatMap(R.values(type.getFields()), (f) => idsIn({ type: f.type, value: value[f.name] }))
  return type.name === "ID" ? [value] : []
}

const listIds = ({ type, value }: { readonly type: G.GraphQLInputType; readonly value: unknown }) =>
  A.isArray(value) ? A.flatMap(value, (item) => idsIn({ type, value: item })) : [undefined]

interface Context {
  readonly target: Target
  readonly records: RecordList
  readonly schema: G.GraphQLSchema
  readonly method: string
  readonly socket: boolean
  readonly allowRecordWrite?: boolean | undefined
  readonly writesHeld?: boolean | undefined
  readonly signingIn?: boolean | undefined
}

/** The fields supported in a GraphQL request envelope. */
class GraphqlEnvelope extends S.Opaque<GraphqlEnvelope, { readonly brand: unique symbol }>()(
  S.Struct({
    query: S.optionalKey(S.String.check(S.isMaxLength(100000))),
    operationName: S.String.pipe(S.NullOr, S.optionalKey),
    variables: S.JsonObject.pipe(S.NullOr, S.optionalKey),
    extensions: S.optionalKey(
      S.Struct({
        persistedQuery: S.optionalKey(
          S.Struct({
            version: S.Literal(1),
            sha256Hash: S.String.check(S.isPattern(/^[a-f0-9]{64}$/))
          })
        ),
        // A client's own name and version, which a common client adds to every request; it names no operation.
        clientLibrary: S.optionalKey(
          S.Struct({
            name: S.String.check(S.isMaxLength(200)),
            version: S.String.check(S.isMaxLength(200))
          })
        )
      })
    )
  }).pipe($I.annotate("GraphqlEnvelope", { description: "Supported GraphQL request fields" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(GraphqlEnvelope)
}

const isFields = S.is(S.Record(S.String, S.Unknown))
const envelopeKeys = ["query", "operationName", "variables", "extensions"]

// The first field of an envelope the guard does not read, by its key alone and never its value: an envelope key, or
// an `extensions` key other than `persistedQuery` and `clientLibrary`.
const unreadField = (envelope: unknown): O.Option<string> => {
  if (A.isArray(envelope) || !isFields(envelope)) return O.none()
  const top = A.findFirst(R.keys(envelope), (key) => !A.contains(envelopeKeys, key))
  if (O.isSome(top)) return top
  const { extensions } = envelope
  if (A.isArray(extensions) || !isFields(extensions)) return O.none()
  return A.findFirst(R.keys(extensions), (key) => !A.contains(["persistedQuery", "clientLibrary"], key)).pipe(
    O.map((key) => "extensions." + key)
  )
}

// An envelope the guard cannot read is refused, naming the first field it does not read when it can.
const envelopeRefusal = (envelope: unknown): Decision =>
  O.match(unreadField(envelope), {
    onNone: () => invalid(refused.envelope),
    onSome: (key) => refuse(refused.envelope + ": " + key)
  })

// A query sent beside a persisted hash must be the query that hash names.
const matchesPersistedHash = ({
  query,
  persisted
}: {
  readonly query: string
  readonly persisted: { readonly sha256Hash: string } | undefined
}): boolean => persisted === undefined || bytesToHex(sha256(utf8ToBytes(query))) === persisted.sha256Hash

const safeDocument = (doc: G.DocumentNode): boolean => {
  let safe = true
  G.visit(doc, {
    Field(node) {
      if (A.contains(["__schema", "__type"], node.name.value)) safe = false
    },
    Directive(node) {
      if (!A.contains(["skip", "include"], node.name.value)) safe = false
    }
  })
  return safe
}

const singleRootField = (op: G.OperationDefinitionNode) => {
  const [root] = op.selectionSet.selections
  return op.selectionSet.selections.length === 1 && root?.kind === G.Kind.FIELD ? root : undefined
}

const mutationPolicy = ({ ctx, name }: { readonly ctx: Context; readonly name: string }) => {
  const field = ctx.schema.getMutationType()?.getFields()[name]
  const matches = A.filter(
    ctx.target.rules,
    (rule) => Target.address.guards.Graphql(rule.address) && rule.address.field === name
  )
  const [rule] = matches
  return field !== undefined && rule !== undefined && matches.length === 1 ? { field, rule } : undefined
}

const mutation = ({
  ctx,
  op,
  variables
}: {
  readonly ctx: Context
  readonly op: G.OperationDefinitionNode
  readonly variables: G.VariableValues
}): Decision => {
  const root = singleRootField(op)
  if (ctx.socket || ctx.method !== "POST" || root === undefined)
    return refuse("A write requires a single named root field over POST")
  const policy = mutationPolicy({ ctx, name: root.name.value })
  if (policy === undefined) return refuse("Unlisted mutation")
  const { field, rule } = policy
  const args = G.getArgumentValues(field, root, variables)
  const ids = A.flatMap(field.args, (arg) => idsIn({ type: arg.type, value: args[arg.name] }))
  return judgeRule({
    target: ctx.target,
    records: ctx.records,
    rule,
    args,
    schemaIds: ids,
    allowRecordWrite: ctx.allowRecordWrite,
    writesHeld: ctx.writesHeld,
    signingIn: ctx.signingIn
  })
}

const namedOperation = ({ doc, name }: { readonly doc: G.DocumentNode; readonly name: string | null | undefined }) => {
  const op = G.getOperationAST(doc)
  return name == null || name === op?.name?.value ? op : undefined
}

const judgeDocument = ({
  ctx,
  query,
  name,
  vars
}: {
  readonly ctx: Context
  readonly query: string
  readonly name: string | null | undefined
  readonly vars: S.JsonObject
}): Decision => {
  const doc = G.parse(query, { maxLexicalTokens: 4096 })
  if (!safeDocument(doc)) return invalid(refused.unsafe)
  // getOperationAST requires exactly one operation when called without an operation name.
  const op = namedOperation({ doc, name })
  if (op == null) return invalid(refused.operation)
  const errors = G.validate(ctx.schema, doc)
  // A read may ask for fields a saved public schema lacks, which the app's own session serves: it passes on its shape
  // and says what was not checked. A write, and a subscription, are checked against the schema in full.
  if (A.isReadonlyArrayNonEmpty(errors))
    return op.operation === "query"
      ? Decision.cases.Pass.make({ unchecked: A.map(A.take(errors, 3), (error) => error.message) })
      : invalid(refused.schema)
  const { variableValues } = G.getVariableValues(ctx.schema, op.variableDefinitions ?? [], vars)
  if (variableValues === undefined) return invalid(refused.variables)
  return decideOperation({ ctx, op, variables: variableValues })
}

const decideOperation = (input: Parameters<typeof mutation>[0]): Decision => {
  if (input.op.operation === "mutation") return mutation(input)
  if (input.op.operation === "subscription" && !input.ctx.socket) return invalid(refused.subscription)
  return pass
}

const inspect = ({ ctx, envelope }: { readonly ctx: Context; readonly envelope: unknown }): Decision => {
  const decoded = GraphqlEnvelope.decodeUnknownOption(envelope, { onExcessProperty: "error" })
  if (O.isNone(decoded)) return envelopeRefusal(envelope)
  const { query, operationName, variables, extensions } = decoded.value
  const persisted = extensions?.persistedQuery
  if (query === undefined)
    return persisted === undefined ? invalid(refused.noQuery) : Decision.cases.PersistedQueryNotFound.make({})
  if (!matchesPersistedHash({ query, persisted })) return invalid(refused.persistedHash)
  return judgeDocument({ ctx, query, name: operationName, vars: variables ?? R.empty<string, S.Json>() })
}

// Every member passed: what the saved schema could not check in any of them is said once, at most three messages.
const passed = (decisions: ReadonlyArray<Decision>): Decision => {
  const unchecked = A.flatMap(decisions, (d) => (Decision.guards.Pass(d) ? (d.unchecked ?? []) : []))
  return A.isReadonlyArrayNonEmpty(unchecked) ? Decision.cases.Pass.make({ unchecked: A.take(unchecked, 3) }) : pass
}

/**
 * Judge every batch member before the caller forwards any part of the body.
 *
 * @category getters
 */
export const judgeGraphql = ({ ctx, envelope }: { readonly ctx: Context; readonly envelope: unknown }): Decision =>
  Result.getOrElse(
    Result.try(() => {
      const batch = A.isArray(envelope) ? envelope : [envelope]
      if (A.isReadonlyArrayEmpty(batch) || batch.length > 64) return invalid(refused.batch)
      const decisions = A.map(batch, (item) => inspect({ ctx, envelope: item }))
      return O.getOrElse(A.findFirst(decisions, Decision.guards.Refuse), () =>
        O.getOrElse(
          A.findFirst(decisions, (d) => !Decision.guards.Pass(d)),
          () => passed(decisions)
        )
      )
    }),
    () => invalid(refused.parse)
  )
