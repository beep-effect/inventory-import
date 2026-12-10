/**
 * What a safe fix reads of a file before it rewrites a place: every name the file declares, the one import that
 * declares a name, every place that may read a name, the comments a span holds, and an arrow written plainly. The one
 * thing not to break: a name counts as the import's only when the file declares it nowhere else, in any scope, so a
 * rewrite never reads a binding that shadows the import.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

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

/** The import declarations at the top of the file from one module, an `import type` among them only with `typesToo`. */
const declarationsFrom =
  (program: Node) =>
  (at: { readonly source: string; readonly typesToo: boolean }): ReadonlyArray<Node> =>
    A.filter(
      nodes(program["body"]),
      (statement) =>
        statement.type === "ImportDeclaration" &&
        (at.typesToo || statement["importKind"] !== "type") &&
        sourceOf(statement) === at.source
    )

/**
 * The declarations at the top of the file that import values from one module, in the order of the source; an
 * `import type` is not one.
 *
 * **Example** (Leaving a type import out)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { valueImportsFrom } from "./fixReads.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = 'import type { A } from "m"\nimport { b } from "m"\nimport { c } from "n"'
 * const program = O.getOrThrow(parsedAs({ file: "a.ts", source }).program)
 * A.map(valueImportsFrom(program)("m"), (declaration) => declaration.start) // => [27]
 * ```
 *
 * @category getters
 */
export const valueImportsFrom =
  (program: Node) =>
  (source: string): ReadonlyArray<Node> =>
    declarationsFrom(program)({ source, typesToo: false })

/** The imports at the top of the file from the module `wanted` names, of a kind it takes. */
const importsFrom =
  (program: Node) =>
  (wanted: WantedImport): ReadonlyArray<Node> =>
    declarationsFrom(program)({ source: wanted.source, typesToo: wanted.typesToo === true })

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

/**
 * A span of a file's text: from its start to the offset after its last character.
 *
 * @category models
 */
export interface Span {
  /** Where it starts. */
  readonly start: number
  /** The offset after its last character. */
  readonly end: number
}

/**
 * Whether an offset lies in a span: at its start or after, and before its end (offsets are whole numbers).
 *
 * **Example** (Reading the end of a span as outside it)
 *
 * ```ts
 * import { within } from "./fixReads.ts"
 *
 * within({ start: 2, end: 6 })(2) // => true
 * within({ start: 2, end: 6 })(6) // => false
 * ```
 *
 * @category predicates
 */
export const within =
  (span: Span) =>
  (offset: number): boolean =>
    Num.between(offset, { minimum: span.start, maximum: span.end - 1 })

/** The span of a comment the parser gave, when it has one. */
const spanOf = (comment: unknown): O.Option<Span> =>
  P.isObject(comment) && P.isNumber(comment["start"]) && P.isNumber(comment["end"])
    ? O.some({ start: comment["start"], end: comment["end"] })
    : O.none()

/**
 * The spans of the comments the parser gave for a file, each one that has a start and an end.
 *
 * **Example** (Reading the span of a line comment)
 *
 * ```ts
 * import { commentSpans } from "./fixReads.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * commentSpans(parsedAs({ file: "a.ts", source: "a // b" }).comments) // => [{ start: 2, end: 6 }]
 * ```
 *
 * @category getters
 */
export const commentSpans = (comments: ReadonlyArray<unknown>): ReadonlyArray<Span> =>
  A.getSomes(A.map(comments, spanOf))

/**
 * Whether no comment starts in a span: a rewrite of the span would lose one there.
 *
 * **Example** (Finding a comment inside a span)
 *
 * ```ts
 * import { uncommented } from "./fixReads.ts"
 *
 * uncommented([{ start: 2, end: 6 }])({ start: 0, end: 3 }) // => false
 * uncommented([{ start: 2, end: 6 }])({ start: 3, end: 9 }) // => true
 * ```
 *
 * @category predicates
 */
export const uncommented =
  (comments: ReadonlyArray<Span>) =>
  (span: Span): boolean =>
    !A.some(comments, (comment) => within(span)(comment.start))

/**
 * Whether no comment starts in `at.span` outside `at.kept`: a rewrite that writes the span anew and copies `kept`
 * whole would lose a comment there, and keeps one inside `kept`.
 *
 * **Example** (Keeping a comment inside the copied text)
 *
 * ```ts
 * import { quiet } from "./fixReads.ts"
 *
 * quiet([{ start: 4, end: 8 }])({ span: { start: 0, end: 10 }, kept: { start: 3, end: 9 } }) // => true
 * quiet([{ start: 1, end: 2 }])({ span: { start: 0, end: 10 }, kept: { start: 3, end: 9 } }) // => false
 * ```
 *
 * @category predicates
 */
export const quiet =
  (comments: ReadonlyArray<Span>) =>
  (at: { readonly span: Span; readonly kept: Span }): boolean =>
    !A.some(comments, (comment) => within(at.span)(comment.start) && !within(at.kept)(comment.start))

/** Whether an identifier is the name of a member read off an object (`x.identity`), not a name in scope. */
const memberName = (edge: Edge): boolean =>
  edge.key === "property" && edge.parent.type === "MemberExpression" && edge.parent["computed"] !== true

/** Whether an identifier is a key written out (`{ identity: 1 }`, a class member), not a name in scope. */
const writtenKey = (edge: Edge): boolean =>
  edge.key === "key" && edge.parent["computed"] !== true && edge.parent["shorthand"] !== true

/** Whether an identifier is the last part of a qualified type name (`F.identity` in a type). */
const qualifiedRight = (edge: Edge): boolean => edge.key === "right" && edge.parent.type === "TSQualifiedName"

/** Whether an identifier that may read a name in scope does not: one of the three positions above. */
const namesNoScope = (edge: Edge): boolean => memberName(edge) || writtenKey(edge) || qualifiedRight(edge)

/** Whether a JSX name is the object of a member name (`<F.Box />`), which reads that object. */
const jsxObject = (edge: Edge): boolean => edge.key === "object" && edge.parent.type === "JSXMemberExpression"

/** Whether a JSX name is an element's own name (`<Box />`, `</Box>`), which may read a name in scope. */
const jsxElementName = (edge: Edge): boolean =>
  edge.key === "name" && (edge.parent.type === "JSXOpeningElement" || edge.parent.type === "JSXClosingElement")

/** Whether a node may name a name in scope: an identifier outside the three positions above, or a JSX name that reads. */
const scopeRead = (edge: Edge): boolean =>
  edge.node.type === syntaxNodeTypes.Identifier
    ? !namesNoScope(edge)
    : edge.node.type === "JSXIdentifier" && (jsxObject(edge) || jsxElementName(edge))

/**
 * Every identifier of the file, JSX names included, that may name `name` in scope, in the order of the source: each
 * read of it, and its declarations. A member name (`x.a`), a key written out (`{ a: 1 }`) and the right of a
 * qualified type name are not.
 *
 * **When to use**
 *
 * To tell whether a rewrite leaves an import unread: every one outside the import and outside the text the rewrite
 * drops still reads it.
 *
 * **Example** (Leaving a member name and a written key out)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { readsOf } from "./fixReads.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const program = O.getOrThrow(parsedAs({ file: "a.ts", source: "const a = 1\nf(a, x.a, { a: 2 })" }).program)
 * A.map(readsOf(program)("a"), (read) => read.start) // => [6, 14]
 * ```
 *
 * @category getters
 */
export const readsOf =
  (program: Node) =>
  (name: string): ReadonlyArray<Node> =>
    A.map(
      A.filter(edgesIn(program), (edge) => nameOf(edge.node) === name && scopeRead(edge)),
      (edge) => edge.node
    )

/** The line breaks a declaration may end with, the longer first. */
const lineBreaks: ReadonlyArray<string> = ["\r\n", "\n"]

/**
 * An offset moved past the line break that follows it at once (`\r\n` or `\n`), or the offset itself: the end of a
 * statement removed with its line.
 *
 * **Example** (Taking a Windows line break whole)
 *
 * ```ts
 * import { withLineBreak } from "./fixReads.ts"
 *
 * withLineBreak("a;\r\nb")(2) // => 4
 * withLineBreak("a;b")(2) // => 2
 * ```
 *
 * @category getters
 */
export const withLineBreak =
  (source: string) =>
  (end: number): number =>
    pipe(
      A.findFirst(lineBreaks, (mark) => Str.slice(end, end + mark.length)(source) === mark),
      O.map((mark) => end + mark.length),
      O.getOrElse(() => end)
    )

/**
 * The offset where the line an offset stands on ends: before its line break (`\r\n` or `\n`), or the end of the text.
 *
 * **Example** (Stopping before a Windows line break)
 *
 * ```ts
 * import { lineEnd } from "./fixReads.ts"
 *
 * lineEnd("a; // b\r\nc")(2) // => 7
 * lineEnd("a;")(1) // => 2
 * ```
 *
 * @category getters
 */
export const lineEnd =
  (source: string) =>
  (offset: number): number => {
    const end = O.getOrElse(Str.indexOf("\n", offset)(source), () => source.length)
    return Str.slice(end - 1, end)(source) === "\r" ? end - 1 : end
  }
