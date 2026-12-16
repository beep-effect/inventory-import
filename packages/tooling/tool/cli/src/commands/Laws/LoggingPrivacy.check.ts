/**
 * Checks the expressions that can expose an input in a log, span or schema diagnostic.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as Str from "effect/String"

import { LogKey } from "@beep/observability/Keys"

import { shapesLeftOut } from "./Shapes.check.ts"
import { bare, isNamed, isTest } from "./internal/idiomsCode.ts"
import type { ListedSource, ListedSpec } from "./internal/listed.ts"
import { nodesOf } from "./internal/shapesCode.ts"
import type { Node } from "./internal/tryCode.ts"
import { isNode, nameOf, nodes, stringValueOf, typeIs } from "./internal/tryCode.ts"

const logMethods = ["log", "logFatal", "logError", "logWarning", "logInfo", "logDebug", "logTrace"]

const memberOf = ({
  value,
  receiver,
  methods
}: {
  readonly value: unknown
  readonly receiver: string
  readonly methods: ReadonlyArray<string>
}): boolean => {
  const node = bare(value)
  if (!isNode(node) || node.type !== "MemberExpression" || !isNamed(node["object"], [receiver])) return false
  return node["computed"] === true
    ? isNode(node["property"]) && O.exists(stringValueOf(node["property"]), (member) => A.contains(methods, member))
    : isNamed(node["property"], methods)
}

const callOf = ({
  node,
  receiver,
  methods
}: {
  readonly node: Node
  readonly receiver: string
  readonly methods: ReadonlyArray<string>
}): boolean => node.type === "CallExpression" && memberOf({ value: node["callee"], receiver, methods })

const needsLogMessage = (node: Node): boolean => {
  if (callOf({ node, receiver: "Effect", methods: logMethods })) return true
  const callee = bare(node["callee"])
  return (
    node.type === "CallExpression" &&
    isNode(callee) &&
    callOf({ node: callee, receiver: "Effect", methods: ["logWithLevel"] })
  )
}

const inside =
  (outer: Node) =>
  (inner: Node): boolean =>
    outer.start < inner.start && inner.end <= outer.end

/** Whether a parameter is typed `Cause.Cause<…>`. */
const isTypedCause = (parameter: Node): boolean => {
  const annotation = parameter["typeAnnotation"]
  const reference = isNode(annotation) ? annotation["typeAnnotation"] : undefined
  const namedType = isNode(reference) ? reference["typeName"] : undefined
  return (
    isNode(namedType) &&
    namedType.type === "TSQualifiedName" &&
    isNamed(namedType["left"], ["Cause"]) &&
    isNamed(namedType["right"], ["Cause"])
  )
}

/** The names a reporter's destructured parameter takes its `cause` under. */
const causeProperties = ({
  parameter,
  scope
}: {
  readonly parameter: Node
  readonly scope: Node
}): ReadonlyArray<{ readonly name: string; readonly scope: Node }> =>
  A.flatMap(nodes(parameter["properties"]), (part) =>
    isNamed(part["key"], ["cause"]) && isNode(part["value"]) ? A.of({ name: nameOf(part["value"]), scope }) : []
  )

const causeParameters = (tree: ReadonlyArray<Node>): ReadonlyArray<{ readonly name: string; readonly scope: Node }> =>
  A.flatMap(tree, (node) => {
    const causeCallback = callOf({ node, receiver: "Effect", methods: ["catchCause", "tapCause", "onError"] })
    const reporter = callOf({ node, receiver: "ErrorReporter", methods: ["make"] })
    const scopes = causeCallback || reporter ? nodes(node["arguments"]) : A.of(node)
    return A.flatMap(scopes, (scope) =>
      A.flatMap(nodes(scope["params"]), (parameter) => {
        const typedCause = isTypedCause(parameter)
        if (typeIs(parameter, ["Identifier"]) && (causeCallback || typedCause)) {
          return A.of({ name: nameOf(parameter), scope })
        }
        if (parameter.type === "ObjectPattern" && reporter) return causeProperties({ parameter, scope })
        return []
      })
    )
  })

const unsafeErrorFields = ["reason", "cause", "input", "message", "details"]

const propertyName = (node: Node): string => {
  const key = node["key"]
  if (!isNode(key)) return ""
  return O.getOrElse(stringValueOf(key), () => (node["computed"] === true ? "" : nameOf(key)))
}

const declaredError =
  (tree: ReadonlyArray<Node>) =>
  (value: Node): boolean =>
    O.exists(
      madeWithFields(value),
      ({ receiver, fields }) => safeFields(fields) && declaresTaggedError({ tree, receiver })
    )

/** A `X.make({ … })` call: the receiver it is made on and its record of fields. */
const madeWithFields = (value: Node): O.Option<{ readonly receiver: Node; readonly fields: Node }> => {
  const callee = bare(value["callee"])
  if (value.type !== "CallExpression" || !isNode(callee) || !isNamed(callee["property"], ["make"])) return O.none()
  const receiver = callee["object"]
  const fields = A.head(nodes(value["arguments"]))
  if (!isNode(receiver) || O.isNone(fields) || fields.value.type !== "ObjectExpression") return O.none()
  return O.some({ receiver, fields: fields.value })
}

/** Whether every field of a record is a plain property, named, and none of the fields an error must not carry. */
const safeFields = (fields: Node): boolean =>
  A.every(
    nodes(fields["properties"]),
    (property) =>
      typeIs(property, ["Property"]) &&
      Str.isNonEmpty(propertyName(property)) &&
      !A.contains(unsafeErrorFields, propertyName(property))
  )

/** Whether the file declares the receiver as a class of `S.TaggedError` or `S.TaggedErrorClass`. */
const declaresTaggedError = ({
  tree,
  receiver
}: {
  readonly tree: ReadonlyArray<Node>
  readonly receiver: Node
}): boolean =>
  A.some(
    tree,
    (node) =>
      node.type === "ClassDeclaration" &&
      isNamed(node["id"], [nameOf(receiver)]) &&
      isNode(node["superClass"]) &&
      A.some(nodesOf(node["superClass"]), (part) =>
        memberOf({ value: part, receiver: "S", methods: ["TaggedError", "TaggedErrorClass"] })
      )
  )

/** A template or a string literal. */
const isText = (value: unknown): boolean =>
  isNode(value) && (value.type === "TemplateLiteral" || O.isSome(stringValueOf(value)))

/** Whether a name is typed `string`. */
const stringTyped = (node: Node): boolean => {
  const annotation = node["typeAnnotation"]
  const type = isNode(annotation) ? annotation["typeAnnotation"] : undefined
  return isNode(type) && typeIs(type, ["TSStringKeyword"])
}

/** A string literal or template, or a named message with a string declaration in this file. */
const textMessage = ({ tree, argument }: { readonly tree: ReadonlyArray<Node>; readonly argument: Node }): boolean => {
  const message = bare(argument)
  if (!isNode(message)) return false
  if (message.type === "TemplateLiteral" || O.isSome(stringValueOf(message))) return true
  if (!typeIs(message, ["Identifier"])) return false
  const name = nameOf(message)
  return A.some(tree, (node) => {
    if (node.start >= message.start) return false
    if (node.type === "VariableDeclarator" && isNamed(node["id"], [name])) return isText(bare(node["init"]))
    if (!isNamed(node, [name])) return false
    return stringTyped(node)
  })
}

const payloadOffsets = (tree: ReadonlyArray<Node>): ReadonlyArray<number> => {
  const calls = A.filter(tree, needsLogMessage)
  if (A.isReadonlyArrayEmpty(calls)) return []
  const causes = causeParameters(tree)
  return A.flatMap(calls, (node) => {
    const args = nodes(node["arguments"])
    const spread = A.some(args, (argument) => argument.type === "SpreadElement")
    const needsMessage = !O.exists(A.head(args), (argument) => textMessage({ tree, argument }))
    const unsafe = A.some(
      A.drop(args, 1),
      (argument) =>
        !A.some(causes, ({ name, scope }) => isNamed(bare(argument), [name]) && inside(scope)(node)) &&
        !declaredError(tree)(argument)
    )
    return spread || needsMessage || unsafe ? A.of(node.start) : []
  })
}

/** The span rules' own annotation, which keeps only the attributes that are log keys. */
const filtersSpanKeys = ({
  read,
  args,
  first
}: {
  readonly read: ListedSource
  readonly args: ReadonlyArray<Node>
  readonly first: Node
}): boolean =>
  read.file === "packages/foundation/primitive/observability/src/Span.rules.ts" &&
  args.length === 1 &&
  Str.slice(first.start, first.end)(read.source) === "R.filter(attributes, (_value, key) => LogKey.is(key))"

/** Where an annotation names a key that is not a log key: by its key and value, or each key of its record. */
const annotationKeyOffsets = ({
  node,
  args,
  first
}: {
  readonly node: Node
  readonly args: ReadonlyArray<Node>
  readonly first: Node
}): ReadonlyArray<number> => {
  if (args.length === 3) {
    return A.get(args, 1).pipe(O.flatMap(stringValueOf), O.exists(LogKey.is)) ? [] : [node.start]
  }
  if (args.length === 2 && O.isSome(stringValueOf(first))) {
    return O.exists(stringValueOf(first), LogKey.is) ? [] : [node.start]
  }
  return recordKeyOffsets({ node, args })
}

/** Where an annotation's record names a key that is not a log key, or it has no record to read. */
const recordKeyOffsets = ({
  node,
  args
}: {
  readonly node: Node
  readonly args: ReadonlyArray<Node>
}): ReadonlyArray<number> => {
  const record = A.last(args)
  if (args.length > 2 || O.isNone(record) || record.value.type !== "ObjectExpression") return [node.start]
  return A.flatMap(nodes(record.value["properties"]), (property) =>
    typeIs(property, ["Property"]) && LogKey.is(propertyName(property)) ? [] : [property.start]
  )
}

const keyOffsets = ({
  tree,
  read
}: {
  readonly tree: ReadonlyArray<Node>
  readonly read: ListedSource
}): ReadonlyArray<number> =>
  A.flatMap(tree, (node) => {
    if (!callOf({ node, receiver: "Effect", methods: ["annotateLogs", "annotateLogsScoped"] })) return []
    const args = nodes(node["arguments"])
    const first = A.head(args)
    if (O.isNone(first)) return [node.start]
    if (filtersSpanKeys({ read, args, first: first.value })) return []
    return annotationKeyOffsets({ node, args, first: first.value })
  })

const explicitOpenings: R.ReadonlyRecord<string, string> = {
  "apps/inventory/cli/src/commands/Db/Accounts.rules.ts": "account.email.pipe(Redacted.value, quoted)",
  "packages/access/domain/src/People/AddPerson.rules.ts": "Redacted.value(email)",
  "packages/access/web/src/People/AddPerson.form.ts": "Redacted.value(problem.problem)",
  "packages/tooling/tool/cli/src/commands/Ci/Runner.service.ts": "Redacted.value(value)"
}

const sendsTelemetry = (node: Node): boolean =>
  needsLogMessage(node) ||
  callOf({
    node,
    receiver: "Effect",
    methods: ["annotateLogs", "annotateLogsScoped", "annotateCurrentSpan", "annotateSpans", "withSpan", "makeSpan"]
  }) ||
  callOf({
    node,
    receiver: "Span",
    methods: ["line", "logAnnotations", "note", "before", "after", "under", "onRequest"]
  }) ||
  callOf({ node, receiver: "Layer", methods: ["span", "withSpan"] }) ||
  callOf({ node, receiver: "Logger", methods: logMethods })

const openingOffsets = ({
  tree,
  read
}: {
  readonly tree: ReadonlyArray<Node>
  readonly read: ListedSource
}): ReadonlyArray<number> => {
  const sinks = A.filter(tree, sendsTelemetry)
  const stringifications = A.filter(
    tree,
    (node) => node.type === "TemplateLiteral" || (node.type === "CallExpression" && isNamed(node["callee"], ["String"]))
  )
  return A.flatMap(tree, (node) => {
    if (!memberOf({ value: node, receiver: "Redacted", methods: ["value"] })) return []
    if (A.some(sinks, (sink) => inside(sink)(node))) return [node.start]
    return A.some(stringifications, (rendering) => {
      if (!inside(rendering)(node)) return false
      const opening = explicitOpenings[read.file]
      return !P.isString(opening) || !Str.includes(opening)(Str.slice(rendering.start, rendering.end)(read.source))
    })
      ? [node.start]
      : []
  })
}

/** Reformatting a form issue preserves whether its input was already present. */
const keepsIssueInput = ({ read, value }: { readonly read: ListedSource; readonly value: unknown }): boolean =>
  read.file === "packages/foundation/ui-system/form/src/Form.runtime.ts" &&
  isNode(value) &&
  Str.slice(value.start, value.end)(read.source) === "SchemaIssue.hasInput(issue)"

const reportInputOffsets = ({
  tree,
  read
}: {
  readonly tree: ReadonlyArray<Node>
  readonly read: ListedSource
}): ReadonlyArray<number> =>
  A.flatMap(tree, (node) => {
    if (!typeIs(node, ["Property"]) || propertyName(node) !== "reportInput") return []
    const value = node["value"]
    if (keepsIssueInput({ read, value })) return []
    return isNode(value) && value["value"] === false ? [] : [node.start]
  })

const base = {
  ledger: O.none(),
  leftOut: shapesLeftOut,
  leavesHashedKit: false,
  exceptions: []
}

const offsetsOf = (
  find: (input: { readonly tree: ReadonlyArray<Node>; readonly read: ListedSource }) => ReadonlyArray<number>
) =>
  dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> =>
    isTest(read.file) ? [] : find({ tree: nodesOf(program), read })
  )

/**
 * The log argument law.
 *
 * @category constants
 */
export const logPayloadsSpec: ListedSpec = {
  ...base,
  check: "log-payloads:check",
  rule: "log details are an Effect Cause or an explicitly constructed tagged error with bounded fields",
  instead:
    "log a fixed message and registered annotations, an Effect Cause from a cause handler, or a locally declared tagged error whose fields are safe to print",
  offsets: offsetsOf(({ tree }) => payloadOffsets(tree))
}

/**
 * The registry law for log annotations.
 *
 * @category constants
 */
export const logKeysSpec: ListedSpec = {
  ...base,
  check: "log-keys:check",
  rule: "log annotations use keys from the registry",
  instead: "give Effect.annotateLogs literal keys from LogKey, or use Span.logAnnotations for a computed record",
  offsets: offsetsOf(keyOffsets)
}

/**
 * The law on places where an unwrapped Redacted value could print.
 *
 * @category constants
 */
export const redactedOpeningsSpec: ListedSpec = {
  ...base,
  check: "redacted-openings:check",
  rule: "Redacted.value is kept out of templates, String, logs and spans",
  instead: "keep the value Redacted until its intended boundary, and leave it out of the diagnostic",
  offsets: offsetsOf(openingOffsets)
}

/**
 * The schema diagnostic law.
 *
 * @category constants
 */
export const schemaReportInputSpec: ListedSpec = {
  ...base,
  check: "schema-report-input:check",
  rule: "schema diagnostics omit their input",
  instead: "leave reportInput unset or set it to false",
  offsets: offsetsOf(reportInputOffsets)
}
