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

const invalid = () => refuse("Invalid or unsupported GraphQL request")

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
        persistedQuery: S.Struct({
          version: S.Literal(1),
          sha256Hash: S.String.check(S.isPattern(/^[a-f0-9]{64}$/))
        })
      })
    )
  }).pipe($I.annotate("GraphqlEnvelope", { description: "Supported GraphQL request fields" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(GraphqlEnvelope)
}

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
  readonly variables: Readonly<Record<string, unknown>>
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
  const doc = G.parse(query, { maxTokens: 4096 })
  if (A.isReadonlyArrayNonEmpty(G.validate(ctx.schema, doc)) || !safeDocument(doc)) return invalid()
  // getOperationAST requires exactly one operation when called without an operation name.
  const op = namedOperation({ doc, name })
  if (op == null) return invalid()
  const variables = G.getVariableValues(ctx.schema, op.variableDefinitions ?? [], vars)
  if (variables.coerced === undefined) return invalid()
  return decideOperation({ ctx, op, variables: variables.coerced })
}

const decideOperation = (input: Parameters<typeof mutation>[0]): Decision => {
  if (input.op.operation === "mutation") return mutation(input)
  if (input.op.operation === "subscription" && !input.ctx.socket) return invalid()
  return pass
}

const inspect = ({ ctx, envelope }: { readonly ctx: Context; readonly envelope: unknown }): Decision => {
  const decoded = GraphqlEnvelope.decodeUnknownOption(envelope, { onExcessProperty: "error" })
  if (O.isNone(decoded)) return invalid()
  const { query, operationName, variables, extensions } = decoded.value
  if (query === undefined) return extensions === undefined ? invalid() : Decision.cases.PersistedQueryNotFound.make({})
  if (extensions !== undefined && bytesToHex(sha256(utf8ToBytes(query))) !== extensions.persistedQuery.sha256Hash)
    return invalid()
  return judgeDocument({ ctx, query, name: operationName, vars: variables ?? {} })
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
      if (A.isReadonlyArrayEmpty(batch) || batch.length > 64) return invalid()
      const decisions = A.map(batch, (item) => inspect({ ctx, envelope: item }))
      return O.getOrElse(A.findFirst(decisions, Decision.guards.Refuse), () =>
        O.getOrElse(
          A.findFirst(decisions, (d) => !Decision.guards.Pass(d)),
          () => pass
        )
      )
    }),
    invalid
  )
