/**
 * The Effect imports of one source file, read from its syntax tree: what is wrong with them, and the file written the
 * house way. The tree is the parser's plain data, read here as records of unknown values.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"

import { ImportFault, RepairLeft } from "../EffectImports.schema.ts"
import type { Hit, Installed } from "./effectImportsJudge.ts"
import {
  BoundName,
  ModuleShape,
  canonicalOf,
  importLine,
  isEffect,
  isFunctionExport,
  judge,
  judgeText,
  namedRoots,
  repairText,
  shapeOf
} from "./effectImportsJudge.ts"
import type { Node } from "./tryCode.ts"
import { child, children, isNode, nameOf, nodes, syntaxNodeTypes, stringField as text, typeIs } from "./tryCode.ts"

/**
 * Every node under one, each with its parent, the node first.
 *
 * @category getters
 */
export function* walkEntries(root: Node): IterableIterator<{ readonly node: Node; readonly parent: O.Option<Node> }> {
  type Entry = { readonly node: Node; readonly parent: O.Option<Node> }
  const pending: Array<Entry> = [{ node: root, parent: O.none() }]
  for (let entry = pending.pop(); entry !== undefined; entry = pending.pop()) {
    yield entry
    const parent = O.some(entry.node)
    for (const node of A.reverse(children(entry.node))) pending.push({ node, parent })
  }
}

/**
 * The specifier an import, a re-export or a dynamic import names, when it is a string.
 *
 * @category getters
 */
export const sourceOf = (node: Node): O.Option<string> =>
  O.flatMap(child(node, "source"), (source) => text(source, "value"))
/**
 * The name an import specifier binds.
 *
 * @category getters
 */
export const localOf = (specifier: Node): string =>
  child(specifier, "local").pipe(
    O.map(nameOf),
    O.getOrElse(() => "")
  )

/**
 * What one import declaration binds.
 *
 * @category getters
 */
export const specifiersOf = (declaration: Node): ReadonlyArray<BoundName> =>
  A.map(nodes(declaration["specifiers"]), (specifier): BoundName => {
    const type = declaration["importKind"] === "type" || specifier["importKind"] === "type"
    const local = localOf(specifier)
    if (specifier.type === "ImportNamespaceSpecifier") return BoundName.cases.Namespace.make({ local, type })
    if (specifier.type === "ImportDefaultSpecifier") return BoundName.cases.Default.make({ local, type })
    const imported = O.flatMap(child(specifier, "imported"), (node) =>
      O.orElse(text(node, "name"), () => text(node, "value"))
    )
    return BoundName.cases.Named.make({ imported: O.getOrElse(imported, () => ""), local, type })
  })

/** The names a file's top level binds, other than through its Effect imports. */
const boundNames = (program: Node): ReadonlyArray<string> => {
  const declared = (node: O.Option<Node>): ReadonlyArray<string> =>
    O.match(node, {
      onNone: () => [],
      onSome: (found) => {
        if (found.type === "VariableDeclaration") {
          return A.flatMap(nodes(found["declarations"]), (declarator) =>
            O.match(child(declarator, "id"), {
              onNone: () => A.empty<string>(),
              onSome: (id) => (id.type === syntaxNodeTypes.Identifier ? [nameOf(id)] : [])
            })
          )
        }
        return O.match(child(found, "id"), {
          onNone: () => A.empty<string>(),
          onSome: (id) => (id.type === syntaxNodeTypes.Identifier ? [nameOf(id)] : [])
        })
      }
    })
  return A.flatMap(nodes(program["body"]), (node) => {
    if (node.type === "ImportDeclaration") {
      return O.exists(sourceOf(node), isEffect) ? [] : A.map(nodes(node["specifiers"]), localOf)
    }
    if (typeIs(node, ["ExportNamedDeclaration", "ExportDefaultDeclaration"]))
      return declared(child(node, "declaration"))
    return declared(O.some(node))
  })
}

/** The program and the comments of one file. */
const parse: typeof parseFile = dual(
  2,
  (
    path: string,
    source: string
  ): { readonly program: O.Option<Node>; readonly comments: ReturnType<typeof parseSync>["comments"] } => {
    const parsed = parseSync(path, source)
    return { program: O.liftPredicate<unknown, Node>(parsed.program, isNode), comments: parsed.comments }
  }
)

/**
 * What is wrong with the Effect imports of one source file, and with the examples in its comments.
 *
 * @category converting
 */
export const judgeCode =
  (installed: Installed) =>
  (path: string, source: string): ReadonlyArray<Hit> => {
    const parsed = parse(path, source)
    if (O.isNone(parsed.program)) return []
    const program = parsed.program.value
    const body = nodes(program["body"])
    const bound = boundNames(program)
    const shape = shapeOf(installed)
    const fromBody = A.flatMap(body, (node): ReadonlyArray<Hit> => {
      const from = sourceOf(node)
      if (O.isNone(from) || !isEffect(from.value)) return []
      if (node.type === "ImportDeclaration") {
        // A name is taken when something other than an Effect import of this same module binds it.
        const others = A.flatMap(body, (other) =>
          other.type === "ImportDeclaration" &&
          O.exists(sourceOf(other), (otherSource) => isEffect(otherSource) && otherSource !== from.value)
            ? A.map(nodes(other["specifiers"]), localOf)
            : []
        )
        const taken = (name: string) => A.contains(bound, name) || A.contains(others, name)
        return A.map(judge(installed)(from.value, specifiersOf(node), taken), (fault) => ({
          offset: node.start,
          fault,
          inComment: false
        }))
      }
      return !ModuleShape.is.Leaf(shape(from.value))
        ? [{ offset: node.start, fault: ImportFault.cases.ReExport.make({ source: from.value }), inComment: false }]
        : []
    })
    const dynamic = A.fromIterable(
      Iterable.flatMap(walkEntries(program), ({ node }): ReadonlyArray<Hit> => {
        if (node.type !== "ImportExpression") return []
        const literal = O.filter(child(node, "source"), (inner) => inner.type === syntaxNodeTypes.Literal)
        const from = O.flatMap(literal, (inner) => text(inner, "value"))
        return O.isSome(from) &&
          isEffect(from.value) &&
          !ModuleShape.is.Leaf(shape(from.value)) &&
          !A.contains(namedRoots, from.value)
          ? [
              {
                offset: node.start,
                fault: ImportFault.cases.DynamicImport.make({ source: from.value }),
                inComment: false
              }
            ]
          : []
      })
    )
    const inComments = A.flatMap(parsed.comments, (comment) =>
      A.map(judgeText(installed)(comment.value), (hit) => ({
        offset: comment.start + hit.offset,
        fault: hit.fault,
        inComment: true
      }))
    )
    return A.flatten([fromBody, dynamic, inComments])
  }

const is: {
  (key: string, node: Node): (parent: Node) => boolean
  (parent: Node, key: string, node: Node): boolean
} = dual(3, (parent: Node, key: string, node: Node): boolean => parent[key] === node)

/** An identifier with the node that holds it. */
interface Placed {
  readonly node: Node
  readonly parent: Node
}

/** Where an identifier is a property's name, not a reference to a binding: one rule a kind of position. */
const nameRules: ReadonlyArray<(placed: Placed) => boolean> = [
  ({ node, parent }) =>
    parent.type === "MemberExpression" && is(parent, "property", node) && parent["computed"] !== true,
  ({ node, parent }) => parent.type === "TSQualifiedName" && is(parent, "right", node),
  ({ node, parent }) => parent.type === "JSXMemberExpression" && is(parent, "property", node),
  ({ node, parent }) => parent.type === "JSXAttribute" && is(parent, "name", node),
  ({ node, parent }) =>
    typeIs(parent, [
      "Property",
      "MethodDefinition",
      "PropertyDefinition",
      "AccessorProperty",
      "TSPropertySignature",
      "TSMethodSignature",
      "TSEnumMember"
    ]) &&
    is(parent, "key", node) &&
    parent["computed"] !== true &&
    parent["shorthand"] !== true,
  ({ node, parent }) =>
    typeIs(parent, ["LabeledStatement", "BreakStatement", "ContinueStatement"]) && is(parent, "label", node),
  ({ parent }) => typeIs(parent, ["ImportSpecifier", "ImportNamespaceSpecifier", "ImportDefaultSpecifier"]),
  ({ node, parent }) => parent.type === "TSModuleDeclaration" && is(parent, "id", node)
]

/** Positions where an identifier is a property's name, not a reference to a binding. */
const isName: typeof isPropertyName = dual(2, (node: Node, parent: Node): boolean =>
  A.some(nameRules, (rule) => rule({ node, parent }))
)

/** Where an identifier declares a new binding: one rule a kind of position. */
const declarationRules: ReadonlyArray<(placed: Placed) => boolean> = [
  ({ node, parent }) => parent.type === "VariableDeclarator" && is(parent, "id", node),
  ({ node, parent }) =>
    typeIs(parent, [
      "FunctionDeclaration",
      "FunctionExpression",
      "ClassDeclaration",
      "ClassExpression",
      "TSTypeAliasDeclaration",
      "TSInterfaceDeclaration",
      "TSEnumDeclaration"
    ]) && is(parent, "id", node),
  ({ node, parent }) => parent.type === "TSTypeParameter" && is(parent, "name", node),
  ({ node, parent }) =>
    typeIs(parent, ["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"]) &&
    A.contains(nodes(parent["params"]), node),
  ({ node, parent }) => parent.type === "CatchClause" && is(parent, "param", node),
  ({ parent }) => parent.type === "ArrayPattern" || parent.type === "RestElement",
  ({ node, parent }) => parent.type === "AssignmentPattern" && is(parent, "left", node)
]

/** Positions where an identifier declares a new binding, which would shadow an import of the same name. */
const declares: typeof isDeclaration = dual(2, (node: Node, parent: Node): boolean =>
  A.some(declarationRules, (rule) => rule({ node, parent }))
)

/**
 * What one name of a planned import becomes: a whole module under a name, or a flat function picked by its name from
 * `effect/Function`.
 */
type Use = Data.TaggedEnum<{
  readonly Module: { readonly path: string; readonly local: string; readonly type: boolean }
  readonly Function: { readonly imported: string; readonly local: string }
}>
const Use = Data.taggedEnum<Use>()
interface Plan {
  readonly declaration: Node
  readonly uses: ReadonlyArray<Use>
}
interface Module {
  readonly path: string
  readonly locals: ReadonlyArray<string>
  readonly type: boolean
  readonly first: Node
}
interface Edit {
  readonly start: number
  readonly end: number
  readonly replacement: string
}

/** Edits from the end of the text back, so each keeps the offsets of the ones before it. */
const latestFirst = Order.mapInput(Order.flip(Order.Number), (edit: { readonly start: number }) => edit.start)

/**
 * One file written the house way: every barrel import split into its modules, every namespace given its name, and
 * the identifiers that follow from a changed name renamed with it. Returns the new text, and what it had to leave.
 *
 * @category converting
 */
export const repairCode =
  (installed: Installed) =>
  (path: string, source: string): { readonly text: string; readonly left: ReadonlyArray<RepairLeft> } => {
    const parsed = parse(path, source)
    if (O.isNone(parsed.program)) return { text: source, left: [] }
    const program = parsed.program.value
    const bound = boundNames(program)
    const shape = shapeOf(installed)
    const declarations = A.filter(
      nodes(program["body"]),
      (node) => node.type === "ImportDeclaration" && O.exists(sourceOf(node), isEffect)
    )
    // What each declaration becomes; one that cannot be planned whole is judged, and left for a person.
    const plans = A.flatMap(declarations, (declaration): ReadonlyArray<Plan> => {
      const from = O.getOrElse(sourceOf(declaration), () => "")
      const specifiers = specifiersOf(declaration)
      return ModuleShape.match(shape(from), {
        Leaf: (): ReadonlyArray<Plan> => {
          const only = specifiers[0]
          return specifiers.length === 1 && only !== undefined && BoundName.guards.Namespace(only)
            ? [{ declaration, uses: [Use.Module({ path: from, local: only.local, type: only.type })] }]
            : []
        },
        Barrel: (): ReadonlyArray<Plan> => {
          if (A.contains(namedRoots, from) || !A.isReadonlyArrayNonEmpty(specifiers)) return []
          const uses = A.map(specifiers, (specifier): O.Option<Use> => {
            if (!BoundName.guards.Named(specifier)) return O.none()
            const leaf = `${from}/${specifier.imported}`
            if (ModuleShape.is.Leaf(shape(leaf)))
              return O.some(Use.Module({ path: leaf, local: specifier.local, type: specifier.type }))
            if (from === "effect" && isFunctionExport(installed)(specifier.imported)) {
              return O.some(Use.Function({ imported: specifier.imported, local: specifier.local }))
            }
            return O.none()
          })
          return A.every(uses, O.isSome) ? [{ declaration, uses: A.getSomes(uses) }] : []
        },
        Missing: (): ReadonlyArray<Plan> => []
      })
    })
    // Module paths are non-index keys, so the groups retain their first occurrence.
    const moduleUses = A.flatMap(plans, ({ uses, declaration }) =>
      A.map(A.filter(uses, Use.$is("Module")), (use) => ({ use, declaration }))
    )
    const modules = R.values(
      R.map(
        A.groupBy(moduleUses, ({ use }) => use.path),
        (entries, path): Module => ({
          path,
          locals: A.map(entries, ({ use }) => use.local),
          type: A.every(entries, ({ use }) => use.type),
          first: entries[0].declaration
        })
      )
    )
    const named = A.map(modules, (entry) => {
      const names = canonicalOf(entry.path)
      const others = A.flatMap(modules, (other) => (other.path === entry.path ? [] : other.locals))
      const kept = A.findFirst(names, (name) => A.contains(entry.locals, name))
      const free = A.findFirst(names, (name) => !A.contains(bound, name) && !A.contains(others, name))
      const final = kept.pipe(
        O.orElse(() => free),
        O.getOrElse(() => entry.locals[0] ?? "")
      )
      return { ...entry, final }
    })
    const renames = R.fromEntries(
      A.flatMap(named, (entry) =>
        A.flatMap(entry.locals, (local) => (local !== entry.final ? [[local, entry.final] as const] : []))
      )
    )
    // A module's name must not collide with another module's in the same file.
    const finals = A.map(named, (entry) => entry.final)
    if (A.dedupe(finals).length !== finals.length) {
      return { text: source, left: [RepairLeft.cases.SharedName.make({})] }
    }
    const modulesByPath = R.fromIterableBy(named, (entry) => entry.path)

    const importEdits = A.flatMap(plans, ({ declaration, uses }): ReadonlyArray<Edit> => {
      const original = Str.slice(declaration.start, declaration.end)(source)
      const semicolon = Str.endsWith(";")(Str.trimEnd(original)) ? ";" : ""
      const paths = A.dedupe(A.map(A.filter(uses, Use.$is("Module")), (use) => use.path))
      const namespaces = A.flatMap(paths, (path) => {
        const entry = R.get(modulesByPath, path)
        return O.isSome(entry) && entry.value.first === declaration
          ? [importLine({ local: entry.value.final, source: path, type: entry.value.type }) + semicolon]
          : []
      })
      const flat = A.filter(uses, Use.$is("Function"))
      const functions = A.isReadonlyArrayNonEmpty(flat)
        ? [
            `import { ${A.join(
              A.map(flat, (use) => (use.local === use.imported ? use.imported : `${use.imported} as ${use.local}`)),
              ", "
            )} } from "effect/Function"${semicolon}`
          ]
        : []
      const replacement = A.join(A.appendAll(namespaces, functions), "\n")
      if (replacement === original) return []
      if (Str.isEmpty(replacement)) {
        // The module is already imported above: drop this line with its line break.
        const end = source[declaration.end] === "\n" ? declaration.end + 1 : declaration.end
        return [{ start: declaration.start, end, replacement: "" }]
      }
      return [{ start: declaration.start, end: declaration.end, replacement }]
    })

    const renamed = R.keys(renames)
    const uses = A.isReadonlyArrayEmpty(renamed)
      ? []
      : Iterable.filter(walkEntries(program), ({ node, parent }) => {
          if (!typeIs(node, ["Identifier", "JSXIdentifier"]) || !A.contains(renamed, nameOf(node))) return false
          return !O.exists(
            parent,
            (above) =>
              typeIs(above, [
                "ImportDeclaration",
                "ImportSpecifier",
                "ImportNamespaceSpecifier",
                "ImportDefaultSpecifier"
              ]) || isName(node, above)
          )
        })
    const [shadowing, references] = A.partition(uses, (entry) =>
      O.exists(entry.parent, (above) => declares(entry.node, above) || above.type === "ExportSpecifier")
        ? Result.succeed(nameOf(entry.node))
        : Result.fail(entry)
    )
    const shadowed = A.dedupe(shadowing)
    const shadowedNames = HashSet.fromIterable(shadowed)
    const referenceEdits = A.flatMap(references, ({ node, parent }): ReadonlyArray<Edit> => {
      const name = nameOf(node)
      if (HashSet.has(shadowedNames, name)) return []
      const next = renames[name] ?? name
      const shorthand = O.exists(
        parent,
        (above) => above.type === syntaxNodeTypes.Property && above["shorthand"] === true
      )
      return [{ start: node.start, end: node.end, replacement: shorthand ? `${name}: ${next}` : next }]
    })
    const left = A.map(shadowed, (name): RepairLeft =>
      RepairLeft.cases.DeclaredAgain.make({ name, to: renames[name] ?? name })
    )
    // Examples in comments follow the names of the file they sit in.
    const commentEdits = A.isReadonlyArrayNonEmpty(renamed)
      ? A.flatMap(parsed.comments, (comment): ReadonlyArray<Edit> => {
          const before = Str.slice(comment.start, comment.end)(source)
          const pattern = new RegExp(`(?<![\\w.$])(${A.join(renamed, "|")})\\.(?=[A-Za-z_$])`, "g")
          const after = A.reduce(A.reverse(A.fromIterable(Str.matchAll(pattern)(before))), before, (so, match) => {
            const name = match[1] ?? ""
            const at = match.index ?? 0
            return `${Str.slice(0, at)(so)}${renames[name] ?? name}.${Str.slice(at + match[0].length)(so)}`
          })
          return after !== before ? [{ start: comment.start, end: comment.end, replacement: after }] : []
        })
      : []

    // A reference inside a comment that was rewritten whole cannot happen; overlapping edits would be a bug.
    const applied = editedText(source, A.flatten([importEdits, referenceEdits, commentEdits]))
    if (O.isNone(applied)) return { text: source, left: [RepairLeft.cases.Overlap.make({})] }
    const edited = applied.value
    // Import statements inside comments.
    const again = parse(path, edited)
    const next = A.reduce(A.sort(again.comments, latestFirst), edited, (so, comment) => {
      const before = Str.slice(comment.start, comment.end)(so)
      const after = repairText(installed)(before)
      return after !== before ? Str.slice(0, comment.start)(so) + after + Str.slice(comment.end)(so) : so
    })
    return { text: next, left }
  }

/**
 * The node under one key, as a function of the node or of the key.
 *
 * @category getters
 */
export const childOf: {
  /**
   * Data-last. Ignoring a scalar property when looking for a child node.
   *
   * **Example** (Ignoring a scalar property when looking for a child node)
   *
   * ```ts
   * import { childOf } from "./effectImportsCode.ts"
   * import * as O from "effect/Option"
   *
   * const name = { type: "Identifier", name: "sku", start: 0, end: 3 }
   *
   * O.isNone(childOf("name")(name)) // => true
   * ```
   */
  (key: string): (node: Node) => O.Option<Node>
  /**
   * Data-first. Reading the callee of a call expression.
   *
   * **Example** (Reading the callee of a call expression)
   *
   * ```ts
   * import { childOf } from "./effectImportsCode.ts"
   * import * as O from "effect/Option"
   *
   * const name = { type: "Identifier", name: "sku", start: 0, end: 3 }
   * const call = { type: "CallExpression", start: 0, end: 5, callee: name, arguments: [] }
   *
   * O.map(childOf(call, "callee"), (node) => node.type) // => O.some("Identifier")
   * ```
   */
  (node: Node, key: string): O.Option<Node>
} = dual(2, child)

/**
 * Every node under one, each with its parent, the node first.
 *
 * @category getters
 */
export const walkTree: {
  /**
   * Data-last. Recording the parent of each visited node.
   *
   * **Example** (Recording the parent of each visited node)
   *
   * ```ts
   * import { walkTree } from "./effectImportsCode.ts"
   * import * as O from "effect/Option"
   *
   * const sku = { type: "Identifier", name: "sku", start: 0, end: 3 }
   * const field = { type: "MemberExpression", start: 0, end: 9, property: sku, computed: false }
   *
   * const parents: string[] = []
   * walkTree(O.none(), (_node, parent) => parents.push(O.match(parent, { onNone: () => "root", onSome: (p) => p.type })))(field)
   * parents // => ["root", "MemberExpression"]
   * ```
   */
  (parent: O.Option<Node>, visit: (node: Node, parent: O.Option<Node>) => void): (node: Node) => void
  /**
   * Data-first. Visiting the expression before its property.
   *
   * **Example** (Visiting the expression before its property)
   *
   * ```ts
   * import { walkTree } from "./effectImportsCode.ts"
   * import * as O from "effect/Option"
   *
   * const sku = { type: "Identifier", name: "sku", start: 0, end: 3 }
   * const field = { type: "MemberExpression", start: 0, end: 9, property: sku, computed: false }
   *
   * const seen: string[] = []
   * walkTree(field, O.none(), (node) => seen.push(node.type))
   * seen // => ["MemberExpression", "Identifier"]
   * ```
   */
  (node: Node, parent: O.Option<Node>, visit: (node: Node, parent: O.Option<Node>) => void): void
} = dual(3, (root: Node, parent: O.Option<Node>, visit: (node: Node, parent: O.Option<Node>) => void): void => {
  for (const entry of walkEntries(root))
    visit(
      entry.node,
      O.orElse(entry.parent, () => parent)
    )
})

/**
 * The program and the comments of one file.
 *
 * @category converting
 */
export const parseFile: {
  /**
   * Data-last. Keeping comments with the parsed file.
   *
   * **Example** (Keeping comments with the parsed file)
   *
   * ```ts
   * import { parseFile } from "./effectImportsCode.ts"
   *
   * parseFile("// Stock count\nconst count = 2")("stock.ts").comments.length // => 1
   * ```
   */
  (
    source: string
  ): (path: string) => { readonly program: O.Option<Node>; readonly comments: ReturnType<typeof parseSync>["comments"] }
  /**
   * Data-first. Returning a program for an empty file.
   *
   * **Example** (Returning a program for an empty file)
   *
   * ```ts
   * import { parseFile } from "./effectImportsCode.ts"
   * import * as O from "effect/Option"
   *
   * O.map(parseFile("stock.ts", "").program, (node) => node.type) // => O.some("Program")
   * ```
   */
  (
    path: string,
    source: string
  ): { readonly program: O.Option<Node>; readonly comments: ReturnType<typeof parseSync>["comments"] }
} = parse

/**
 * Whether an identifier is a property's name at its place, not a reference to a binding.
 *
 * @category predicates
 */
export const isPropertyName: {
  /**
   * Data-last. Treating a computed key as a reference.
   *
   * **Example** (Treating a computed key as a reference)
   *
   * ```ts
   * import { isPropertyName } from "./effectImportsCode.ts"
   *
   * const sku = { type: "Identifier", name: "sku", start: 0, end: 3 }
   * const field = { type: "MemberExpression", start: 0, end: 9, property: sku, computed: false }
   *
   * isPropertyName({ ...field, computed: true })(sku) // => false
   * ```
   */
  (parent: Node): (node: Node) => boolean
  /**
   * Data-first. Recognizing the literal property in a member expression.
   *
   * **Example** (Recognizing the literal property in a member expression)
   *
   * ```ts
   * import { isPropertyName } from "./effectImportsCode.ts"
   *
   * const sku = { type: "Identifier", name: "sku", start: 0, end: 3 }
   * const field = { type: "MemberExpression", start: 0, end: 9, property: sku, computed: false }
   *
   * isPropertyName(sku, field) // => true
   * ```
   */
  (node: Node, parent: Node): boolean
} = isName

/**
 * Whether an identifier declares a new binding at its place, which would shadow an import of the same name.
 *
 * @category predicates
 */
export const isDeclaration: {
  /**
   * Data-last. Distinguishing the initializer from the binding.
   *
   * **Example** (Distinguishing the initializer from the binding)
   *
   * ```ts
   * import { isDeclaration } from "./effectImportsCode.ts"
   *
   * const sku = { type: "Identifier", name: "sku", start: 0, end: 3 }
   * const binding = { type: "VariableDeclarator", start: 0, end: 7, id: sku }
   *
   * const value = { ...sku, name: "quantity" }
   * isDeclaration({ ...binding, init: value })(value) // => false
   * ```
   */
  (parent: Node): (node: Node) => boolean
  /**
   * Data-first. Finding a shadowing variable declaration.
   *
   * **Example** (Finding a shadowing variable declaration)
   *
   * ```ts
   * import { isDeclaration } from "./effectImportsCode.ts"
   *
   * const sku = { type: "Identifier", name: "sku", start: 0, end: 3 }
   * const binding = { type: "VariableDeclarator", start: 0, end: 7, id: sku }
   *
   * isDeclaration(sku, binding) // => true
   * ```
   */
  (node: Node, parent: Node): boolean
} = declares

/**
 * `source` with `edits` written in, the latest first so each place is read before the text moves; none when two
 * edits overlap, which would be a bug of the repair that made them.
 *
 * @category converting
 */
export const editedText: {
  /**
   * Data-last. Refusing overlapping edits.
   *
   * **Example** (Refusing overlapping edits)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { editedText } from "./effectImportsCode.ts"
   *
   * editedText([{ start: 0, end: 2, replacement: "x" }, { start: 1, end: 2, replacement: "y" }])("abc") // => O.none()
   * ```
   */
  (edits: ReadonlyArray<Edit>): (source: string) => O.Option<string>
  /**
   * Data-first. Replacing a bounded span of source text.
   *
   * **Example** (Replacing a bounded span of source text)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { editedText } from "./effectImportsCode.ts"
   *
   * editedText("ab", [{ start: 0, end: 1, replacement: "x" }]) // => O.some("xb")
   * ```
   */
  (source: string, edits: ReadonlyArray<Edit>): O.Option<string>
} = dual(2, (source: string, edits: ReadonlyArray<Edit>): O.Option<string> => {
  const sorted = A.sort(edits, latestFirst)
  const overlapping = A.some(sorted, (edit, index) => {
    const before = sorted[index - 1]
    return index > 0 && before !== undefined && edit.end > before.start
  })
  return overlapping
    ? O.none()
    : O.some(
        A.reduce(
          sorted,
          source,
          (so, edit) => Str.slice(0, edit.start)(so) + edit.replacement + Str.slice(edit.end)(so)
        )
      )
})
