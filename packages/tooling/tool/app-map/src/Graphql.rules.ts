/**
 * Inspect a GraphQL document with the schema used by the target. No resolver runs here.
 *
 * @packageDocumentation
 */

import { createHash } from "node:crypto"

import * as A from "effect/Array"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import * as G from "graphql"

import { Decision, judgeRule, pass, refuse } from "./Guard.rules.ts"
import type { RecordList, Target } from "./Target.schema.ts"

const invalid = () => refuse("Invalid or unsupported GraphQL request")

/** Traverse coerced values with their input types, including lists and nested input objects. */
const idsIn = ({
  type,
  value
}: {
  readonly type: G.GraphQLInputType
  readonly value: unknown
}): ReadonlyArray<unknown> => {
  if (value === undefined || value === null) return []
  if (G.isNonNullType(type)) return idsIn({ type: type.ofType, value })
  if (G.isListType(type))
    return A.isArray(value) ? A.flatMap(value, (v) => idsIn({ type: type.ofType, value: v })) : [undefined]
  if (G.isInputObjectType(type) && P.isRecord(value))
    return A.flatMap(R.values(type.getFields()), (f) => idsIn({ type: f.type, value: value[f.name] }))
  return type.name === "ID" ? [value] : []
}

interface Context {
  readonly target: Target
  readonly records: RecordList
  readonly schema: G.GraphQLSchema
  readonly method: string
  readonly socket: boolean
}

const inspect = ({ ctx, envelope }: { readonly ctx: Context; readonly envelope: unknown }): Decision => {
  if (!P.isRecord(envelope)) return invalid()
  if (!A.every(R.keys(envelope), (key) => ["query", "operationName", "variables", "extensions"].includes(key)))
    return invalid()
  if (envelope.extensions !== undefined) {
    const ext = envelope.extensions
    if (!P.isRecord(ext) || R.keys(ext).length !== 1 || !P.isRecord(ext.persistedQuery)) return invalid()
    const persisted = ext.persistedQuery
    if (persisted.version !== 1 || !P.isString(persisted.sha256Hash) || !/^[a-f0-9]{64}$/.test(persisted.sha256Hash))
      return invalid()
    if (envelope.query === undefined) return Decision.cases.PersistedQueryNotFound.make({})
    if (
      !P.isString(envelope.query) ||
      createHash("sha256").update(envelope.query).digest("hex") !== persisted.sha256Hash
    )
      return invalid()
  }
  if (!P.isString(envelope.query) || envelope.query.length > 100000) return invalid()
  const doc = G.parse(envelope.query, { maxTokens: 4096 })
  if (G.validate(ctx.schema, doc).length > 0) return invalid()
  const operations = A.filter(doc.definitions, (d) => d.kind === G.Kind.OPERATION_DEFINITION)
  const [op] = operations
  if (
    operations.length !== 1 ||
    op === undefined ||
    (envelope.operationName != null && envelope.operationName !== op.name?.value)
  )
    return invalid()
  let unsafe = false
  G.visit(doc, {
    Field(node) {
      if (node.name.value === "__schema" || node.name.value === "__type") unsafe = true
    },
    Directive(node) {
      if (node.name.value !== "skip" && node.name.value !== "include") unsafe = true
    }
  })
  const vars = envelope.variables ?? {}
  if (unsafe || !P.isRecord(vars)) return invalid()
  const variables = G.getVariableValues(ctx.schema, op.variableDefinitions ?? [], vars)
  if (!variables.coerced) return invalid()
  if (op.operation === "query") return pass
  if (op.operation === "subscription") return ctx.socket ? pass : invalid()
  const [root] = op.selectionSet.selections
  if (ctx.socket || ctx.method !== "POST" || op.selectionSet.selections.length !== 1 || root?.kind !== G.Kind.FIELD)
    return refuse("A write requires a single named root field over POST")
  const field = ctx.schema.getMutationType()?.getFields()[root.name.value]
  const rules = A.filter(ctx.target.rules, (r) => r.address._tag === "Graphql" && r.address.field === root.name.value)
  const [rule] = rules
  if (!field || !rule || rules.length !== 1) return refuse("Unlisted mutation")
  const args = G.getArgumentValues(field, root, variables.coerced)
  const ids = A.flatMap(field.args, (arg) => idsIn({ type: arg.type, value: args[arg.name] }))
  return judgeRule({ target: ctx.target, records: ctx.records, rule, args, schemaIds: ids })
}

/** Judge every batch member before the caller forwards any part of the body. */
export const judgeGraphql = ({ ctx, envelope }: { readonly ctx: Context; readonly envelope: unknown }): Decision => {
  return Result.getOrElse(
    Result.try(() => {
      const batch = A.isArray(envelope) ? envelope : [envelope]
      if (batch.length === 0 || batch.length > 64) return invalid()
      const decisions = A.map(batch, (item) => inspect({ ctx, envelope: item }))
      return decisions.find((d) => d._tag === "Refuse") ?? decisions.find((d) => d._tag !== "Pass") ?? pass
    }),
    invalid
  )
}
