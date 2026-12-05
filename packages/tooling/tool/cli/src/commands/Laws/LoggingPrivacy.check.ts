/**
 * Checks the expressions that can expose an input in a log, span or schema diagnostic.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LogKey } from "@beep/observability/Keys"

import { shapesLeftOut } from "./Shapes.check.ts"
import { bare, isNamed, isTest } from "./internal/idiomsCode.ts"
import type { ListedSource, ListedSpec } from "./internal/listed.ts"
import { nodesOf } from "./internal/shapesCode.ts"
import type { Node } from "./internal/tryCode.ts"
import { isNode, nameOf, nodes, stringValueOf, typeIs } from "./internal/tryCode.ts"

const logMethods = ["log", "logFatal", "logError", "logWarning", "logInfo", "logDebug", "logTrace"]
const isLogKey = S.is(LogKey)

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

const causeParameters = (tree: ReadonlyArray<Node>): ReadonlyArray<{ readonly name: string; readonly scope: Node }> =>
  A.flatMap(tree, (node) => {
    const causeCallback = callOf({ node, receiver: "Effect", methods: ["catchCause", "tapCause", "onError"] })
    const reporter = callOf({ node, receiver: "ErrorReporter", methods: ["make"] })
    const scopes = causeCallback || reporter ? nodes(node["arguments"]) : A.of(node)
    return A.flatMap(scopes, (scope) =>
      A.flatMap(nodes(scope["params"]), (parameter) => {
        const annotation = parameter["typeAnnotation"]
        const reference = isNode(annotation) ? annotation["typeAnnotation"] : undefined
        const namedType = isNode(reference) ? reference["typeName"] : undefined
        const typedCause =
          isNode(namedType) &&
          namedType.type === "TSQualifiedName" &&
          isNamed(namedType["left"], ["Cause"]) &&
          isNamed(namedType["right"], ["Cause"])
        if (typeIs(parameter, ["Identifier"]) && (causeCallback || typedCause)) {
          return A.of({ name: nameOf(parameter), scope })
        }
        if (parameter.type === "ObjectPattern" && reporter) {
          return A.flatMap(nodes(parameter["properties"]), (part) =>
            isNamed(part["key"], ["cause"]) && isNode(part["value"]) ? A.of({ name: nameOf(part["value"]), scope }) : []
          )
        }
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
  (value: Node): boolean => {
    const callee = bare(value["callee"])
    if (value.type !== "CallExpression" || !isNode(callee) || !isNamed(callee["property"], ["make"])) return false
    const receiver = callee["object"]
    const fields = A.head(nodes(value["arguments"]))
    if (!isNode(receiver) || O.isNone(fields) || fields.value.type !== "ObjectExpression") return false
    return (
      A.every(
        nodes(fields.value["properties"]),
        (property) =>
          typeIs(property, ["Property"]) &&
          Str.isNonEmpty(propertyName(property)) &&
          !A.contains(unsafeErrorFields, propertyName(property))
      ) &&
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
    )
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
    if (node.type === "VariableDeclarator" && isNamed(node["id"], [name])) {
      const initializer = bare(node["init"])
      return isNode(initializer) && (initializer.type === "TemplateLiteral" || O.isSome(stringValueOf(initializer)))
    }
    if (!isNamed(node, [name])) return false
    const annotation = node["typeAnnotation"]
    const type = isNode(annotation) ? annotation["typeAnnotation"] : undefined
    return isNode(type) && typeIs(type, ["TSStringKeyword"])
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
    if (
      read.file === "packages/foundation/primitive/observability/src/Span.rules.ts" &&
      args.length === 1 &&
      Str.slice(first.value.start, first.value.end)(read.source) ===
        "R.filter(attributes, (_value, key) => isLogKey(key))"
    )
      return []
    if (args.length === 3) {
      return A.get(args, 1).pipe(O.flatMap(stringValueOf), O.exists(isLogKey)) ? [] : [node.start]
    }
    if (args.length === 2 && O.isSome(stringValueOf(first.value))) {
      return O.exists(stringValueOf(first.value), isLogKey) ? [] : [node.start]
    }
    const record = A.last(args)
    if (args.length > 2 || O.isNone(record) || record.value.type !== "ObjectExpression") return [node.start]
    return A.flatMap(nodes(record.value["properties"]), (property) =>
      typeIs(property, ["Property"]) && isLogKey(propertyName(property)) ? [] : [property.start]
    )
  })

const explicitOpenings: Readonly<Record<string, string>> = {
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
    // Reformatting a form issue preserves whether its input was already present.
    if (
      read.file === "packages/foundation/ui-system/form/src/Form.runtime.ts" &&
      isNode(value) &&
      Str.slice(value.start, value.end)(read.source) === "SchemaIssue.hasInput(issue)"
    )
      return []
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
