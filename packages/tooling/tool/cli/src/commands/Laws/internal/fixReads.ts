/**
 * What a safe fix reads of a file before it rewrites a place: every name the file declares, the one import that
 * declares a name, and an arrow written plainly. The one thing not to break: a name counts as the import's only when
 * the file declares it nowhere else, in any scope, so a rewrite never reads a binding that shadows the import.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import type { Node } from "./tryCode.ts"
import { child, isNode, nameOf, nodes, preorder, sourceOf, specifierName, syntaxNodeTypes } from "./tryCode.ts"

/**
 * A node, the field of its parent it sits in, and that parent.
 *
 * @category models
 */
export interface Edge {
  /** The node the field is on. */
  readonly parent: Node
  /** The field of `parent` that holds `node`. */
  readonly key: string
  /** The node itself. */
  readonly node: Node
}

/**
 * What one name must be for a rewrite that reads it: imported from `source` as `kind`, and declared nowhere else.
 *
 * **Details**
 *
 * `kind` is the specifier's type: `ImportNamespaceSpecifier` for `import * as O`, `ImportSpecifier` for
 * `import { identity }`, never renamed. `typesToo` lets an `import type` declaration count, for a name read only in
 * types; without it only an import of a value does.
 *
 * @category models
 */
export interface WantedImport {
  /** The name the file reads. */
  readonly name: string
  /** The module it must be imported from. */
  readonly source: string
  /** The type of the specifier that must import it. */
  readonly kind: string
  /** Whether an `import type` declaration counts too: the name is read only in types. */
  readonly typesToo?: boolean
}

/**
 * The import that declares a name: the name, its declaration and its specifier.
 *
 * @category models
 */
export interface ImportUse {
  /** The name it declares. */
  readonly name: string
  /** The `import` statement. */
  readonly declaration: Node
  /** The specifier in it that declares the name. */
  readonly specifier: Node
}

/** The fields of a declaration that declare a name, by the declaration's type: a value, a parameter or a type. */
const declaringFields: Readonly<Record<string, ReadonlyArray<string>>> = {
  VariableDeclarator: ["id"],
  FunctionDeclaration: ["id", "params"],
  FunctionExpression: ["id", "params"],
  ArrowFunctionExpression: ["params"],
  TSDeclareFunction: ["id", "params"],
  TSEmptyBodyFunctionExpression: ["params"],
  ClassDeclaration: ["id"],
  ClassExpression: ["id"],
  CatchClause: ["param"],
  ImportSpecifier: ["local"],
  ImportDefaultSpecifier: ["local"],
  ImportNamespaceSpecifier: ["local"],
  TSImportEqualsDeclaration: ["id"],
  TSEnumDeclaration: ["id"],
  TSModuleDeclaration: ["id"],
  TSTypeAliasDeclaration: ["id"],
  TSInterfaceDeclaration: ["id"],
  TSTypeParameter: ["name"]
}

/** The fields of a pattern that declare a name; a default's value is read, never declared. */
const patternFields: Readonly<Record<string, ReadonlyArray<string>>> = {
  ObjectPattern: ["properties"],
  ArrayPattern: ["elements"],
  Property: ["value"],
  AssignmentPattern: ["left"],
  RestElement: ["argument"],
  TSParameterProperty: ["parameter"]
}

/** The nodes under the fields `table` names for a node's type: a list's nodes, or the one node a field holds. */
const fieldNodes =
  (table: Readonly<Record<string, ReadonlyArray<string>>>) =>
  (node: Node): ReadonlyArray<Node> =>
    A.flatMap(
      O.getOrElse(R.get(table, node.type), () => A.empty<string>()),
      (field) => A.appendAll(nodes(node[field]), O.toArray(child(node, field)))
    )

/** The identifiers a pattern declares: the identifier itself, or each one inside a destructuring, a default or a rest. */
const declaredBy = (pattern: Node): ReadonlyArray<Node> =>
  A.filter(
    A.fromIterable(preorder([pattern], fieldNodes(patternFields))),
    (node) => node.type === syntaxNodeTypes.Identifier
  )

/** Every node of a node's fields, with the field and the node, its parent left out. */
const edgesOf = (parent: Node): ReadonlyArray<Edge> =>
  A.flatMap(R.toEntries(parent), ([key, value]) =>
    key === "parent"
      ? A.empty()
      : A.map(A.appendAll(nodes(value), O.toArray(O.liftPredicate(value, isNode))), (node) => ({ parent, key, node }))
  )

/**
 * Every node under `program` with its parent and the field it sits in, in the order of the source.
 *
 * **Example** (Reading the field an identifier sits in)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { edgesIn } from "./fixReads.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const program = O.getOrThrow(parsedAs({ file: "a.ts", source: "a.b" }).program)
 * A.map(
 *   A.filter(edgesIn(program), (edge) => edge.node.type === "Identifier"),
 *   (edge) => edge.key
 * ) // => ["object", "property"]
 * ```
 *
 * @category getters
 */
export const edgesIn = (program: Node): ReadonlyArray<Edge> =>
  A.fromIterable(preorder(edgesOf(program), (edge: Edge) => edgesOf(edge.node)))

/**
 * Every identifier the file declares a name with, anywhere in it: a variable, a parameter, a function, a class, a
 * type, an import.
 *
 * **Example** (Counting a parameter that shadows an import)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { declaredIn } from "./fixReads.ts"
 * import { nameOf, parsedAs } from "./tryCode.ts"
 *
 * const source = 'import * as O from "effect/Option"\nconst f = ({ O }) => O'
 * const program = O.getOrThrow(parsedAs({ file: "a.ts", source }).program)
 * A.map(declaredIn(program), nameOf) // => ["O", "f", "O"]
 * ```
 *
 * @category getters
 */
export const declaredIn = (program: Node): ReadonlyArray<Node> =>
  A.flatMap(edgesIn(program), (edge) => A.flatMap(fieldNodes(declaringFields)(edge.node), declaredBy))

/** Whether a declaration's kind is one `wanted` takes: a value import, or with `typesToo` an `import type` as well. */
const kindTaken =
  (wanted: WantedImport) =>
  (declaration: Node): boolean =>
    wanted.typesToo === true || declaration["importKind"] !== "type"

/** The imports at the top of the file from the module `wanted` names, of a kind it takes. */
const importsFrom =
  (program: Node) =>
  (wanted: WantedImport): ReadonlyArray<Node> =>
    A.filter(
      nodes(program["body"]),
      (statement) =>
        statement.type === "ImportDeclaration" && kindTaken(wanted)(statement) && sourceOf(statement) === wanted.source
    )

/** Whether a specifier imports a value as `wanted` asks: of its kind, under its name, never renamed. */
const importsAsWanted =
  (wanted: WantedImport) =>
  (specifier: Node): boolean =>
    specifier.type === wanted.kind &&
    specifier["importKind"] !== "type" &&
    O.exists(child(specifier, "local"), (local) => nameOf(local) === wanted.name) &&
    (specifier.type !== "ImportSpecifier" || specifierName(child(specifier, "imported")) === wanted.name)

/**
 * The import that declares `wanted.name`, when it is the one declaration of that name in the whole file and imports
 * a value from `wanted.source` as `wanted.kind`; none for a name declared again anywhere, in any scope.
 *
 * **Details**
 *
 * `file.declared` is `declaredIn(file.program)`, read once by a caller that asks about several names. With
 * `wanted.typesToo`, an `import type` declaration counts as well as an import of a value.
 *
 * **Example** (Leaving a name a parameter shadows)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { declaredIn, importOf } from "./fixReads.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const wanted = { name: "Effect", source: "effect/Effect", kind: "ImportNamespaceSpecifier" }
 * const read = (source: string) => {
 *   const program = O.getOrThrow(parsedAs({ file: "a.ts", source }).program)
 *   return O.isSome(importOf({ program, declared: declaredIn(program) })(wanted))
 * }
 * read('import * as Effect from "effect/Effect"\nEffect.void') // => true
 * read('import * as Effect from "effect/Effect"\nconst f = (Effect: number) => Effect') // => false
 * ```
 *
 * @category getters
 */
export const importOf =
  (file: { readonly program: Node; readonly declared: ReadonlyArray<Node> }) =>
  (wanted: WantedImport): O.Option<ImportUse> =>
    A.length(A.filter(file.declared, (declared) => nameOf(declared) === wanted.name)) === 1
      ? pipe(
          importsFrom(file.program)(wanted),
          A.flatMap((declaration) =>
            A.map(A.filter(nodes(declaration["specifiers"]), importsAsWanted(wanted)), (specifier) => ({
              name: wanted.name,
              declaration,
              specifier
            }))
          ),
          A.head
        )
      : O.none()

/** Whether every parameter of an arrow is a bare name: no type written on it, and not optional. */
const bareParameters = (arrow: Node): boolean =>
  A.every(nodes(arrow["params"]), (param) => !isNode(param["typeAnnotation"]) && param["optional"] !== true)

/**
 * Whether an arrow is written plainly: not async, with no type parameter, no return type and no type or `?` on a
 * parameter, so a rewrite that drops the arrow loses no type.
 *
 * **Example** (Telling a typed arrow from a plain one)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { plainArrow } from "./fixReads.ts"
 * import { child, nodes, parsedAs } from "./tryCode.ts"
 *
 * const arrowOf = (source: string) => {
 *   const program = O.getOrThrow(parsedAs({ file: "a.ts", source }).program)
 *   return O.getOrThrow(child(nodes(program["body"])[0]!, "expression"))
 * }
 * plainArrow(arrowOf("(a) => a")) // => true
 * plainArrow(arrowOf("(a: number) => a")) // => false
 * ```
 *
 * @category predicates
 */
export const plainArrow = (arrow: Node): boolean =>
  arrow["async"] !== true && !isNode(arrow["typeParameters"]) && !isNode(arrow["returnType"]) && bareParameters(arrow)
