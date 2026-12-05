/**
 * Print Effect v4 Schema source from the JSON Schema quicktype writes for captured bodies. The printer covers that
 * subset only: objects with their required and optional keys, records, arrays, strings, integers, numbers, booleans,
 * null, enums, `anyOf` and `$ref` to a definition. Anything else is refused by name and place.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { PrintedDeclaration, PrintedModule, ShapeRefused } from "./Shapes.schema.ts"

const isObject: (node: unknown) => node is S.JsonObject = S.is(S.JsonObject)
const isList: (node: unknown) => node is ReadonlyArray<S.Json> = S.is(S.Array(S.Json))
const isNames: (node: unknown) => node is ReadonlyArray<string> = S.is(S.Array(S.String))
const identifier = /^[A-Za-z_$][A-Za-z0-9_$]*$/
const definitionRef = /^#\/definitions\/(.+)$/

// quicktype's own annotations, and the standard ones that say nothing a decoder checks.
const annotations = HashSet.make("title", "description", "format", "qt-uri-protocols", "qt-uri-extensions")
const keywords = HashSet.make(
  "$ref",
  "anyOf",
  "enum",
  "type",
  "items",
  "properties",
  "required",
  "additionalProperties"
)
const objectKeywords = HashSet.make("properties", "required", "additionalProperties")
const leaves = HashMap.make(
  ["string", "S.String"],
  ["integer", "S.Int"],
  ["number", "S.Number"],
  ["boolean", "S.Boolean"],
  ["null", "S.Null"]
)

const escaped = (key: string) => Str.replaceAll("/", "~1")(Str.replaceAll("~", "~0")(key))
const below =
  (...keys: ReadonlyArray<string>) =>
  (at: string): string =>
    A.reduce(keys, at, (path, key) => `${path}/${escaped(key)}`)

interface Walk {
  /** JSON Pointer of the node. */
  readonly at: string
  /** Each definition's key and the name it is printed under. */
  readonly names: HashMap.HashMap<string, string>
  /** Indentation of the line the node starts on. */
  readonly indent: string
}

const refused = (walk: Pick<Walk, "at">) => (construct: string) => ShapeRefused.make({ construct, at: walk.at })
const into = (walk: Walk) => (key: ReadonlyArray<string>) => ({ ...walk, at: below(...key)(walk.at) })

// A string literal in double quotes, each code unit outside printable ASCII written as a \u escape.
const escapeUnit = (unit: string): string => {
  const code = O.getOrElse(Str.charCodeAt(unit, 0), () => 0)
  if (unit === '"' || unit === "\\") return `\\${unit}`
  return code >= 0x20 && code < 0x7f ? unit : `\\u${Str.padStart(4, "0")(code.toString(16))}`
}
const keysOf = (node: S.JsonObject): Array<string> => R.keys<string, S.Json>(node)
const without =
  (node: S.JsonObject) =>
  (key: string): S.JsonObject =>
    R.filter(node, (_, other) => other !== key)
const quoted = (text: string): string => `"${A.join(A.map(Str.split(text, ""), escapeUnit), "")}"`

const keyText = (key: string): string =>
  key === "__proto__" ? '["__proto__"]' : identifier.test(key) ? key : quoted(key)

const literalText = (value: unknown): O.Option<string> =>
  P.isString(value) ? O.some(quoted(value)) : P.isNumber(value) || P.isBoolean(value) ? O.some(String(value)) : O.none()

const definitionKey = (ref: unknown): O.Option<string> =>
  P.isString(ref) ? O.fromNullishOr(definitionRef.exec(ref)?.[1]) : O.none()

const printObject = Effect.fnUntraced(function* (input: {
  readonly node: S.JsonObject
  readonly walk: Walk
}): Effect.fn.Return<string, ShapeRefused> {
  const { node, walk } = input
  const step = into(walk)
  const extra = node.additionalProperties
  const properties = node.properties
  const required = node.required === undefined ? [] : node.required
  if (!isNames(required)) return yield* refused(step(["required"]))("required that is not a list of names")
  if (properties === undefined) {
    if (extra === false) return "S.Struct({})"
    const value =
      extra === undefined || extra === true
        ? "S.Json"
        : yield* printNode({ node: extra, walk: step(["additionalProperties"]) })
    return `S.Record(S.String, ${value})`
  }
  if (!isObject(properties)) return yield* refused(step(["properties"]))("properties that are not an object")
  if (extra !== undefined && extra !== false)
    return yield* refused(step(["additionalProperties"]))("additionalProperties beside properties")
  const missing = A.findFirst(required, (key) => !P.hasProperty(properties, key))
  if (O.isSome(missing)) return yield* refused(walk)(`required key ${quoted(String(missing.value))} with no property`)
  const inner = `${walk.indent}  `
  const fields = yield* Effect.forEach(
    keysOf(properties),
    (key) =>
      printNode({ node: properties[key], walk: { ...step(["properties", key]), indent: inner } }).pipe(
        Effect.map(
          (value) => `${inner}${keyText(key)}: ${A.contains(required, key) ? value : `S.optionalKey(${value})`}`
        )
      ),
    { concurrency: 1 }
  )
  return A.isReadonlyArrayNonEmpty(fields) ? `S.Struct({\n${A.join(fields, ",\n")}\n${walk.indent}})` : "S.Struct({})"
})

const printTyped = Effect.fnUntraced(function* (input: {
  readonly node: S.JsonObject
  readonly type: string
  readonly walk: Walk
}): Effect.fn.Return<string, ShapeRefused> {
  const { node, type, walk } = input
  const stray = A.findFirst(keysOf(node), (key) =>
    type === "object" ? key === "items" : type === "array" ? HashSet.has(objectKeywords, key) : key !== "type"
  )
  if (O.isSome(stray))
    return yield* refused(into(walk)([stray.value]))(`keyword "${stray.value}" beside type "${type}"`)
  if (type === "object") return yield* printObject({ node, walk })
  if (type === "array") {
    const items =
      node.items === undefined ? "S.Json" : yield* printNode({ node: node.items, walk: into(walk)(["items"]) })
    return `S.Array(${items})`
  }
  const leaf = HashMap.get(leaves, type)
  return O.isSome(leaf) ? leaf.value : yield* refused(into(walk)(["type"]))(`type "${type}"`)
})

const union = (members: A.NonEmptyReadonlyArray<string>): string =>
  members.length === 1 ? A.headNonEmpty(members) : `S.Union([${A.join(members, ", ")}])`

const printNode: (input: { readonly node: unknown; readonly walk: Walk }) => Effect.Effect<string, ShapeRefused> =
  Effect.fnUntraced(function* ({ node, walk }): Effect.fn.Return<string, ShapeRefused> {
    const step = into(walk)
    if (node === true) return "S.Json"
    if (!isObject(node)) return yield* refused(walk)("a schema that is not an object")
    const own = R.filter(node, (_, key) => !HashSet.has(annotations, key))
    const keys = R.keys(own)
    const unknown = A.findFirst(keys, (key) => !HashSet.has(keywords, key))
    if (O.isSome(unknown)) return yield* refused(step([unknown.value]))(`keyword "${unknown.value}"`)
    if (!A.isReadonlyArrayNonEmpty(keys)) return "S.Json"
    if (own.$ref !== undefined) {
      if (keys.length > 1) return yield* refused(walk)("$ref beside another keyword")
      const name = O.flatMap(definitionKey(own.$ref), (key) => HashMap.get(walk.names, key))
      return O.isSome(name) ? name.value : yield* refused(step(["$ref"]))(`$ref ${quoted(String(own.$ref))}`)
    }
    if (own.anyOf !== undefined) {
      const members = own.anyOf
      if (keys.length > 1) return yield* refused(walk)("anyOf beside another keyword")
      if (!isList(members) || !A.isReadonlyArrayNonEmpty(members))
        return yield* refused(step(["anyOf"]))("an empty anyOf")
      const printed = yield* Effect.forEach(
        members,
        (member, index) => printNode({ node: member, walk: step(["anyOf", String(index)]) }),
        { concurrency: 1 }
      )
      return A.isReadonlyArrayNonEmpty(printed) ? union(printed) : yield* refused(step(["anyOf"]))("an empty anyOf")
    }
    if (own.enum !== undefined) {
      const values = own.enum
      if (A.some(keys, (key) => key !== "enum" && key !== "type"))
        return yield* refused(walk)("enum beside a keyword other than type")
      if (!isList(values) || !A.isReadonlyArrayNonEmpty(values)) return yield* refused(step(["enum"]))("an empty enum")
      const printed = A.getSomes(A.map(values, literalText))
      if (printed.length !== values.length)
        return yield* refused(step(["enum"]))("an enum value that is not a string, number or boolean")
      return `S.Literals([${A.join(printed, ", ")}])`
    }
    const type = own.type
    if (P.isString(type)) return yield* printTyped({ node: own, type, walk })
    if (isNames(type) && A.isReadonlyArrayNonEmpty(type) && keys.length === 1) {
      const printed = yield* Effect.forEach(type, (one) => printTyped({ node: { type: one }, type: one, walk }), {
        concurrency: 1
      })
      return A.isReadonlyArrayNonEmpty(printed) ? union(printed) : "S.Json"
    }
    return yield* refused(step(["type"]))(type === undefined ? "a schema with no type" : "this type list")
  })

// Every definition a node names through $ref, in the order the node names them.
const refsIn = (node: unknown): ReadonlyArray<string> => {
  if (isList(node)) return A.flatMap(node, refsIn)
  if (!isObject(node)) return []
  return [
    ...A.fromOption(definitionKey(node.$ref)),
    ...A.flatMap(R.values<string, S.Json>(without(node)("$ref")), refsIn)
  ]
}

interface Ordering {
  readonly done: HashSet.HashSet<string>
  readonly order: ReadonlyArray<string>
}

// Depth first from the root, so a definition is printed before the first one that names it.
const ordered = (input: {
  readonly definitions: S.JsonObject
  readonly key: string
  readonly path: HashSet.HashSet<string>
  readonly state: Ordering
}): Effect.Effect<Ordering, ShapeRefused> => {
  const { definitions, key, path, state } = input
  if (HashSet.has(state.done, key)) return Effect.succeed(state)
  if (HashSet.has(path, key))
    return Effect.fail(refused({ at: below("definitions", key)("") })(`a recursive $ref to "${key}"`))
  const next = HashSet.add(path, key)
  return Effect.reduce(
    A.dedupe(refsIn(definitions[key])),
    () => state,
    (acc: Ordering, ref: string) => ordered({ definitions, key: ref, path: next, state: acc })
  ).pipe(Effect.map((acc) => ({ done: HashSet.add(acc.done, key), order: [...acc.order, key] })))
}

const commentText = (text: string) => Str.replaceAll("*/", "* /")(A.join(Str.split(text, /\s+/), " "))

/**
 * Print one JSON Schema document as an Effect v4 Schema module whose last export, `name`, is the whole body.
 *
 * **Details**
 *
 * Definitions keep quicktype's names and come first, each before the first schema that refers to it. A recursive
 * `$ref` and every construct outside quicktype's subset fail with `ShapeRefused`, naming it and its JSON Pointer.
 *
 * @category converting
 */
export const printEffectSchema = Effect.fnUntraced(function* (input: {
  readonly name: string
  readonly about: string
  readonly jsonSchema: unknown
}): Effect.fn.Return<PrintedModule, ShapeRefused> {
  const document = input.jsonSchema
  const top = refused({ at: "" })
  if (!isObject(document)) return yield* top("a document that is not an object")
  if (!identifier.test(input.name) || input.name === "S") return yield* top(`the name ${quoted(String(input.name))}`)
  const definitions = document.definitions === undefined ? {} : document.definitions
  if (!isObject(definitions)) return yield* refused({ at: "/definitions" })("definitions that are not an object")
  const badName = A.findFirst(keysOf(definitions), (key) => !identifier.test(key))
  if (O.isSome(badName))
    return yield* refused({ at: below("definitions", badName.value)("") })(
      `the definition name ${quoted(String(badName.value))}`
    )
  const root = without(without(document)("$schema"))("definitions")
  // A root that only names a definition is that definition, printed under the module's name.
  const rootKey = R.size(root) === 1 ? definitionKey(root.$ref) : O.none()
  const taken = HashSet.make(input.name, "S")
  const names = HashMap.fromIterable(
    A.map(keysOf(definitions), (key): readonly [string, string] => [
      key,
      O.contains(rootKey, key) ? input.name : HashSet.has(taken, key) ? `${key}Shape` : key
    ])
  )
  const start = A.dedupe(O.isSome(rootKey) ? [rootKey.value] : refsIn(root))
  const empty: Ordering = { done: HashSet.empty(), order: [] }
  const order = yield* Effect.reduce(
    start,
    () => empty,
    (state: Ordering, key: string) =>
      P.hasProperty(definitions, key)
        ? ordered({ definitions, key, path: HashSet.empty(), state })
        : Effect.succeed(state)
  )
  const printed = yield* Effect.forEach(
    order.order,
    (key) =>
      printNode({ node: definitions[key], walk: { at: below("definitions", key)(""), names, indent: "" } }).pipe(
        Effect.map((expression) =>
          PrintedDeclaration.make({ name: O.getOrElse(HashMap.get(names, key), () => key), expression })
        )
      ),
    { concurrency: 1 }
  )
  const declarations =
    A.isReadonlyArrayNonEmpty(printed) && O.isSome(rootKey)
      ? printed
      : A.append(
          printed,
          PrintedDeclaration.make({
            name: input.name,
            expression: yield* printNode({ node: root, walk: { at: "", names, indent: "" } })
          })
        )
  const header = [
    "/**",
    ` * ${commentText(input.about)}`,
    " *",
    " * Printed by `bun run beep map shapes` from the JSON Schema quicktype inferred.",
    " *",
    " * @packageDocumentation",
    " */",
    "",
    'import * as S from "effect/Schema"',
    ""
  ]
  const exports = A.map(declarations, ({ name, expression }) => `\nexport const ${name} = ${expression}\n`)
  return PrintedModule.make({ root: input.name, declarations, text: A.join(header, "\n") + A.join(exports, "") })
})
