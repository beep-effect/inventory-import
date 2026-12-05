/**
 * What one code file says of the vocabulary's marks, read from its syntax tree: each call of a mark helper, with the
 * declaration it is written in and whether its argument is the literal form its position takes; each declaration at
 * the top of the module with the names it reads; each annotation key of a mark written by hand; and each module the
 * file imports, with whether the import is of types alone. A pattern over the text would take a helper's name out of
 * a comment or a fixture string for a call. The walk keeps its own list and visits each node once, so it takes no
 * step budget; a file the scan before parsing or the parser refuses is refused whole (`budget.ts`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../internal/identity.ts"
import { Unread, parseFailure, unreadable } from "./budget.ts"
import { linesOf } from "./lines.ts"
import type { Node } from "./tryCode.ts"
import { children, isNode, preorder, syntaxNodeTypes } from "./tryCode.ts"

const nodeAt: {
  (key: string): (node: Node) => O.Option<Node>
  (node: Node, key: string): O.Option<Node>
} = dual(2, (node: Node, key: string): O.Option<Node> => O.liftPredicate(node[key], isNode))
const nodesAt: {
  (key: string): (node: Node) => ReadonlyArray<Node>
  (node: Node, key: string): ReadonlyArray<Node>
} = dual(2, (node: Node, key: string): ReadonlyArray<Node> => {
  const value = node[key]
  return A.isArray(value) ? A.filter(value, isNode) : []
})
const textAt: {
  (key: string): (node: Node) => O.Option<string>
  (node: Node, key: string): O.Option<string>
} = dual(2, (node: Node, key: string): O.Option<string> => O.liftPredicate(node[key], P.isString))

/**
 * The five helpers a record is marked with, as `@inventory/kernel/TermsPointer` names them.
 *
 * @category constants
 */
export const helperNames: ReadonlyArray<string> = ["aboutClass", "aboutProperty", "aboutScheme", "aboutPath", "noTerm"]

/**
 * What the helpers are made with, in `@beep/vocabulary/Pointer`: a second maker would be a second set of helpers.
 *
 * @category constants
 */
export const makerNames: ReadonlyArray<string> = ["pointerFor", "pathFor", "noTermFor"]
const tracked: ReadonlyArray<string> = [...helperNames, ...makerNames]

/**
 * One use of a helper: a call, or the helper handed on as a value (`const mark = aboutClass`).
 *
 * @category models
 */
export interface HelperUse {
  readonly line: number
  /** The helper, by the name it is exported under, whatever the file calls it. */
  readonly helper: string
  /** The module the file takes it from, as the import writes it: a function of the same name from elsewhere is none. */
  readonly from: string
  /** Whether it is called with the literal form its position takes. A helper handed on as a value is not. */
  readonly literal: boolean
  /** The declaration at the top of the module it is written in, if it is in one. */
  readonly owner: O.Option<string>
}

/**
 * One declaration at the top of the module: its name, its line, and every name its text reads.
 *
 * @category models
 */
export interface Declaration {
  readonly name: string
  readonly line: number
  /** Whether it is a `const`: only a constant can stand for the mark it is given. */
  readonly constant: boolean
  readonly reads: ReadonlyArray<string>
}

/**
 * One module the file imports or re-exports.
 *
 * @category models
 */
export interface ImportAt {
  readonly line: number
  readonly specifier: string
  /** Whether the whole statement is `import type` or `export type`: then nothing of the module is loaded. */
  readonly typeOnly: boolean
}

class Read extends S.Opaque<Read, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Read", {
    uses: S.Array(
      S.Struct({
        line: S.Int,
        helper: S.String,
        from: S.String,
        literal: S.Boolean,
        owner: S.Option(S.String)
      })
    ),
    declarations: S.Array(
      S.Struct({
        name: S.String,
        line: S.Int,
        constant: S.Boolean,
        reads: S.Array(S.String)
      })
    ),
    handKeys: S.Array(S.Struct({ line: S.Int, key: S.String })),
    imports: S.Array(S.Struct({ line: S.Int, specifier: S.String, typeOnly: S.Boolean }))
  }).pipe($I.annotate("Read", { description: "Evidence from the ontology marks and imports in a parsed file" }))
) {}

class Stopped extends S.Opaque<Stopped, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Stopped", {
    line: S.Int,
    unread: Unread
  }).pipe($I.annotate("Stopped", { description: "Where and why the ontology scanner stopped" }))
) {}

const OntologyTermsRead = S.Union([Read, Stopped]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("OntologyTermsRead", { description: "The result of reading a file for the ontology terms law" })
)
type OntologyTermsRead = typeof OntologyTermsRead.Type

/**
 * Dispatches on the scanner result.
 *
 * @category combinators
 */
export const matchOntologyTermsRead = OntologyTermsRead.match

const isString = (node: Node): boolean => node.type === syntaxNodeTypes.Literal && P.isString(node["value"])
const stringOf = (node: Node): O.Option<string> =>
  node.type === syntaxNodeTypes.Literal ? O.liftPredicate(node["value"], P.isString) : O.none()

const wrappers = ["ParenthesizedExpression", "TSAsExpression", "TSSatisfiesExpression", "TSNonNullExpression"]

/** An expression without the brackets, `as`, `satisfies` and `!` around it. */
const bare = (node: Node): Node => {
  let inner = node
  for (let next = nodeAt(inner, "expression"); A.contains(wrappers, inner.type) && O.isSome(next);) {
    inner = next.value
    next = nodeAt(inner, "expression")
  }
  return inner
}

/** What a name stands for in the file, when it is a constant there. */
type Lookup = (name: string) => O.Option<Node>
const noLookup: Lookup = () => O.none()

/** Every way to join one text of each part, in order; none when a part has no text. */
const joinedNone: ReadonlyArray<string> = [""]
const joined = (parts: ReadonlyArray<ReadonlyArray<string>>): ReadonlyArray<string> =>
  A.reduce(parts, joinedNone, (so, part) =>
    A.take(
      A.flatMap(so, (head) => A.map(part, (tail) => `${head}${tail}`)),
      64
    )
  )

/**
 * Every text an expression can be read as without running it: a string, a template, a sum of texts, either side of a
 * `?:`, a constant of the file by its name, and any of them in brackets or under `as` and `satisfies`. Anything else
 * gives none.
 */
const textsOf: {
  (options: { readonly lookup?: Lookup; readonly depth?: number }): (written: Node) => ReadonlyArray<string>
  (written: Node, options: { readonly lookup?: Lookup; readonly depth?: number }): ReadonlyArray<string>
} = dual(
  2,
  (
    written: Node,
    { lookup = noLookup, depth = 0 }: { readonly lookup?: Lookup; readonly depth?: number }
  ): ReadonlyArray<string> => {
    const node = bare(written)
    const of = (key: string): ReadonlyArray<string> =>
      O.match(nodeAt(node, key), {
        onNone: () => [],
        onSome: (inner) => textsOf(inner, { lookup: lookup, depth: depth + 1 })
      })
    if (depth > 8) return []
    if (node.type === "ConditionalExpression") return [...of("consequent"), ...of("alternate")]
    if (node.type === "BinaryExpression" && node["operator"] === "+") return joined([of("left"), of("right")])
    if (node.type === syntaxNodeTypes.Identifier) {
      return textAt(node, "name").pipe(
        O.flatMap(lookup),
        O.match({
          onNone: () => [],
          onSome: (held) => textsOf(held, { lookup: lookup, depth: depth + 1 })
        })
      )
    }
    if (node.type === "TemplateLiteral") {
      const quasis = A.map(nodesAt(node, "quasis"), (quasi): ReadonlyArray<string> => {
        const value = quasi["value"]
        return P.isObject(value) && P.isString(value["cooked"]) ? [value["cooked"]] : []
      })
      const holes = A.map(nodesAt(node, "expressions"), (hole) => textsOf(hole, { lookup: lookup, depth: depth + 1 }))
      // quasi, hole, quasi, hole, …, quasi
      return joined(A.flatMap(quasis, (quasi, index) => (index < holes.length ? [quasi, holes[index] ?? []] : [quasi])))
    }
    return A.fromOption(stringOf(node))
  }
)

const markKeys: ReadonlyArray<string> = ["term", "path", "noTerm"]

/**
 * The name a property is written under: an identifier, a string, or an expression between square brackets that can
 * be read as a text, which is the same key. Where it can be read as more than one, a mark's key is the one taken.
 */
const keyOf: {
  (options: { readonly lookup?: Lookup }): (property: Node) => O.Option<string>
  (property: Node, options: { readonly lookup?: Lookup }): O.Option<string>
} = dual(2, (property: Node, { lookup = noLookup }: { readonly lookup?: Lookup }): O.Option<string> =>
  property.type !== syntaxNodeTypes.Property
    ? O.none()
    : O.flatMap(nodeAt(property, "key"), (key) => {
        if (property["computed"] !== true)
          return key.type === syntaxNodeTypes.Identifier ? textAt(key, "name") : stringOf(key)
        const texts = textsOf(key, { lookup: lookup })
        return O.orElse(
          A.findFirst(texts, (text) => A.contains(markKeys, text)),
          () => A.head(texts)
        )
      })
)

/** The name a property is written under in the literal form a helper takes: never between square brackets. */
const plainKeyOf = (property: Node): O.Option<string> =>
  property["computed"] === true ? O.none() : keyOf(property, {})

/** An object literal whose every member is a written-out key with a value `allowed` accepts. */
const isObjectOf: {
  (allowed: (key: string, value: Node) => boolean): (node: Node) => boolean
  (node: Node, allowed: (key: string, value: Node) => boolean): boolean
} = dual(
  2,
  (node: Node, allowed: (key: string, value: Node) => boolean): boolean =>
    node.type === "ObjectExpression" &&
    A.every(nodesAt(node, "properties"), (property) =>
      O.exists(
        O.all({ key: plainKeyOf(property), value: nodeAt(property, "value") }),
        ({ key, value }) => property["shorthand"] !== true && property["method"] !== true && allowed(key, value)
      )
    )
)

/** An array literal with no hole and no spread, each element accepted. */
const isArrayOf: {
  (allowed: (element: Node) => boolean): (node: Node) => boolean
  (node: Node, allowed: (element: Node) => boolean): boolean
} = dual(2, (node: Node, allowed: (element: Node) => boolean): boolean => {
  const written = node["elements"]
  return (
    node.type === "ArrayExpression" &&
    A.isArray(written) &&
    A.every(written, (element) => isNode(element) && allowed(element))
  )
})

const isTrue = (node: Node): boolean => node.type === syntaxNodeTypes.Literal && node["value"] === true

/** A step of a path: string values, `reverse: true`, and `fixed` as a list of objects of strings. */
const isStep = (node: Node): boolean =>
  isObjectOf(node, (key, value) =>
    key === "reverse"
      ? isTrue(value)
      : key === "fixed"
        ? isArrayOf(value, (entry) => isObjectOf(entry, (_, text) => isString(text)))
        : isString(value)
  )

/** Whether a helper's arguments are the literal form its position takes (report 14 section 6.7, rule 3). */
const isLiteralCall: {
  (given: ReadonlyArray<Node>): (helper: string) => boolean
  (helper: string, given: ReadonlyArray<Node>): boolean
} = dual(2, (helper: string, given: ReadonlyArray<Node>): boolean => {
  const [first, second, ...rest] = given
  if (first === undefined || A.isReadonlyArrayNonEmpty(rest)) return false
  if (helper === "aboutPath") return second === undefined && isArrayOf(first, isStep)
  if (helper === "noTerm") {
    return second === undefined ? isString(first) : O.contains(stringOf(first), "Deferred") && isString(second)
  }
  return second === undefined && isString(first)
})

/** Whether a member has the shape a helper returns: a CURIE under `term`, steps under `path`, a reason under `noTerm`. */
const isMarkShape: {
  (value: Node): (key: string) => boolean
  (key: string, value: Node): boolean
} = dual(2, (key: string, value: Node): boolean => {
  const hasKey: {
    (name: string): (object: Node) => boolean
    (object: Node, name: string): boolean
  } = dual(
    2,
    (object: Node, name: string): boolean =>
      object.type === "ObjectExpression" &&
      A.some(nodesAt(object, "properties"), (inner) => O.contains(keyOf(inner, {}), name))
  )
  if (key === "noTerm") return hasKey(value, "reason")
  if (key === "term") return O.exists(stringOf(value), Str.includes(":"))
  return (
    key === "path" &&
    value.type === "ArrayExpression" &&
    A.some(nodesAt(value, "elements"), (element) => hasKey(element, "property"))
  )
})

/**
 * How an object literal is taken for marks: as the argument of an `annotate…` call, as an argument of a class factory's
 * second call, or neither.
 */
const AnnotationMode = LiteralKit(["AnnotateCall", "FactorySecond", "None"])
type AnnotationMode = typeof AnnotationMode.Type

/** The two modes in which an argument is annotations. */
const Annotating = AnnotationMode.pick(["AnnotateCall", "FactorySecond"])
type Annotating = typeof Annotating.Type

/** Whether a member's value is the kind a mark has under that key: a string, a list, an object. A schema is none. */
const isMarkLike: {
  (value: Node): (key: string) => boolean
  (key: string, value: Node): boolean
} = dual(2, (key: string, value: Node): boolean =>
  key === "term"
    ? isString(value)
    : key === "path"
      ? value.type === "ArrayExpression"
      : value.type === "ObjectExpression"
)

/**
 * The mark keys an object literal writes by hand. In the argument of an `annotate…` call any of the three keys is
 * one. In an argument of a class factory's second call, which takes the fields and then the annotations, a key whose
 * value is the kind a mark has (a field's value is a schema, never a string, a list or an object literal). Anywhere
 * else only a member with the shape a helper returns, so a record keyed by the three names is not taken for a mark.
 */
const handKeysOf: {
  (annotation: AnnotationMode, options: { readonly lookup?: Lookup }): (object: Node) => ReadonlyArray<string>
  (object: Node, annotation: AnnotationMode, options: { readonly lookup?: Lookup }): ReadonlyArray<string>
} = dual(
  3,
  (
    object: Node,
    annotation: AnnotationMode,
    { lookup = noLookup }: { readonly lookup?: Lookup }
  ): ReadonlyArray<string> =>
    A.filterMap(
      nodesAt(object, "properties"),
      Filter.fromPredicateOption((property) =>
        O.flatMap(
          O.all({ key: keyOf(property, { lookup: lookup }), value: nodeAt(property, "value") }),
          ({ key, value }) =>
            A.contains(markKeys, key) &&
            (AnnotationMode.is.AnnotateCall(annotation) ||
              (AnnotationMode.is.FactorySecond(annotation) && isMarkLike(key, value)) ||
              isMarkShape(key, value))
              ? O.some(key)
              : O.none()
        )
      )
    )
)

/** Whether a call takes annotations by its name: `x.annotate(…)`, `S.annotateKey(…)`, `$I.annotate(…)`. */
const takesAnnotations = (callee: Node): AnnotationMode => {
  const name =
    callee.type === syntaxNodeTypes.Identifier
      ? textAt(callee, "name")
      : callee.type === "MemberExpression" && callee["computed"] !== true
        ? O.flatMap(nodeAt(callee, "property"), (property) => textAt(property, "name"))
        : O.none()
  const named =
    O.contains(name, "named") &&
    callee.type === "MemberExpression" &&
    O.exists(
      nodeAt(callee, "object"),
      (object) => object.type === syntaxNodeTypes.Identifier && O.contains(textAt(object, "name"), "$I")
    )
  return named || O.exists(name, (method) => /^annotate(?:Key|Encoded)?$/.test(method))
    ? AnnotationMode.Enum.AnnotateCall
    : AnnotationMode.Enum.None
}

/** The names one statement at the top of the module declares, each with the node that is its text. */
const declared = (
  statement: Node
): ReadonlyArray<{ readonly name: string; readonly node: Node; readonly constant: boolean }> => {
  const inner =
    statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration"
      ? O.getOrElse(nodeAt(statement, "declaration"), () => statement)
      : statement
  if (inner.type === "VariableDeclaration") {
    return A.filterMap(
      nodesAt(inner, "declarations"),
      Filter.fromPredicateOption((declarator) =>
        nodeAt(declarator, "id").pipe(
          O.flatMap((id) => (id.type === syntaxNodeTypes.Identifier ? textAt(id, "name") : O.none())),
          O.map((name) => ({ name, node: declarator, constant: inner["kind"] === "const" }))
        )
      )
    )
  }
  return nodeAt(inner, "id").pipe(
    O.flatMap((id) => textAt(id, "name")),
    O.match({
      onNone: () => [],
      onSome: (name) => [{ name, node: inner, constant: false }]
    })
  )
}

const importing = ["ImportDeclaration", "ExportNamedDeclaration", "ExportAllDeclaration", "ImportExpression"]

/**
 * What `source` says of the vocabulary's marks.
 *
 * **Example** (What source says of the vocabulary's marks)
 *
 * ```ts
 * import { readOntologyTerms } from "./ontologyTermsCode.ts"
 *
 * readOntologyTerms({ file: "a.ts", source: 'import { vocabulary } from "./Terms.vocab.ts"' })._tag // => "Read"
 * ```
 *
 * @category converting
 */
export const readOntologyTerms = (input: { readonly file: string; readonly source: string }): OntologyTermsRead => {
  const lineOf = linesOf(input.source)
  const refused = unreadable(input.source)
  if (refused !== undefined) {
    return Stopped.make({ line: lineOf(refused.at), unread: refused.unread })
  }
  const parsed = parseSync(input.file, input.source)
  const failed = parseFailure(parsed.errors)
  if (O.isSome(failed)) {
    return Stopped.make({ line: lineOf(failed.value.at), unread: failed.value.unread })
  }
  const program: unknown = parsed.program
  if (!isNode(program)) return Read.make({ uses: [], declarations: [], handKeys: [], imports: [] })

  const statements = nodesAt(program, "body")

  const nameOrString = (id: Node) => (id.type === syntaxNodeTypes.Identifier ? textAt(id, "name") : stringOf(id))

  // The names this file knows the helpers by, each with the module it comes from: `import { aboutClass as mark }`,
  // and a namespace they are read from. An import of types brings no helper.
  const importedName = (from: string) => (specifier: Node) => {
    const local = nodeAt(specifier, "local").pipe(
      O.flatMap((id) => textAt(id, "name")),
      O.filter((name) => name !== "__proto__")
    )
    if (O.isNone(local) || specifier["importKind"] === "type") return O.none()
    if (specifier.type === "ImportNamespaceSpecifier")
      return O.some({ local: local.value, from, helper: O.none<string>() })
    const helper = O.flatMap(nodeAt(specifier, "imported"), nameOrString)
    return A.some(tracked, (name) => O.contains(helper, name)) ? O.some({ local: local.value, from, helper }) : O.none()
  }
  const importedNames = A.flatMap(statements, (statement) => {
    if (statement.type !== "ImportDeclaration" || statement["importKind"] === "type") return []
    const from = O.flatMap(nodeAt(statement, "source"), stringOf)
    return O.match(from, {
      onNone: () => [],
      onSome: (module) => A.getSomes(A.map(nodesAt(statement, "specifiers"), importedName(module)))
    })
  })
  const helpers = R.fromEntries(
    Iterable.filterMap(importedNames, ({ local, from, helper }) =>
      O.isSome(helper) ? Result.succeed([local, { helper: helper.value, from }] as const) : Result.failVoid
    )
  )
  const namespaces = R.fromEntries(
    Iterable.filterMap(importedNames, ({ local, from, helper }) =>
      O.isNone(helper) ? Result.succeed([local, from] as const) : Result.failVoid
    )
  )
  // Visit in the same stack order so the last constant with a given name wins, regardless of lexical scope.
  const constantEntries = (node: Node): ReadonlyArray<readonly [string, Node]> => {
    if (node.type !== "VariableDeclaration" || node["kind"] !== "const") return []
    return A.getSomes(
      A.map(nodesAt(node, "declarations"), (declarator) => {
        const name = O.flatMap(nodeAt(declarator, "id"), (id) =>
          id.type === syntaxNodeTypes.Identifier ? textAt(id, "name") : O.none()
        )
        const init = nodeAt(declarator, "init")
        return O.isSome(name) && name.value !== "__proto__" && O.isSome(init)
          ? O.some([name.value, bare(init.value)] as const)
          : O.none()
      })
    )
  }
  const constantNodes = preorder<Node>([program], (node) => A.reverse(children(node)))
  const constants = R.fromEntries(Iterable.flatMap(constantNodes, constantEntries))
  const lookup: Lookup = (name) => R.get(constants, name)
  /** The helper an expression names, if it names one: its own name here, `Namespace.helper` or `Namespace["helper"]`. */
  const helperOf = (node: Node): O.Option<{ readonly helper: string; readonly from: string }> => {
    if (node.type === syntaxNodeTypes.Identifier) return O.flatMap(textAt(node, "name"), (name) => R.get(helpers, name))
    if (node.type !== "MemberExpression") return O.none()
    const from = nodeAt(node, "object").pipe(
      O.flatMap((object) => (object.type === syntaxNodeTypes.Identifier ? textAt(object, "name") : O.none())),
      O.flatMap((name) => R.get(namespaces, name))
    )
    const named = O.flatMap(nodeAt(node, "property"), (property) =>
      node["computed"] === true
        ? A.findFirst(textsOf(property, { lookup: lookup }), (text) => A.contains(tracked, text))
        : textAt(property, "name")
    )
    return O.flatMap(from, (module) =>
      named.pipe(
        O.filter((name) => A.contains(tracked, name)),
        O.map((helper) => ({ helper, from: module }))
      )
    )
  }

  /**
   * The mark keys an annotation is given through a name: the constant the name stands for, and each constant that
   * one spreads. Each is read as the annotation's own object would be, whatever its values are.
   */
  const keysBehind: {
    (how: Annotating, seen: ReadonlyArray<string>): (given: Node) => ReadonlyArray<string>
    (given: Node, how: Annotating, seen: ReadonlyArray<string>): ReadonlyArray<string>
  } = dual(3, (given: Node, how: Annotating, seen: ReadonlyArray<string>): ReadonlyArray<string> => {
    if (given.type !== syntaxNodeTypes.Identifier) return []
    const name = textAt(given, "name")
    if (O.isNone(name) || A.contains(seen, name.value)) return []
    const held = R.get(constants, name.value)
    if (O.isNone(held) || held.value.type !== "ObjectExpression") return []
    return [
      ...handKeysOf(held.value, how, { lookup: lookup }),
      ...A.flatMap(nodesAt(held.value, "properties"), (property) =>
        property.type === "SpreadElement"
          ? O.match(nodeAt(property, "argument"), {
              onNone: () => [],
              onSome: (inner) =>
                bare(inner).type === "ObjectExpression"
                  ? handKeysOf(bare(inner), how, { lookup: lookup })
                  : keysBehind(bare(inner), how, [...seen, name.value])
            })
          : []
      )
    ]
  })

  type Finding = Data.TaggedEnum<{
    readonly Use: { readonly value: HelperUse }
    readonly HandKey: { readonly value: { readonly line: number; readonly key: string } }
    readonly Import: { readonly value: ImportAt }
    readonly Name: { readonly value: string }
    readonly Declaration: { readonly value: Declaration }
  }>
  const Finding = Data.taggedEnum<Finding>()
  type ReadFinding = Exclude<Finding, { readonly _tag: "Declaration" }>
  type FileFinding = Exclude<Finding, { readonly _tag: "Name" }>
  const isNameFinding = Finding.$is("Name")

  // A call or spread marks its object as an annotation before the walk reaches that object.
  const named = MutableHashSet.empty<number>()
  const second = MutableHashSet.empty<number>()

  function* importsAt(node: Node): Generator<ReadFinding> {
    if (A.contains(importing, node.type)) {
      const kind = node.type === "ImportDeclaration" ? node["importKind"] : node["exportKind"]
      // A dynamic import's module is an expression: every text it can be read as is a module it may load.
      for (const specifier of O.match(nodeAt(node, "source"), {
        onNone: () => [],
        onSome: (source) => textsOf(source, { lookup: lookup })
      })) {
        yield Finding.Import({ value: { line: lineOf(node.start), specifier, typeOnly: kind === "type" } })
      }
    }
  }

  function* renamedExports({
    node,
    from,
    owner
  }: {
    readonly node: Node
    readonly from: string
    readonly owner: O.Option<string>
  }): Generator<ReadFinding> {
    for (const specifier of nodesAt(node, "specifiers")) {
      const local = O.flatMap(nodeAt(specifier, "local"), (id) =>
        id.type === syntaxNodeTypes.Identifier ? textAt(id, "name") : stringOf(id)
      )
      const exported = O.flatMap(nodeAt(specifier, "exported"), (id) =>
        id.type === syntaxNodeTypes.Identifier ? textAt(id, "name") : stringOf(id)
      )
      if (O.isSome(local) && A.contains(tracked, local.value) && !O.contains(exported, local.value)) {
        yield Finding.Use({
          value: {
            line: lineOf(specifier.start),
            helper: local.value,
            from: from,
            literal: false,
            owner
          }
        })
      }
    }
  }

  function* destructuredHelpers({
    node,
    owner
  }: {
    readonly node: Node
    readonly owner: O.Option<string>
  }): Generator<ReadFinding> {
    // `const { aboutClass: mark } = T` takes the helper out of its namespace under a name the law cannot follow.
    if (node.type !== "VariableDeclarator") return
    const pattern = O.filter(nodeAt(node, "id"), (id) => id.type === "ObjectPattern")
    const from = nodeAt(node, "init").pipe(
      O.flatMap((init) => (bare(init).type === syntaxNodeTypes.Identifier ? textAt(bare(init), "name") : O.none())),
      O.flatMap((name) => R.get(namespaces, name))
    )
    if (O.isNone(pattern) || O.isNone(from)) return
    for (const property of nodesAt(pattern.value, "properties")) {
      const key = O.filter(keyOf(property, { lookup }), (name) => A.contains(tracked, name))
      if (O.isNone(key)) continue
      yield Finding.Use({
        value: { line: lineOf(property.start), helper: key.value, from: from.value, literal: false, owner }
      })
    }
  }

  function* requiredImport(node: Node): Generator<ReadFinding> {
    if (node.type === "TSImportEqualsDeclaration") {
      const required = O.flatMap(nodeAt(node, "moduleReference"), (reference) =>
        reference.type === "TSExternalModuleReference" ? O.flatMap(nodeAt(reference, "expression"), stringOf) : O.none()
      )
      if (O.isSome(required)) {
        yield Finding.Import({
          value: { line: lineOf(node.start), specifier: required.value, typeOnly: node["importKind"] === "type" }
        })
      }
    }
  }

  const annotationsAt = (node: Node): ReadonlyArray<readonly [Annotating, Node]> =>
    node.type === "CallExpression"
      ? O.exists(nodeAt(node, "callee"), (callee) => AnnotationMode.is.AnnotateCall(takesAnnotations(callee)))
        ? A.map(nodesAt(node, "arguments"), (given) => [AnnotationMode.Enum.AnnotateCall, given] as const)
        : []
      : node.type === "ClassDeclaration" || node.type === "ClassExpression"
        ? nodeAt(node, "superClass").pipe(
            O.map(bare),
            O.match({
              onNone: () => [],
              onSome: (parent) =>
                parent.type === "CallExpression" &&
                O.exists(nodeAt(parent, "callee"), (callee) => bare(callee).type === "CallExpression")
                  ? A.map(nodesAt(parent, "arguments"), (given) => [AnnotationMode.Enum.FactorySecond, given] as const)
                  : []
            })
          )
        : []

  const annotationTargets = (how: Annotating) => (AnnotationMode.is.AnnotateCall(how) ? named : second)

  function* namedAnnotations(node: Node): Generator<ReadFinding> {
    for (const [how, written] of annotationsAt(node)) {
      const given = bare(written)
      MutableHashSet.add(annotationTargets(how), given.start)
      // An annotation given a constant by its name is given that constant's object.
      for (const key of keysBehind(given, how, [])) yield Finding.HandKey({ value: { line: lineOf(given.start), key } })
    }
  }

  const annotationModeAt = (start: number): AnnotationMode => {
    if (MutableHashSet.has(named, start)) return AnnotationMode.Enum.AnnotateCall
    return MutableHashSet.has(second, start) ? AnnotationMode.Enum.FactorySecond : AnnotationMode.Enum.None
  }

  function* spreadAnnotations({
    spread,
    how
  }: {
    readonly spread: Node
    readonly how: Annotating
  }): Generator<ReadFinding> {
    if (spread.type !== "SpreadElement") return
    const argument = O.map(nodeAt(spread, "argument"), bare)
    if (O.isNone(argument)) return
    const object = argument.value
    if (object.type === "ObjectExpression") MutableHashSet.add(annotationTargets(how), object.start)
    for (const key of keysBehind(object, how, [])) {
      yield Finding.HandKey({ value: { line: lineOf(spread.start), key } })
    }
  }

  function* objectAnnotations(node: Node): Generator<ReadFinding> {
    if (node.type !== "ObjectExpression") return
    const how = annotationModeAt(node.start)
    for (const key of handKeysOf(node, how, { lookup })) {
      yield Finding.HandKey({ value: { line: lineOf(node.start), key } })
    }
    if (AnnotationMode.is.None(how)) return
    // An annotation object includes the keys of the objects it spreads.
    for (const spread of nodesAt(node, "properties")) yield* spreadAnnotations({ spread, how })
  }

  const helperUse = ({
    node,
    owner
  }: {
    readonly node: Node
    readonly owner: O.Option<string>
  }): O.Option<ReadFinding> => {
    const called = node.type === "CallExpression"
    const helper = called ? O.flatMap(nodeAt(node, "callee"), helperOf) : helperOf(node)
    return O.map(helper, (value) =>
      Finding.Use({
        value: {
          line: lineOf(node.start),
          ...value,
          literal: called && isLiteralCall(value.helper, nodesAt(node, "arguments")),
          owner
        }
      })
    )
  }

  const visitedChildren = ({
    node,
    countsCallee
  }: {
    readonly node: Node
    readonly countsCallee: boolean
  }): ReadonlyArray<Node> => {
    const omit: ReadonlyArray<string> =
      node["computed"] === true
        ? []
        : node.type === syntaxNodeTypes.Property
          ? ["key"]
          : node.type === "MemberExpression"
            ? ["property"]
            : []
    const skipped = node.type === "CallExpression" && countsCallee ? A.append(omit, "callee") : omit
    const fields = A.filter(R.toEntries(node), ([key]) => key !== "parent" && !A.contains(skipped, key))
    return A.flatMap(fields, ([, value]) =>
      A.isArray(value) ? A.reverse(A.filter(value, isNode)) : isNode(value) ? [value] : []
    )
  }

  /** Findings under one root, in the order the AST is read. */
  function* read({ root, owner }: { readonly root: Node; readonly owner: O.Option<string> }): Generator<ReadFinding> {
    const left: Array<Node> = [root]
    for (let node = left.pop(); node !== undefined; node = left.pop()) {
      // A type's `typeof aboutClass` names the helper and hands nothing on.
      if (node.type === "TSTypeQuery") continue
      yield* importsAt(node)
      if (node.type === "ImportDeclaration") continue
      const exportedFrom =
        node.type === "ExportNamedDeclaration" ? O.flatMap(nodeAt(node, "source"), stringOf) : O.none()
      if (O.isSome(exportedFrom) && node["exportKind"] !== "type") {
        yield* renamedExports({ node, from: exportedFrom.value, owner })
        continue
      }
      yield* destructuredHelpers({ node, owner })
      if (node.type === "TSImportEqualsDeclaration") {
        yield* requiredImport(node)
        continue
      }
      const helper = helperUse({ node, owner })
      if (O.isSome(helper)) {
        yield helper.value
        if (node.type === "MemberExpression") continue
      }
      if (node.type === syntaxNodeTypes.Identifier) {
        const name = textAt(node, "name")
        if (O.isSome(name)) yield Finding.Name({ value: name.value })
      }
      yield* namedAnnotations(node)
      yield* objectAnnotations(node)
      for (const child of visitedChildren({ node, countsCallee: O.isSome(helper) })) left.push(child)
    }
  }

  function* findings(): Generator<FileFinding> {
    for (const statement of statements) {
      const declarations = declared(statement)
      if (A.isReadonlyArrayEmpty(declarations)) {
        yield* Iterable.filter(read({ root: statement, owner: O.none() }), (finding) => !isNameFinding(finding))
        continue
      }
      for (const { constant, name, node } of declarations) {
        const [reads, other] = A.partition(read({ root: node, owner: O.some(name) }), (finding) =>
          isNameFinding(finding) ? Result.succeed(finding.value) : Result.fail(finding)
        )
        yield* other
        yield Finding.Declaration({ value: { name, line: lineOf(node.start), constant, reads: A.dedupe(reads) } })
      }
    }
  }

  const all = A.fromIterable(findings())
  return Read.make({
    uses: A.map(A.filter(all, Finding.$is("Use")), (entry) => entry.value),
    declarations: A.map(A.filter(all, Finding.$is("Declaration")), (entry) => entry.value),
    handKeys: A.map(A.filter(all, Finding.$is("HandKey")), (entry) => entry.value),
    imports: A.map(A.filter(all, Finding.$is("Import")), (entry) => entry.value)
  })
}
