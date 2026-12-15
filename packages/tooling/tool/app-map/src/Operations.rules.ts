/**
 * Group the GraphQL operations of a saved capture and saved bundles, and type them against the kept schema. Nothing
 * here sends a request.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js"
import * as G from "graphql"

import { JsonValue } from "@beep/schema/Wire"

import { OperationsReport } from "./Operations.schema.ts"
import type { Target } from "./Target.schema.ts"

type Source = OperationsReport["operations"][number]["sources"][number]
type Accepted = OperationsReport["operations"][number]
type Rejected = OperationsReport["rejected"][number]

interface Envelope {
  readonly query: O.Option<string>
  readonly hash: O.Option<string>
  readonly operationName: O.Option<string>
}

interface Group {
  readonly hash: string
  readonly name: O.Option<string>
  readonly query: O.Option<string>
  readonly sources: ReadonlyArray<Source>
  readonly seen: number
}

const digest = (text: string) => bytesToHex(sha256(utf8ToBytes(text)))
/**
 * The value under one key of something read from a capture, or undefined when it is no object or has no such key.
 *
 * **Example** (Reading a field of a HAR entry)
 *
 * ```ts
 * import { fieldAt } from "./Operations.rules.ts"
 *
 * fieldAt("method")({ method: "POST" }) // => "POST"
 * fieldAt("method")("not an object") // => undefined
 * ```
 *
 * @category getters
 */
export const fieldAt =
  (key: string) =>
  (value: unknown): unknown =>
    P.isObject(value) && P.hasProperty(value, key) ? value[key] : undefined
const text = (value: unknown): O.Option<string> => (P.isString(value) ? O.some(value) : O.none())
const parse = (source: string) => Result.try(() => G.parse(source))

const envelopeOf = (value: unknown): O.Option<Envelope> =>
  P.isObject(value)
    ? O.some({
        query: text(fieldAt("query")(value)),
        hash: text(fieldAt("sha256Hash")(fieldAt("persistedQuery")(fieldAt("extensions")(value)))),
        operationName: text(fieldAt("operationName")(value))
      })
    : O.none()

const fromSearch = (url: URL): ReadonlyArray<unknown> => {
  const extensions = O.flatMap(O.fromNullishOr(url.searchParams.get("extensions")), JsonValue.FromJson.decodeOption)
  const query = url.searchParams.get("query")
  if (query === null && O.isNone(extensions)) return []
  return [
    {
      ...(query === null ? {} : { query }),
      ...O.match(O.fromNullishOr(url.searchParams.get("operationName")), {
        onNone: () => ({}),
        onSome: (operationName) => ({ operationName })
      }),
      ...O.match(extensions, { onNone: () => ({}), onSome: (value) => ({ extensions: value }) })
    }
  ]
}

/** Each GraphQL request body in the capture that went to one of the target's GraphQL paths. */
const capturedEnvelopes = ({ target, har }: { readonly target: Target; readonly har: unknown }) => {
  const entries = fieldAt("entries")(fieldAt("log")(har))
  if (!A.isArray(entries)) return []
  return A.flatMap(entries, (entry) => {
    const request = fieldAt("request")(entry)
    const url = URL.parse(O.getOrElse(text(fieldAt("url")(request)), () => ""))
    if (url === null || !A.contains(target.hosts, url.host) || !A.contains(target.graphqlPaths, url.pathname)) return []
    const posted = O.flatMap(text(fieldAt("text")(fieldAt("postData")(request))), JsonValue.FromJson.decodeOption)
    const bodies =
      fieldAt("method")(request) === "POST"
        ? O.match(posted, { onNone: () => [], onSome: (body) => (A.isArray(body) ? body : [body]) })
        : fromSearch(url)
    return A.getSomes(A.map(bodies, envelopeOf))
  })
}

const literal = /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g
const escapes: Readonly<Record<string, string>> = { n: "\n", t: "\t", r: "\r" }
const pieces = /\\(.)|[^\\]+/gs
const unescaped = (piece: RegExpMatchArray): string => {
  const char = piece[1]
  return char === undefined ? piece[0] : (escapes[char] ?? char)
}

const unquote = (raw: string): string => {
  const inner = Str.slice(1, -1)(raw)
  const plain = Str.startsWith("`")(raw) ? Str.replace(/\$\{[^}]*\}/g, "")(inner) : inner
  return A.join(A.map(A.fromIterable(Str.matchAll(pieces)(plain)), unescaped), "")
}

const isDocument = (candidate: string): boolean =>
  /^\s*(?:query|mutation|subscription|fragment)\b[^{]*\{/.test(candidate) && Result.isSuccess(parse(candidate))

/**
 * The GraphQL documents written as string literals in a saved bundle.
 *
 * @category getters
 */
export const bundleDocuments = (source: string): ReadonlyArray<string> =>
  A.dedupe(
    A.filter(
      A.map(A.fromIterable(Str.matchAll(literal)(source)), (match) => unquote(match[0])),
      isDocument
    )
  )

const operationsOf = (doc: G.DocumentNode) =>
  A.filter(doc.definitions, (definition) => definition.kind === G.Kind.OPERATION_DEFINITION)
const fragmentsOf = (doc: G.DocumentNode) =>
  A.filter(doc.definitions, (definition) => definition.kind === G.Kind.FRAGMENT_DEFINITION)

const spreadNames = (node: G.ASTNode): ReadonlyArray<string> => {
  const names: Array<string> = []
  G.visit(node, {
    FragmentSpread(spread) {
      names.push(spread.name.value)
    }
  })
  return names
}

/** Add the bundle's fragments a document spreads but does not define, and those they spread in turn. */
const withFragments = ({
  doc,
  fragments
}: {
  readonly doc: G.DocumentNode
  readonly fragments: HashMap.HashMap<string, G.FragmentDefinitionNode>
}): G.DocumentNode => {
  let defined = HashSet.fromIterable(A.map(fragmentsOf(doc), (fragment) => fragment.name.value))
  const added: Array<G.FragmentDefinitionNode> = []
  let wanted = spreadNames(doc)
  while (A.isReadonlyArrayNonEmpty(wanted)) {
    const next: Array<string> = []
    for (const name of wanted) {
      if (HashSet.has(defined, name)) continue
      defined = HashSet.add(defined, name)
      const fragment = HashMap.get(fragments, name)
      if (O.isNone(fragment)) continue
      added.push(fragment.value)
      next.push(...spreadNames(fragment.value))
    }
    wanted = next
  }
  return { kind: G.Kind.DOCUMENT, definitions: [...doc.definitions, ...added] }
}

const rootFieldNames = ({
  selections,
  doc
}: {
  readonly selections: ReadonlyArray<G.SelectionNode>
  readonly doc: G.DocumentNode
}): ReadonlyArray<string> =>
  A.flatMap(selections, (selection) => {
    if (selection.kind === G.Kind.FIELD) return selection.name.value === "__typename" ? [] : [selection.name.value]
    if (selection.kind === G.Kind.INLINE_FRAGMENT)
      return rootFieldNames({ selections: selection.selectionSet.selections, doc })
    return O.match(
      A.findFirst(fragmentsOf(doc), (fragment) => fragment.name.value === selection.name.value),
      { onNone: () => [], onSome: (fragment) => rootFieldNames({ selections: fragment.selectionSet.selections, doc }) }
    )
  })

const kinds = { query: "Query", mutation: "Mutation", subscription: "Subscription" } as const

const judge = ({
  schema,
  fragments,
  group
}: {
  readonly schema: G.GraphQLSchema
  readonly fragments: HashMap.HashMap<string, G.FragmentDefinitionNode>
  readonly group: Group
}): Result.Result<Pick<Accepted, "kind" | "roots" | "variables">, ReadonlyArray<string>> => {
  if (O.isNone(group.query)) return Result.fail(["No document was captured or found in a bundle for this hash"])
  const source = group.query.value
  const parsed = parse(source)
  if (Result.isFailure(parsed)) return Result.fail(["The document does not parse"])
  const doc = withFragments({ doc: parsed.success, fragments })
  const errors = G.validate(schema, doc)
  if (A.isReadonlyArrayNonEmpty(errors)) return Result.fail(A.map(errors, (error) => error.message))
  const op = G.getOperationAST(doc, O.getOrNull(group.name))
  if (P.isNullish(op)) return Result.fail(["The document holds no single operation"])
  const root = schema.getRootType(op.operation)
  if (P.isNullish(root)) return Result.fail(["The schema has no root type for the operation"])
  const fields = root.getFields()
  return Result.succeed({
    kind: kinds[op.operation],
    roots: A.map(A.dedupe(rootFieldNames({ selections: op.selectionSet.selections, doc })), (field) => ({
      field,
      type: O.match(O.fromNullishOr(fields[field]), { onNone: () => "", onSome: (def) => def.type.toString() })
    })),
    variables: A.map(op.variableDefinitions ?? [], (variable) => ({
      name: variable.variable.name.value,
      type: G.print(variable.type)
    }))
  })
}

const nameOf = ({ query, given }: { readonly query: O.Option<string>; readonly given: O.Option<string> }) =>
  O.orElse(given, () =>
    O.flatMap(query, (source) =>
      parse(source).pipe(
        Result.getSuccess,
        O.flatMap((doc) => {
          const [single, ...rest] = operationsOf(doc)
          return single === undefined || A.isReadonlyArrayNonEmpty(rest)
            ? O.none()
            : O.fromNullishOr(single.name?.value)
        })
      )
    )
  )

const merge = ({ groups, next }: { readonly groups: HashMap.HashMap<string, Group>; readonly next: Group }) => {
  const key = next.hash + "#" + O.getOrElse(next.name, () => "")
  return groups.pipe(
    HashMap.set(
      key,
      groups.pipe(
        HashMap.get(key),
        O.match({
          onNone: () => next,
          onSome: (known) => ({
            ...known,
            query: O.orElse(known.query, () => next.query),
            sources: A.dedupe([...known.sources, ...next.sources]),
            seen: known.seen + next.seen
          })
        })
      )
    )
  )
}

const byHash = Order.mapInput(
  Order.String,
  (entry: { readonly hash: string; readonly name: O.Option<string> }) =>
    entry.hash + "#" + O.getOrElse(entry.name, () => "")
)

/**
 * Group a capture's and bundles' GraphQL operations by document hash and name, type the ones the kept schema accepts,
 * and list the rejected ones and the root fields nothing selects.
 *
 * **Details**
 *
 * A persisted-query request with no document is matched to a bundle document by its SHA-256. Fragments a document
 * spreads are taken from the bundles when the document does not define them.
 *
 * @category constructors
 */
export const operationsReport = (input: {
  readonly target: Target
  readonly schemaDate: string
  readonly schema: G.GraphQLSchema
  readonly har: unknown
  readonly bundles: ReadonlyArray<string>
}): OperationsReport => {
  const bundled = A.flatMap(input.bundles, bundleDocuments)
  const parsedBundles = A.getSomes(A.map(bundled, (source) => Result.getSuccess(parse(source))))
  const fragments = HashMap.fromIterable(
    A.map(A.flatMap(parsedBundles, fragmentsOf), (fragment) => [fragment.name.value, fragment] as const)
  )
  const byDigest = HashMap.fromIterable(A.map(bundled, (source) => [digest(source), source] as const))
  const captured = A.map(capturedEnvelopes({ target: input.target, har: input.har }), (envelope): Group => {
    const query = O.orElse(envelope.query, () => O.flatMap(envelope.hash, (hash) => HashMap.get(byDigest, hash)))
    const hash = O.getOrElse(
      envelope.query.pipe(
        O.map(digest),
        O.orElse(() => envelope.hash)
      ),
      () => digest("")
    )
    return { hash, query, name: nameOf({ query, given: envelope.operationName }), sources: ["Capture"], seen: 1 }
  })
  const fromBundles = A.flatMap(bundled, (source): ReadonlyArray<Group> => {
    const query = O.some(source)
    const doc = Result.getSuccess(parse(source))
    if (O.isNone(doc) || A.isReadonlyArrayEmpty(operationsOf(doc.value))) return []
    return [{ hash: digest(source), query, name: nameOf({ query, given: O.none() }), sources: ["Bundle"], seen: 0 }]
  })
  const groups = A.reduce([...captured, ...fromBundles], HashMap.empty<string, Group>(), (all, next) =>
    merge({ groups: all, next })
  )
  const judged = A.map(groups.pipe(HashMap.values, A.fromIterable), (group) => ({
    group,
    verdict: judge({ schema: input.schema, fragments, group })
  }))
  const operations = A.sort(
    A.filterMap(judged, ({ group, verdict }) =>
      Result.map(verdict, (typed) => ({
        hash: group.hash,
        name: group.name,
        sources: group.sources,
        seen: group.seen,
        ...typed
      }))
    ),
    byHash
  )
  const rejected = A.sort(
    A.filterMap(judged, ({ group, verdict }) =>
      Result.match(verdict, {
        onSuccess: () => Result.failVoid,
        onFailure: (reasons): Result.Result<Rejected, void> =>
          Result.succeed({ hash: group.hash, name: group.name, sources: group.sources, seen: group.seen, reasons })
      })
    ),
    byHash
  )
  const used = HashSet.fromIterable(
    A.flatMap(operations, (operation) => A.map(operation.roots, (root) => operation.kind + "." + root.field))
  )
  const rootTypes = [
    ["Query", input.schema.getQueryType()],
    ["Mutation", input.schema.getMutationType()],
    ["Subscription", input.schema.getSubscriptionType()]
  ] as const
  const unusedRootFields = A.flatMap(rootTypes, ([kind, type]) =>
    type === null || type === undefined
      ? []
      : A.filter(
          A.map(R.keys({ ...type.getFields() }), (field) => kind + "." + field),
          (name) => !HashSet.has(used, name)
        )
  )
  return OperationsReport.make({
    target: input.target.id,
    schemaDate: input.schemaDate,
    operations,
    rejected,
    unusedRootFields: A.sort(unusedRootFields, Order.String)
  })
}
