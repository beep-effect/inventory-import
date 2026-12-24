/**
 * Checks declarations against the identity rules in one source file.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"

import { normalizedPath } from "../../../Specifier.schema.ts"
import type { Chain, Context, Slot, Step } from "./identityChains.ts"
import {
  chainOf,
  checkMaker,
  checkRecordIndex,
  classMakers,
  composerVerb,
  contextModule,
  describedIn,
  domainModules,
  folderOf,
  isBlockCall as isBlockCallOf,
  isComposer,
  isIdentityFileImport,
  isIdentityModule,
  isKeySegment,
  isModule,
  isSchemaValue,
  middlewareModules,
  modelModule,
  moduleOf,
  nameArgumentOf,
  namedApplication,
  namedIn,
  preservesName,
  recordArgumentOf,
  relativePath,
  requestGroupRule,
  schemaModule,
  slotOf,
  unnamed
} from "./identityChains.ts"
import type { Declaration, Given, IdentityFinding, IdentityRead, IdentityRule, PackageOf } from "./identityModels.ts"
import { DeclarationKind, declarationLabel } from "./identityModels.ts"
import {
  argumentAt,
  argumentsOf,
  bare,
  bareAt,
  bindingsOf,
  importsOf,
  list,
  localNamedExports,
  memberNames,
  ordinaryReceiver,
  propertyIn,
  wrappers
} from "./identitySyntax.ts"
import { linesOf } from "./lines.ts"
import type { Node } from "./tryCode.ts"
import { children, child as field, identifierName, isNode, memberProperty, syntaxNodeTypes, textOf } from "./tryCode.ts"

/**
 * Surround a name with double quotes for use in a suggested source edit.
 *
 * @category formatting
 */
export const quoted = (name: string): string => `"${name}"`

/**
 * What a check const's name gives: `isEven` is `Even`, `notNegative` is `NotNegative`.
 *
 * @category getters
 */
export const checkName = (constName: string): string =>
  /^is[A-Z]/.test(constName) ? Str.slice(2)(constName) : Str.capitalize(constName)

/** The line an offset stands on, and its text. */
interface Placed {
  readonly line: number
  readonly text: string
  /** The offset the line starts at. */
  readonly from: number
}

const placedIn = (source: string): ((offset: number) => Placed) => {
  const lineAt = linesOf(source)
  const lines = Str.split(source, "\n")
  const starts = A.scan(lines, 0, (start, line) => start + line.length + 1)
  return (offset) => {
    const line = lineAt(offset)
    return {
      line,
      text: O.getOrElse(A.get(lines, line - 1), () => ""),
      from: O.getOrElse(A.get(starts, line - 1), () => 0)
    }
  }
}

/**
 * What one file is read with, besides its text.
 *
 * @category models
 */
export interface IdentityInput {
  /** The file, from the root. */
  readonly file: string
  readonly source: string
  readonly package: PackageOf
  /** The names the package's files read before this one gave, each with where: `file:line`. */
  readonly seen: HashMap.HashMap<string, string>
}

/**
 * Where a node stands for the declarations: what it is bound to, whether it is exported, whether in a function.
 *
 * @category models
 */
export interface Scope {
  readonly binding: O.Option<string>
  readonly exported: boolean
  readonly inFunction: boolean
  readonly top: boolean
}

/**
 * Syntax kinds treated as function or class-member boundaries by the identity reader.
 *
 * @category constants
 */
export const functionTypes: ReadonlyArray<string> = [
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
  "MethodDefinition",
  "PropertyDefinition",
  "StaticBlock"
]

/** The names a file exports from its own declarations: `export const X`, `export class X`, `export { X, Y as Z }`. */
const exportedNames = (program: Node): HashSet.HashSet<string> =>
  HashSet.fromIterable(
    A.flatMap(list(program, "body"), (statement): ReadonlyArray<string> => {
      if (statement.type === "ExportDefaultDeclaration")
        return bareAt(statement, "declaration").pipe(
          O.flatMap(identifierName),
          O.match({ onNone: () => [], onSome: A.of })
        )
      return localNamedExports({ statement, includeTypeSpecifiers: false })
    })
  )

/** A class's heritage as the rules of its maker read it. */
interface ClassRead {
  readonly node: Node
  readonly heritage: Node
  readonly first: Node
  readonly object: string
  readonly property: string
  readonly name: O.Option<string>
  readonly base: {
    readonly name: O.Option<string>
    readonly exported: boolean
    readonly inFunction: boolean
    readonly covered: true
  }
}

/** A schema class's maker: the kind it declares and where its record is. */
interface ClassMaker {
  readonly kind: DeclarationKind
  readonly record: number
}

/** A const as its readers read it: the initialiser, its name, whether it is reachable, and the call it is. */
interface ConstRead {
  readonly init: Node
  readonly name: string
  readonly isExported: boolean
  readonly base: {
    readonly name: O.Option<string>
    readonly exported: boolean
    readonly inFunction: boolean
    readonly line: number
  }
  readonly call: O.Option<Node>
  readonly callee: O.Option<Node>
  readonly member: O.Option<{ readonly object: string; readonly property: string }>
}

/** A node the walk is at: the node, its scope and its parent. */
interface WalkAt {
  readonly node: Node
  readonly scope: Scope
  readonly parent: O.Option<Node>
}

/** A step of the walk below a node: where it is, what it saw there, and the scope of children that bind nothing. */
interface WalkStep {
  readonly at: WalkAt
  readonly own: ReadonlyArray<Seen>
  readonly inner: Scope
}

/** One thing a walk of the file found. */
type Seen = Data.TaggedEnum<{
  readonly Declared: { readonly declaration: Declaration; readonly findings: ReadonlyArray<IdentityFinding> }
  readonly Finding: { readonly finding: IdentityFinding }
  readonly Name: { readonly given: Given; readonly literal: Node }
}>
const Seen = Data.taggedEnum<Seen>()

/**
 * Every declaration a file makes, every name it gives, and every place that breaks a rule of the identity law, or the
 * parser's first complaint.
 *
 *
 * @category converting
 */
export const readIdentity = (input: IdentityInput): IdentityRead => {
  const { file, source } = input
  const parsed = parseSync(file, source)
  const firstError = A.head(parsed.errors)
  const program: unknown = parsed.program
  if (O.isSome(firstError) || !isNode(program))
    return {
      declarations: [],
      findings: [],
      names: [],
      unread: firstError.pipe(O.match({ onNone: () => "no program", onSome: (error) => error.message }), O.some)
    }
  const imports = importsOf(program)
  const resolvedImport = (module: string) =>
    Str.replace(/\.ts$/, "")(Str.startsWith(".")(module) ? normalizedPath(`${folderOf(file)}/${module}`) : module)
  const ownImport = (module: string) => resolvedImport(module) === `${input.package.root}/src/internal/identity`
  const composerImport = imports.pipe(
    HashMap.toEntries,
    A.findFirst(([, imported]) => ownImport(imported.module) && O.contains(imported.imported, "$I"))
  )
  const bindings = bindingsOf(program)
  const makers = makerImports({ file, package: input.package, imports })
  const takesMaker = makerIn({ imports: makers, bindings })
  const { resolve } = bindings
  const context: Context = { resolve, imports, composer: O.map(composerImport, ([local]) => local) }
  const exported = exportedNames(program)
  const memberValue = (at: {
    readonly object: Node
    readonly key: string
    readonly seen: ReadonlyArray<Node>
  }): O.Option<Node> => {
    const object = resolve(at.object)
    if (A.some(at.seen, (passed) => passed === object)) return O.none()
    const seen = A.append(at.seen, object)
    if (object.type === "MemberExpression") {
      const inner = O.flatMap(bareAt(object, "object"), (base) =>
        O.flatMap(memberProperty(object), (key) => memberValue({ object: base, key, seen }))
      )
      return O.flatMap(inner, (base) => memberValue({ object: base, key: at.key, seen }))
    }
    for (const property of A.reverse(list(object, "properties"))) {
      if (property.type === "SpreadElement") {
        const value = O.flatMap(bareAt(property, "argument"), (spread) =>
          memberValue({ object: spread, key: at.key, seen })
        )
        if (O.isSome(value)) return value
      } else if (
        O.exists(field(property, "key"), (k) =>
          identifierName(k).pipe(
            O.orElse(() => textOf(k)),
            O.contains(at.key)
          )
        )
      )
        return bareAt(property, "value")
    }
    return O.none()
  }
  // Keyed by the node itself, as the maps of nodes below are: an Effect map hashes and compares a node by its content,
  // down to its leaves, and here the only question is whether it is the same node. Each step hands on the one map.
  type Reachable = WeakMap<Node, string>
  const expose: {
    (at: { readonly node: Node; readonly name: string }): (reachable: Reachable) => Reachable
    (reachable: Reachable, at: { readonly node: Node; readonly name: string }): Reachable
  } = dual(2, (reachable: Reachable, at: { readonly node: Node; readonly name: string }): Reachable => {
    const value = resolve(at.node)
    if (reachable.has(value)) return reachable
    const next = reachable.set(value, at.name)
    if (value.type === "MemberExpression") {
      const member = O.flatMap(bareAt(value, "object"), (object) =>
        O.flatMap(memberProperty(value), (key) => memberValue({ object, key, seen: [] }))
      )
      return O.match(member, { onNone: () => next, onSome: (node) => expose(next, { node, name: at.name }) })
    }
    if (value.type === "ArrayExpression")
      return A.reduce(list(value, "elements"), next, (seen, node) => expose(seen, { node, name: "" }))
    if (value.type === "SpreadElement")
      return O.match(bareAt(value, "argument"), {
        onNone: () => next,
        onSome: (node) => expose(next, { node, name: "" })
      })
    if (value.type === "ObjectExpression")
      return A.reduce(list(value, "properties"), next, (seen, prop) => {
        const entry = bareAt(prop, prop.type === "SpreadElement" ? "argument" : "value")
        const key = O.flatMap(field(prop, "key"), (k) => O.orElse(identifierName(k), () => textOf(k)))
        return O.isSome(entry) ? expose(seen, { node: entry.value, name: O.getOrElse(key, () => "") }) : seen
      })
    return next
  })
  const exposeExports: {
    (body: Node): (reachable: Reachable) => Reachable
    (reachable: Reachable, body: Node): Reachable
  } = dual(2, (reachable: Reachable, body: Node): Reachable => {
    const names = exportedNames(body)
    return A.reduce(list(body, "body"), reachable, (seen, statement) => {
      const decl = O.getOrElse(bareAt(statement, "declaration"), () => statement)
      const top = statement.type === "ExportDefaultDeclaration" ? expose(seen, { node: decl, name: "" }) : seen
      const bound = A.reduce(list(decl, "declarations"), top, (seen, binding) => {
        const name = O.flatMap(field(binding, "id"), identifierName)
        const init = bareAt(binding, "init")
        return O.isSome(name) && HashSet.has(names, name.value) && O.isSome(init)
          ? expose(seen, { node: init.value, name: name.value })
          : seen
      })
      if (
        decl.type === "TSModuleDeclaration" &&
        field(decl, "id").pipe(
          O.flatMap(identifierName),
          O.exists((n) => HashSet.has(names, n))
        )
      )
        return O.match(field(decl, "body"), {
          onNone: () => bound,
          onSome: (body) => exposeExports(bound, body)
        })
      return bound
    })
  })
  const reachable = exposeExports(new WeakMap<Node, string>(), program)
  // These indexes are shared by declaration readers and the pre-order walk.
  let declarationNames = HashMap.empty<number, string>()
  // Kept by content, not by reference: the set is listed too, and its order says which finding of a line comes first.
  let annotationRecords = HashSet.empty<Node>()
  const markRecord = (record: O.Option<Node>): void => {
    if (O.isSome(record)) annotationRecords = HashSet.add(annotationRecords, resolve(record.value))
  }
  const identifierRecords = new WeakMap<Node, Node>()
  let idPositions = HashSet.empty<number>()
  let sharedWireNames = HashSet.empty<number>()
  const placed = placedIn(source)
  const composerImportLine = `import { $I } from "${relativePath({ from: file, to: input.package.root + "/src/internal/identity.ts" })}"`
  const selfName = (self: Node): string =>
    self.type === "TSParenthesizedType"
      ? O.match(field(self, "typeAnnotation"), { onSome: selfName, onNone: () => "" })
      : sourceOf(self)
  const isIdentityFile = file === `${input.package.root}/src/internal/identity.ts`

  const finding = (at: {
    readonly node: Node
    readonly rule: IdentityRule
    readonly proposedName?: string
    readonly prefixFor?: string
    readonly message: string
    readonly replace: O.Option<{ readonly node: Node; readonly with: string }>
    readonly instead?: string
    readonly mechanical: boolean
  }): IdentityFinding => {
    const where = placed(at.node.start)
    const written = O.match(at.replace, {
      onNone: () => at.instead ?? "⟪write the declaration in its named form⟫",
      onSome: (replacement) => {
        const start = placed(replacement.node.start)
        const end = placed(replacement.node.end)
        // A replacement on one line is said as the whole line; across lines, as the text that replaces it.
        if (start.line !== end.line || start.line !== where.line) return replacement.with
        return Str.trim(
          `${Str.slice(0, replacement.node.start - where.from)(where.text)}${replacement.with}${Str.slice(replacement.node.end - where.from)(where.text)}`
        )
      }
    })
    return {
      ...(at.proposedName === undefined ? {} : { proposedName: at.proposedName }),
      ...(at.prefixFor === undefined ? {} : { prefixFor: at.prefixFor }),
      rule: at.rule,
      line: where.line,
      text: Str.trim(where.text),
      instead: at.instead !== undefined && O.isNone(at.replace) ? at.instead : Str.trim(written),
      message: at.message,
      mechanical: at.mechanical
    }
  }

  const sourceOf = (node: Node): string => Str.slice(node.start, node.end)(source)

  /** The R3, R5 and R6 findings of one declaration, from how it is named. */
  const judged = (at: {
    readonly declaration: Declaration
    readonly slot: Slot
    readonly node: Node
    /** Where `$I.id("X")` or `$I.annotate("X", ...)` goes when the declaration is not named: a sentence. */
    readonly verb: "id" | "annotate" | "named"
    readonly tag: O.Option<Node>
  }): ReadonlyArray<IdentityFinding> => {
    const { declaration, slot } = at
    const expected = declaration.name
    const name = expected.pipe(
      O.getOrElse(() => ""),
      Str.capitalize
    )
    if (O.isSome(slot.node) && O.isSome(expected))
      declarationNames = HashMap.set(declarationNames, slot.node.value.start, name)
    const call = (bound: string) => {
      const written = Str.isEmpty(bound) ? "⟪choose a declaration name⟫" : quoted(bound)
      return at.verb === "id"
        ? `$I.id(${written})`
        : `$I.${at.verb}(${written}, { description: ⟪write a quoted description⟫ })`
    }
    if (at.verb === "id" && O.isSome(slot.node) && O.contains(composerVerb(slot.node.value, context), "id"))
      idPositions = HashSet.add(idPositions, slot.node.value.start)
    const wrongVerb = (): O.Option<IdentityFinding> => {
      if (slot.naming !== "Composer") return O.none()
      const verb = O.flatMap(slot.node, (node) => composerVerb(node, context))
      if (!O.exists(verb, (written) => written !== at.verb)) return O.none()
      return O.some(
        finding({
          node: at.node,
          rule: "R7",
          message: "this declaration takes $I." + at.verb,
          replace: O.none(),
          instead: call(name),
          mechanical: false
        })
      )
    }
    const wrongName = (): O.Option<IdentityFinding> => {
      // A name that is not a literal is R2's, said once where the verb is called.
      if (slot.naming !== "Composer" || O.isNone(expected)) return O.none()
      const written = O.filter(slot.given, (given) => given !== name)
      if (O.isNone(written)) return O.none()
      const prefixed = Str.endsWith(name)(written.value)
      if (prefixed && HashMap.has(input.seen, name)) return O.none()
      return O.some(
        finding({
          node: O.getOrElse(slot.nameNode, () => at.node),
          ...(prefixed ? { prefixFor: name } : {}),
          rule: "R3",
          message: `the name ${quoted(written.value)} is not the name of what it names, ${name}`,
          replace: O.map(slot.nameNode, (node) => ({ node, with: quoted(name) })),
          mechanical: false
        })
      )
    }
    const wrongTag = (): O.Option<IdentityFinding> => {
      const tag = O.filter(at.tag, (node) => !O.contains(textOf(node), name))
      if (O.isNone(expected) || O.isNone(tag)) return O.none()
      return O.some(
        finding({
          node: tag.value,
          rule: "R3",
          message: `the tag ${textOf(tag.value).pipe(
            O.getOrElse(() => ""),
            quoted
          )} is not the name of the class, ${name}`,
          replace: O.some({ node: tag.value, with: quoted(name) }),
          mechanical: false
        })
      )
    }
    const namingReason = (naming: Slot["naming"]) => {
      if (naming === "OldComposer") return "takes its name from the composer this package replaces"
      if (naming === "Literal") return "has a name written by hand"
      return "is not named"
    }
    const hasRequiredDescription = (): boolean =>
      slot.naming !== "None" ||
      at.verb === "id" ||
      declaration.described !== "Missing" ||
      A.contains(["Service", "Reference", "Middleware"], declaration.kind)
    const namingProblem = (state: {
      readonly noName: boolean
      readonly differs: boolean
      readonly needsDescription: boolean
    }): string => {
      if (state.noName) return "; it has no name of its own to take one from"
      if (state.differs)
        return `; the name written, ${slot.given.pipe(
          O.getOrElse(() => ""),
          quoted
        )}, is not ${name}`
      if (declaration.inFunction)
        return "; it is built inside a function, so every call makes one more of the same name"
      return state.needsDescription ? "; it has no description to give with its name" : ""
    }
    const namingSuggestion = (noName: boolean): string => {
      if (noName) return `Extract a named const: const ⟪name⟫ = ${sourceOf(at.node)}.pipe(${call("")})`
      return DeclarationKind.is.SchemaExport(declaration.kind)
        ? sourceOf(at.node) + ".pipe(" + call(name) + ")"
        : call(name)
    }
    const namingDetails = () => {
      const differs = O.isSome(expected) && O.exists(slot.given, (given) => given !== name)
      const noName = O.isNone(expected)
      const needsDescription = !hasRequiredDescription()
      const why = namingReason(slot.naming)
      const changedKey =
        A.contains(["Service", "Reference", "Middleware"], declaration.kind) &&
        !argumentAt(at.node, 0).pipe(O.flatMap(textOf), O.contains(input.package.name + "/" + name))
      const decided = changedKey
        ? "; verify the original key before replacing it"
        : namingProblem({ noName, differs, needsDescription })
      return { noName, why, changedKey, decided, canReplace: !noName && !changedKey }
    }
    const uncomposed = (): O.Option<IdentityFinding> => {
      if (!declaration.covered || slot.naming === "Composer") return O.none()
      const { noName, why, changedKey, decided, canReplace } = namingDetails()
      const annotate = (): O.Option<{ readonly node: Node; readonly with: string }> => {
        const schema = DeclarationKind.is.Opaque(declaration.kind)
          ? O.getOrElse(argumentAt(at.node, 0), () => at.node)
          : at.node
        const chain = chainOf(schema, context)
        const step = A.findLast(chain.steps, (step) => step.name === "annotate" || step.slot.naming === "OldComposer")
        const record = O.flatMap(step, (step) => A.last(argumentsOf(step.node)))
        if (O.isSome(step) && O.isSome(record) && record.value.type === "ObjectExpression") {
          const plain = withoutIdentifier(record.value)
          const retained =
            describedIn(record) === "Literal" ? plain : "{ ⟪retain other fields⟫, description: ⟪quoted description⟫ }"
          const annotation = `$I.annotate(${quoted(name)}, ${retained})`
          const receiver = bareAt(step.value.node, "callee").pipe(
            O.flatMap(bareAt("object")),
            O.filter((r) => r.start === schema.start)
          )
          return O.some({
            node: step.value.node,
            with: receiver.pipe(
              O.map((node) => sourceOf(node) + ".pipe(" + annotation + ")"),
              O.getOrElse(() => annotation)
            )
          })
        }
        return O.some({ node: schema, with: sourceOf(schema) + ".pipe(" + call(name) + ")" })
      }
      const named = (): O.Option<{ readonly node: Node; readonly with: string }> => {
        const record = A.last(argumentsOf(at.node))
        if (argumentsOf(at.node).length >= 3 && O.isSome(record)) {
          const plain = resolve(record.value)
          const annotation =
            describedIn(O.some(plain)) === "Literal"
              ? `$I.named(${quoted(name)}, ${plain === record.value ? withoutIdentifier(plain) : sourceOf(record.value)})`
              : call(name)
          return O.some({ node: record.value, with: annotation })
        }
        return O.some({
          node: at.node,
          with: Str.slice(at.node.start, at.node.end - 1)(source) + ", " + call(name) + ")"
        })
      }
      const identifier = (): O.Option<{ readonly node: Node; readonly with: string }> => {
        const schemaClass = A.contains(["Class", "Error", "TaggedClass"], declaration.kind)
        const holder = schemaClass ? O.getOrElse(bareAt(at.node, "callee"), () => at.node) : at.node
        const key = argumentAt(holder, 0)
        if (O.isSome(key)) return O.some({ node: key.value, with: call(name) })
        return O.some({ node: holder, with: Str.slice(holder.start, holder.end - 1)(source) + call(name) + ")" })
      }
      return O.some(
        finding({
          node: O.getOrElse(slot.node, () => at.node),
          rule: "R5",
          message: `${declarationLabel[declaration.kind]} ${name || "(no name)"} ${why}: it takes its name from the composer${decided}`,
          ...(noName ? {} : { proposedName: name }),
          replace: canReplace ? { annotate, named, id: identifier }[at.verb]() : O.none(),
          instead: changedKey
            ? "Keep the existing key bytes and verify who owns this declaration"
            : namingSuggestion(noName),
          mechanical: Str.isEmpty(decided)
        })
      )
    }
    return A.getSomes([wrongVerb(), wrongName(), uncomposed(), wrongTag()])
  }

  /** A record's text less its `identifier:` property. */
  const withoutIdentifier = (record: Node): string =>
    O.match(propertyIn(record, "identifier"), {
      onNone: () => sourceOf(record),
      onSome: (property) => {
        const rest = A.filter(list(record, "properties"), (other) => other.start !== property.start)
        return A.isReadonlyArrayEmpty(rest)
          ? `{ description: ⟪write a quoted description⟫ }`
          : `{ ${A.join(A.map(rest, sourceOf), ", ")} }`
      }
    })

  /** A class's heritage, read as a declaration. */
  const classSeen = (at: { readonly node: Node; readonly scope: Scope }): ReadonlyArray<Seen> => {
    const { node, scope } = at
    const name = field(node, "id").pipe(
      O.flatMap(identifierName),
      O.orElse(() => scope.binding)
    )
    const isExported = scope.top && O.exists(name, (n) => HashSet.has(exported, n))
    return O.match(bareAt(node, "superClass"), {
      onNone: () => [],
      onSome: (heritage) => {
        if (heritage.type !== "CallExpression") return []
        const inner = bareAt(heritage, "callee").pipe(
          O.map(resolve),
          O.filter((callee) => callee.type === "CallExpression")
        )
        return O.match(inner, {
          onNone: () => [],
          onSome: (first) => {
            const maker = O.flatMap(bareAt(first, "callee"), (callee) =>
              O.orElse(serviceMember(callee), () => memberNames(callee))
            )
            return O.match(maker, {
              onNone: () => [],
              onSome: ({ object, property }) =>
                makerSeen({
                  node,
                  heritage,
                  first,
                  object,
                  property,
                  name,
                  base: { name, exported: isExported, inFunction: scope.inFunction, covered: true }
                })
            })
          }
        })
      }
    })
  }

  /** The class maker of a schema class: S.Class, S.TaggedClass, S.TaggedError, Model.Class or X.extend. */
  const schemaMakerOf = ({ object, property }: ClassRead): O.Option<ClassMaker> => {
    const schema = isModule(object, [schemaModule], context)
    if (schema) return R.get(classMakers, property)
    const classLike =
      (isModule(object, [modelModule], context) && property === "Class") || (property === "extend" && !schema)
    return classLike ? R.get(classMakers, "Class") : O.none()
  }

  /** A schema class: the identifier in the first call, its record in the heritage call. */
  const schemaClassSeen = ({ read, maker }: { readonly read: ClassRead; readonly maker: ClassMaker }): Seen => {
    const { node, heritage, first, base } = read
    const idSlot = O.match(argumentAt(first, 0), { onNone: () => unnamed, onSome: slotOf(context) })
    const recordNode = argumentAt(heritage, maker.record)
    markRecord(recordNode)
    const recordSlotRead = O.match(recordNode, { onNone: () => unnamed, onSome: slotOf(context) })
    const slot = idSlot.naming !== "None" || recordSlotRead.naming === "Composer" ? idSlot : recordSlotRead
    const described = O.match(recordNode, {
      onNone: (): "Missing" => "Missing",
      onSome: (record) =>
        recordSlotRead.naming === "OldComposer" ? recordSlotRead.described : describedIn(O.some(record))
    })
    const declaration: Declaration = {
      ...base,
      kind: maker.kind,
      given: slot.given,
      naming: slot.naming === "None" && recordSlotRead.naming !== "None" ? recordSlotRead.naming : slot.naming,
      described,
      line: placed(node.start).line
    }
    const tag = maker.record === 2 ? argumentAt(heritage, 0) : O.none()
    const findings = A.appendAll(
      judged({ declaration, slot, node: heritage, verb: "id", tag }),
      recordFindings({ declaration, record: recordNode, recordSlot: recordSlotRead, heritage })
    )
    return Seen.Declared({ declaration, findings })
  }

  /** S.Opaque<X>()(schema): the schema's chain names it. */
  const opaqueSeen = ({ node, heritage, base }: ClassRead): Seen => {
    const chain = O.map(argumentAt(heritage, 0), chainOf(context))
    const read = O.match(chain, { onNone: () => ({ slot: unnamed, after: [] }), onSome: namedIn })
    const declaration: Declaration = {
      ...base,
      kind: "Opaque",
      given: read.slot.given,
      naming: read.slot.naming,
      described: read.slot.naming === "None" ? read.slot.described : read.slot.described,
      line: placed(node.start).line
    }
    return Seen.Declared({
      declaration,
      findings: A.appendAll(
        judged({ declaration, slot: read.slot, node: heritage, verb: "annotate", tag: O.none() }),
        lastFindings({ chain, after: read.after, slot: read.slot })
      )
    })
  }

  // A persisted key participates in R4 by its full suffix, independently of a flat service name.
  const requestKeys = new WeakMap<Node, string>()
  const serviceCalls = new WeakSet<Node>()
  const requestCall = (node: Node): boolean =>
    node.type === "CallExpression" &&
    bareAt(node, "callee").pipe(
      O.flatMap(memberNames),
      O.exists(({ object, property }) => property === "requestContext" && isComposer(object, context))
    )

  const readRequestKey = (heritage: Node) => {
    const outer = O.filter(argumentAt(heritage, 0), (value) => value.type === "CallExpression")
    const direct = O.filter(outer, requestCall)
    const inner = outer.pipe(O.flatMap(bareAt("callee")), O.filter(requestCall))
    const key = O.orElse(direct, () => inner)
    const group = outer.pipe(O.flatMap(argumentAt(0)), O.flatMap(textOf))
    const leaf = key.pipe(O.flatMap(argumentAt(O.isSome(inner) ? 0 : 1)), O.flatMap(textOf))
    const arity =
      O.exists(direct, (call) => argumentsOf(call).length === 2) ||
      (O.exists(inner, (call) => argumentsOf(call).length === 1) &&
        O.exists(outer, (call) => argumentsOf(call).length === 1))
    const parts = O.all({ key, group, leaf })
    if (O.isSome(parts)) requestKeys.set(parts.value.key, parts.value.group + "/" + parts.value.leaf)
    return { group, leaf, arity }
  }

  const requestContextSeen = ({
    node,
    heritage,
    base,
    name
  }: Pick<ClassRead, "node" | "heritage" | "base" | "name">): Seen => {
    serviceCalls.add(heritage)
    const { group, leaf, arity } = readRequestKey(heritage)
    const { pinned, accepts } = requestGroupRule({ packageName: input.package.name, name: O.getOrElse(name, () => "") })
    const valid =
      arity && O.exists(group, accepts) && O.exists(leaf, (value) => isKeySegment(value) && O.contains(name, value))
    return Seen.Declared({
      declaration: {
        ...base,
        kind: "RequestContext",
        given: leaf,
        naming: valid ? "Composer" : argumentAt(heritage, 0).pipe(O.flatMap(textOf), O.isSome) ? "Literal" : "None",
        described: "Missing",
        line: placed(node.start).line
      },
      findings: valid
        ? []
        : [
            finding({
              node: heritage,
              rule: "R5",
              message: "a request context requires its stable segment and declaration name from the package composer",
              replace: O.none(),
              instead: `$I.requestContext("${pinned ? "Actor" : "⟪persisted segment⟫"}", "${O.getOrElse(name, () => "CLASS")}")`,
              mechanical: false
            })
          ]
    })
  }

  const serviceModule: {
    (modules: ReadonlyArray<string>): (object: string) => boolean
    (object: string, modules: ReadonlyArray<string>): boolean
  } = dual(2, (object: string, modules: ReadonlyArray<string>): boolean =>
    imports.pipe(
      HashMap.get(object),
      O.exists((entry) => A.contains(modules, entry.module))
    )
  )

  const serviceMember = (callee: Node): ConstRead["member"] => {
    const value = resolve(callee)
    const target =
      value.type === "CallExpression" && A.isReadonlyArrayEmpty(argumentsOf(value))
        ? O.getOrElse(bareAt(value, "callee"), () => value)
        : value
    return O.orElse(bindings.member(target), () =>
      O.flatMap(bindings.unboundName(target), (object) =>
        imports.pipe(
          HashMap.get(object),
          O.flatMap((entry) => entry.imported),
          O.map((property) => ({ object, property }))
        )
      )
    )
  }

  const ordinaryService = (object: string): boolean =>
    serviceModule(object, [contextModule]) ||
    imports.pipe(
      HashMap.get(object),
      O.exists(
        (entry) =>
          (entry.module === "@beep/jsonl/Journal" && O.contains(entry.imported, "Journal")) ||
          (entry.module === "@beep/config-file/ConfigFile" && O.contains(entry.imported, "ConfigFile"))
      )
    )

  /** R8: a middleware Service that does not take its own class as its first type argument. */
  const middlewareFindings = ({ first, object, name }: ClassRead): ReadonlyArray<IdentityFinding> =>
    !field(first, "typeArguments").pipe(
      O.flatMap((args) => A.head(list(args, "params"))),
      O.exists((self) => O.contains(name, selfName(self)))
    )
      ? [
          finding({
            node: first,
            rule: "R8",
            message: "a middleware Service takes its own class as its first type argument",
            replace: O.some({
              node: first,
              with:
                bareAt(first, "callee").pipe(
                  O.map(sourceOf),
                  O.getOrElse(() => object + ".Service")
                ) +
                "<" +
                O.getOrElse(name, () => "⟪own class⟫") +
                ">()"
            }),
            mechanical: false
          })
        ]
      : []

  /** Context.Service<X, S>()(key), a middleware's Service<X>()(key, options). */
  const serviceSeen = ({
    read,
    kind
  }: {
    readonly read: ClassRead
    readonly kind: Extract<Declaration["kind"], "Service" | "Middleware">
  }): Seen => {
    const { node, heritage, base } = read
    serviceCalls.add(heritage)
    const slot = O.match(argumentAt(heritage, 0), { onNone: () => unnamed, onSome: slotOf(context) })
    const declaration: Declaration = {
      ...base,
      kind,
      given: slot.given,
      naming: slot.naming,
      described: "Missing",
      line: placed(node.start).line
    }
    return Seen.Declared({
      declaration,
      findings: A.appendAll(
        judged({ declaration, slot, node: heritage, verb: "id", tag: O.none() }),
        kind === "Middleware" ? middlewareFindings(read) : []
      )
    })
  }

  /** A service or a middleware's Service, when the maker is one. */
  const serviceRule = (read: ClassRead): O.Option<Seen> => {
    if (read.property !== "Service") return O.none()
    if (ordinaryService(read.object)) return O.some(serviceSeen({ read, kind: "Service" }))
    return serviceModule(read.object, middlewareModules) ? O.some(serviceSeen({ read, kind: "Middleware" })) : O.none()
  }

  /** The kinds of class a heritage makes, in the order they are tried. */
  const classRules: ReadonlyArray<(read: ClassRead) => O.Option<Seen>> = [
    (read) => O.map(schemaMakerOf(read), (maker) => schemaClassSeen({ read, maker })),
    (read) =>
      isModule(read.object, [schemaModule], context) && read.property === "Opaque"
        ? O.some(opaqueSeen(read))
        : O.none(),
    (read) =>
      serviceModule(read.object, domainModules) && read.property === "RequestContext"
        ? O.some(requestContextSeen(read))
        : O.none(),
    serviceRule
  ]

  /** A class's maker, read by the first of the rules that knows it; nothing when none does. */
  const makerSeen = (read: ClassRead): ReadonlyArray<Seen> => {
    for (const rule of classRules) {
      const seen = rule(read)
      if (O.isSome(seen)) return [seen.value]
    }
    return []
  }

  /** R6 on a class's record: plain, with a literal description. */
  const recordFindings = (at: {
    readonly declaration: Declaration
    readonly record: O.Option<Node>
    readonly recordSlot: Slot
    readonly heritage: Node
  }): ReadonlyArray<IdentityFinding> => {
    const { declaration, record } = at
    if (at.recordSlot.naming === "Composer")
      return [
        finding({
          node: O.getOrElse(record, () => at.heritage),
          rule: "R6",
          message: "a class's record is plain, { description }: its name is in $I.id",
          replace: O.flatMap(record, (node) =>
            O.map(recordArgumentOf({ call: node, verb: "named" }), (inner) => ({ node, with: sourceOf(inner) }))
          ),
          mechanical: true
        })
      ]
    // An old composer's record is the R5 finding's to replace; a hand-written identifier in the record is R5's too.
    if (at.recordSlot.naming === "OldComposer")
      return [
        finding({
          node: O.getOrElse(record, () => at.heritage),
          rule: "R6",
          message: "a class takes a plain record containing its description",
          replace: O.none(),
          instead: "{ description: ⟪write a quoted description⟫ }",
          mechanical: true
        })
      ]
    if (declaration.described === "Literal") return []
    const plain = "{ ⟪retain other fields⟫, description: ⟪write a quoted description last⟫ }"
    return [
      finding({
        node: O.getOrElse(record, () => at.heritage),
        rule: "R6",
        message:
          declaration.described === "Computed"
            ? `${declarationLabel[declaration.kind]} ${O.getOrElse(declaration.name, () => "")}'s effective description must be a nonblank string literal; put it after any spread or computed key`
            : `${declarationLabel[declaration.kind]} ${O.getOrElse(declaration.name, () => "")} has no description`,
        replace: O.none(),
        instead: plain,
        mechanical: false
      })
    ]
  }

  const encodedAnnotation = (call: Node): boolean =>
    bareAt(call, "callee").pipe(
      O.flatMap(memberNames),
      O.exists(({ object, property }) => property === "annotateEncoded" && isModule(object, [schemaModule], context))
    )

  /** R7: nothing that drops the identifier follows the composer's annotation, and `.annotate($I.named)` is refused. */
  const lastFindings = (at: {
    readonly chain: O.Option<Chain>
    readonly after: ReadonlyArray<Step>
    readonly slot: Slot
  }): ReadonlyArray<IdentityFinding> => {
    const steps = O.match(at.chain, { onNone: () => [], onSome: (chain) => chain.steps })
    const annotations = A.filter(steps, (step) => O.contains(composerVerb(step.node, context), "annotate"))
    sharedWireNames = A.reduce(steps, sharedWireNames, (names, step) => {
      if (!encodedAnnotation(step.node)) return names
      const arg = A.last(argumentsOf(step.node))
      return O.isSome(arg) &&
        (O.contains(composerVerb(arg.value, context), "named") || O.isSome(namedApplication(arg.value, context))) &&
        O.exists(slotOf(arg.value, context).given, (name) => O.contains(at.slot.given, name))
        ? HashSet.add(names, arg.value.start)
        : names
    })
    const named = A.filter(
      steps,
      (step) =>
        step.name === "annotate" &&
        step.node.type === "CallExpression" &&
        O.exists(argumentAt(step.node, 0), (arg) => O.contains(composerVerb(arg, context), "named"))
    )
    const viaNamed = A.map(named, (step) =>
      finding({
        node: step.node,
        rule: "R7",
        message: ".annotate($I.named(...)) drops a schema's statics: write .pipe($I.annotate(...))",
        replace: O.none(),
        instead: argumentAt(step.node, 0).pipe(
          O.map((arg) => `.pipe(${Str.replace("$I.named(", "$I.annotate(")(sourceOf(arg))})`),
          O.getOrElse(() => "⟪schema⟫.pipe($I.annotate(⟪quoted name⟫, ⟪description record⟫))")
        ),
        mechanical: true
      })
    )
    if (at.slot.naming === "None") return viaNamed
    const dropping = A.filter(at.after, (step) => !preservesName({ node: step.node, imports, bindings }))
    return A.appendAll(
      annotations.length > 1
        ? A.append(
            viaNamed,
            finding({
              node: A.getUnsafe(annotations, 1).node,
              rule: "R7",
              message: "a schema has one composer annotation",
              replace: O.none(),
              instead: `${O.match(at.chain, { onSome: (c) => sourceOf(c.base), onNone: () => "⟪schema⟫" })}.pipe(⟪keep the other schema steps⟫, ${sourceOf(A.getUnsafe(annotations, 0).node)})`,
              mechanical: false
            })
          )
        : viaNamed,
      A.map(dropping, (step) =>
        finding({
          node: step.node,
          rule: "R7",
          message: `${step.name} after the composer's annotation drops the identifier or cannot be verified to preserve it; move it before the annotation`,
          replace: O.none(),
          instead: at.chain.pipe(
            O.map((chain) => {
              const ordered = [
                ...A.filter(chain.steps, (one) => !A.some(annotations, (annotation) => annotation === one)),
                ...annotations
              ]
              return A.reduce(ordered, sourceOf(chain.base), (expression, one) => {
                const args = A.map(argumentsOf(one.node), sourceOf)
                if (one.node.start <= chain.base.start && one.node.end >= chain.base.end) {
                  if (O.contains(composerVerb(one.node, context), "annotate"))
                    return expression + ".pipe($I.annotate(" + A.join(A.drop(args, 1), ", ") + "))"
                  return expression + "." + one.name + "(" + A.join(args, ", ") + ")"
                }
                return expression + ".pipe(" + sourceOf(one.node) + ")"
              })
            }),
            O.getOrElse(() => "⟪schema with check applied⟫.pipe(⟪composer annotation⟫)")
          ),
          mechanical: true
        })
      )
    )
  }

  /** What a const's readers share: its initialiser, its name, whether it is reachable, and the call it is. */
  const constRead = (at: { readonly init: Node; readonly scope: Scope; readonly name: string }): ConstRead => {
    const { init, scope, name } = at
    const isExported = scope.exported || reachable.has(init)
    const base = {
      name: O.liftPredicate(name, Str.isNonEmpty),
      exported: isExported,
      inFunction: scope.inFunction,
      line: placed(init.start).line
    }
    const call = init.type === "CallExpression" ? O.some(init) : O.none()
    const callee = O.flatMap(call, bareAt("callee"))
    const member = O.flatMap(callee, (target) => O.orElse(serviceMember(target), () => memberNames(target)))
    return { init, name, isExported, base, call, callee, member }
  }

  /** Context.Reference<T>(key, options) or Context.Service<T>(key). */
  const isReferenceMaker = (member: ConstRead["member"]): boolean =>
    O.exists(
      member,
      ({ object, property }) =>
        (serviceModule(object, [contextModule]) && property === "Reference") ||
        ((ordinaryService(object) || serviceModule(object, middlewareModules)) && property === "Service")
    )

  /** A reference or a service key, named in its first argument. */
  const referenceSeen = ({ init, base, call, member }: ConstRead): Seen => {
    const slot = call.pipe(O.flatMap(argumentAt(0)), O.match({ onNone: () => unnamed, onSome: slotOf(context) }))
    const declaration: Declaration = {
      ...base,
      kind: O.exists(member, (maker) => maker.property === "Reference") ? "Reference" : "Service",
      given: slot.given,
      naming: slot.naming,
      described: "Missing",
      covered: true
    }
    return Seen.Declared({
      declaration,
      findings: judged({ declaration, slot, node: init, verb: "id", tag: O.none() })
    })
  }

  /** A check: S.makeFilter(f, record), S.isPattern(re, record). */
  const isCheck = (member: ConstRead["member"]): boolean =>
    O.exists(member, ({ object, property }) => isModule(object, [schemaModule], context) && checkMaker(property))

  /** A check, named in its record. */
  const checkSeen = ({ init, name, base, member }: ConstRead): Seen => {
    const record = O.flatMap(member, ({ property }) => argumentAt(init, checkRecordIndex(property)))
    const slot = O.match(record, { onNone: () => unnamed, onSome: slotOf(context) })
    const declaration: Declaration = {
      ...base,
      name: O.some(checkName(name)),
      kind: "Check",
      given: slot.given,
      naming: slot.naming,
      described: slot.described,
      covered: false
    }
    return Seen.Declared({ declaration, findings: [] })
  }

  /** A factory handed the composer: factory($I, "X", ...). */
  const handsComposer = (call: O.Option<Node>): boolean =>
    call.pipe(
      O.flatMap(argumentAt(0)),
      O.exists((first) => O.exists(identifierName(first), isComposer(context)))
    )

  /** A factory, named in its second argument. */
  const factorySeen = ({ init, base, call }: ConstRead): Seen => {
    const nameNode = O.flatMap(call, argumentAt(1))
    const slot: Slot = {
      naming: "Composer",
      given: O.flatMap(nameNode, textOf),
      node: call,
      nameNode,
      described: "Literal"
    }
    const declaration: Declaration = {
      ...base,
      kind: "Factory",
      given: slot.given,
      naming: "Composer",
      described: "Literal",
      covered: false
    }
    return Seen.Declared({
      declaration,
      findings: judged({ declaration, slot, node: init, verb: "annotate", tag: O.none() })
    })
  }

  /** Whether a function's body returns a schema, not counting the functions inside it. */
  const returnsSchema = (node: Node): boolean => {
    if (A.contains(functionTypes, node.type)) return false
    if (node.type === "ReturnStatement")
      return bareAt(node, "argument").pipe(O.map(resolve), O.exists(isSchemaValue(context)))
    return A.some(children(node), returnsSchema)
  }

  /** Whether an exported const is the call of a helper that returns a schema. */
  const fromSchemaHelper = ({ isExported, callee }: ConstRead): boolean => {
    const helper = O.map(callee, resolve)
    if (!isExported || !O.exists(helper, (node) => A.contains(functionTypes, node.type))) return false
    const body = O.flatMap(helper, bareAt("body"))
    return O.exists(body, (node) =>
      node.type === "BlockStatement" ? returnsSchema(node) : isSchemaValue(resolve(node), context)
    )
  }

  /** A schema, named in its chain. */
  const schemaSeen = ({ init, base, isExported }: ConstRead): Seen => {
    const chain = chainOf(init, context)
    const read = namedIn(chain)
    const declaration: Declaration = {
      ...base,
      kind: isExported ? "SchemaExport" : "SchemaLocal",
      given: read.slot.given,
      naming: read.slot.naming,
      described: read.slot.described,
      covered: isExported
    }
    return Seen.Declared({
      declaration,
      findings: A.appendAll(
        judged({ declaration, slot: read.slot, node: init, verb: "annotate", tag: O.none() }),
        lastFindings({ chain: O.some(chain), after: read.after, slot: read.slot })
      )
    })
  }

  const readReference = (read: ConstRead): ReadonlyArray<Seen> => {
    serviceCalls.add(read.init)
    if (A.isReadonlyArrayEmpty(argumentsOf(read.init))) return []
    // The journal constructor forwards its caller's key. Check the supplied value at Journal.Service sites.
    if (
      file === "packages/foundation/modeling/jsonl/src/Journal.ts" &&
      read.name === "Journal" &&
      read.base.inFunction &&
      argumentAt(read.init, 0).pipe(O.flatMap(identifierName), O.contains("id"))
    )
      return []
    return [referenceSeen(read)]
  }

  const isRequestMaker = (member: ConstRead["member"]): boolean =>
    O.exists(member, ({ object, property }) => property === "RequestContext" && serviceModule(object, domainModules))

  const anonymousService = (node: Node): boolean => {
    if (node.type !== "CallExpression" || serviceCalls.has(node) || A.isReadonlyArrayEmpty(argumentsOf(node)))
      return false
    const member = O.flatMap(bareAt(node, "callee"), serviceMember)
    return isReferenceMaker(member) || isRequestMaker(member)
  }

  const isRequestDeclaration = (read: ConstRead): boolean =>
    A.isReadonlyArrayNonEmpty(argumentsOf(read.init)) && isRequestMaker(read.member)

  /** A const's initialiser, read as a declaration: a schema, a reference, a check or a factory. */
  const constSeen = (at: {
    readonly init: Node
    readonly scope: Scope
    readonly name: string
  }): ReadonlyArray<Seen> => {
    const read = constRead(at)
    if (isRequestDeclaration(read))
      return [
        requestContextSeen({
          node: read.init,
          heritage: read.init,
          base: { ...read.base, covered: true },
          name: read.base.name
        })
      ]
    if (isReferenceMaker(read.member)) return readReference(read)
    if (isCheck(read.member)) return [checkSeen(read)]
    if (handsComposer(read.call)) return [factorySeen(read)]
    if (!isSchemaValue(read.init, context) && !fromSchemaHelper(read)) return []
    return [schemaSeen(read)]
  }

  /** A block of the `@alchemy.run/domain` library: its maker, under a namespace, a picked name or its own module. */
  const isBlockCall = (call: Node): boolean =>
    isBlockCallOf({
      call,
      imports,
      isDomain: (name) => isModule(name, domainModules, context),
      moduleOf: (name) => moduleOf(name, context)
    })

  /** Whether a block's maker is a Decision's: under a namespace, from its own module, or picked by name. */
  const isDecisionCall = (call: Node): boolean =>
    O.exists(
      bareAt(call, "callee"),
      (callee) =>
        O.exists(
          memberNames(callee),
          ({ object, property }) =>
            property === "Decision" ||
            (property === "make" && O.contains(moduleOf(object, context), "@alchemy.run/domain/Decision"))
        ) ||
        identifierName(callee).pipe(
          O.flatMap((n) => HashMap.get(imports, n)),
          O.exists((entry) => O.contains(entry.imported, "Decision"))
        )
    )

  /** R3 on a block that is not a Decision and has no literal name. */
  const blockNameFindings = (at: {
    readonly call: Node
    readonly naming: ReadonlyArray<IdentityFinding>
    readonly unnamed: boolean
  }): ReadonlyArray<IdentityFinding> =>
    at.unnamed
      ? A.append(
          at.naming,
          finding({
            node: at.call,
            rule: "R3",
            message: "a block takes its name from its literal first argument",
            replace: O.none(),
            instead: "⟪block constructor⟫(⟪persisted name in quotes⟫, ⟪fields⟫, ⟪named record⟫)",
            mechanical: false
          })
        )
      : at.naming

  /** A block's record: its last argument, when it has three or more. */
  const blockRecord = (call: Node): O.Option<Node> =>
    A.length(argumentsOf(call)) >= 3 ? A.last(argumentsOf(call)) : O.none()

  /** Whether a block's record is there and names it by no composer: nothing, or a literal. */
  const isBareRecord = ({ record, slot }: { readonly record: O.Option<Node>; readonly slot: Slot }): boolean =>
    O.isSome(record) && (slot.naming === "None" || slot.naming === "Literal")

  /** A block of the `@alchemy.run/domain` library, read as a declaration named by its literal, or a Decision by its binding. */
  const blockSeen = (at: { readonly call: Node; readonly scope: Scope }): ReadonlyArray<Seen> => {
    const { call, scope } = at
    const decision = isDecisionCall(call)
    const literal = argumentAt(call, 0)
    const own = O.flatMap(literal, textOf)
    const record = blockRecord(call)
    const slot = O.match(record, { onNone: () => unnamed, onSome: slotOf(context) })
    markRecord(record)
    const name = decision ? scope.binding : own
    const declaration: Declaration = {
      kind: "Block",
      bareRecord: isBareRecord({ record, slot }),
      name,
      given: slot.given,
      naming: slot.naming,
      described: slot.naming === "None" ? describedIn(record) : slot.described,
      line: placed(call.start).line,
      exported: scope.top && O.exists(scope.binding, (n) => HashSet.has(exported, n)),
      inFunction: scope.inFunction,
      covered: true
    }
    // The block's own literal is its name: the library forces it, and a block file declares its class under the
    // block's kind (`class Event extends Domain.Event("GroupDecided", ...)`), so the class name is not compared.
    const naming = judged({ declaration, slot, node: call, verb: "named", tag: O.none() })
    const findings = blockNameFindings({ call, naming, unnamed: !decision && O.isNone(own) })
    return [Seen.Declared({ declaration, findings })]
  }

  function* importFindings(node: Node): IterableIterator<Seen> {
    const module = field(node, "source").pipe(
      O.flatMap(textOf),
      O.getOrElse(() => "")
    )
    const specifiers = list(node, "specifiers")
    if (
      !isIdentityFileImport(resolvedImport(module)) &&
      !A.some(specifiers, (specifier) => field(specifier, "imported").pipe(O.flatMap(identifierName), O.contains("$I")))
    )
      return
    const own = `${input.package.root}/src/internal/identity`
    const resolved = Str.startsWith(".")(module) ? normalizedPath(`${folderOf(file)}/${module}`) : module
    if (Str.replace(/\.ts$/, "")(resolved) !== own)
      yield Seen.Finding({
        finding: finding({
          node,
          rule: "R1",
          message: `${module} is not this package's internal/identity.ts: a package names only its own declarations`,
          instead: composerImportLine,
          replace: O.none(),
          mechanical: false
        })
      })

    const misnamed = A.filter(specifiers, (specifier) => {
      const local = O.flatMap(field(specifier, "local"), identifierName)
      const imported = O.flatMap(field(specifier, "imported"), identifierName)
      return specifier.type !== "ImportSpecifier" || !O.contains(imported, "$I") || !O.contains(local, "$I")
    })
    yield* Iterable.map(misnamed, (specifier) =>
      Seen.Finding({
        finding: finding({
          node: specifier,
          rule: "R1",
          message: "the composer is imported as { $I }, under its one name",
          replace: O.some({ node, with: composerImportLine }),
          mechanical: true
        })
      })
    )
  }

  const rememberIdentifier = (node: Node): void => {
    const identifier = O.flatMap(propertyIn(node, "identifier"), bareAt("value"))
    if (O.isSome(identifier) && O.contains(composerVerb(identifier.value, context), "id"))
      identifierRecords.set(identifier.value, node)
  }

  // A hand-written identifier, wherever it is written: the declarations' own records are taken off later.
  const rememberAnnotation = (node: Node): void => {
    const callee = bareAt(node, "callee")
    const verb = O.flatMap(callee, memberProperty)
    if (!O.exists(verb, (key) => A.contains(["annotate", "annotateEncoded", "annotateKey"], key))) return
    const receiver = callee.pipe(O.flatMap(bareAt("object")), O.map(resolve))
    if (!O.exists(receiver, ordinaryReceiver)) markRecord(A.last(argumentsOf(node)))
  }

  /** R2 and R1 on one node, wherever it stands; and the names given. */
  function* generalSeen(at: { readonly node: Node; readonly parent: O.Option<Node> }): IterableIterator<Seen> {
    const { node, parent } = at
    const refuse: {
      (message: string, instead: string): (rule: IdentityRule) => Seen
      (rule: IdentityRule, message: string, instead: string): Seen
    } = dual(3, (rule: IdentityRule, message: string, instead: string): Seen =>
      Seen.Finding({ finding: finding({ node, rule, message, instead, replace: O.none(), mechanical: false }) })
    )
    const composerReexport = (): Seen | undefined => {
      const message = "the package composer cannot be re-exported"
      if (
        node.type === "ExportAllDeclaration" &&
        field(node, "source").pipe(
          O.flatMap(textOf),
          O.exists((module) => isIdentityFileImport(resolvedImport(module)))
        )
      )
        return refuse("R1", message, "export { ⟪public declaration names⟫ } from ⟪declaring module⟫")
      if (
        node.type === "ExportSpecifier" &&
        O.exists(field(node, "local"), (local) => O.contains(identifierName(local), "$I"))
      )
        return refuse("R1", message, composerImportLine)
      return undefined
    }
    const uncalledComposerVerb = (): Seen | undefined => {
      if (node.type !== "MemberExpression") return undefined
      const object = O.flatMap(bareAt(node, "object"), identifierName)
      if (!O.exists(object, isComposer(context))) return undefined
      const call = O.filter(parent, (above) => above.type === "CallExpression")
      if (
        call.pipe(
          O.flatMap(bareAt("callee")),
          O.exists((callee) => callee.start === node.start)
        )
      )
        return undefined
      return refuse(
        "R1",
        "call the composer verb where it names the declaration",
        "$I.id(⟪declaration name in quotes⟫)"
      )
    }
    yield* A.fromNullishOr(composerReexport())
    yield* A.fromNullishOr(uncalledComposerVerb())

    if (node.type === "ObjectExpression") rememberIdentifier(node)
    // Refuse anonymous key creation, including calls nested in objects, returns and static fields.
    if (anonymousService(node))
      yield refuse(
        "R5",
        "a service key needs a named declaration",
        "Extract a named class or const and compose its key"
      )
    if (requestCall(node)) {
      yield O.fromUndefinedOr(requestKeys.get(node)).pipe(
        O.match({
          onNone: () =>
            refuse("R7", "$I.requestContext belongs in a request context key", "Use $I.id for ordinary service keys"),
          onSome: (name) => Seen.Name({ literal: node, given: { name, line: placed(node.start).line } })
        })
      )
    }
    const verb = composerVerb(node, context)
    const description = (): Seen | undefined => {
      if (O.isSome(verb) && verb.value !== "id") {
        const record = recordArgumentOf({ call: node, verb: verb.value })
        const description = O.flatMap(record, (r) => O.flatMap(propertyIn(r, "description"), bareAt("value")))
        if (
          description.pipe(
            O.flatMap(textOf),
            O.exists((text) => Str.isEmpty(Str.trim(text)))
          )
        )
          return Seen.Finding({
            finding: finding({
              node,
              rule: "R6",
              message: "write a nonblank description of this declaration",
              replace: O.map(description, (node) => ({ node, with: "⟪quoted description⟫" })),
              mechanical: false
            })
          })
      }
      return undefined
    }
    yield* A.fromNullishOr(description())

    const identifier = (): Seen | undefined => {
      if (O.contains(verb, "id") && !HashSet.has(idPositions, node.start))
        return refuse(
          "R7",
          "$I.id belongs in an identifier argument",
          O.fromUndefinedOr(identifierRecords.get(node)).pipe(
            O.match({
              onSome: withoutIdentifier,
              onNone: () => "Use the declaration’s identifier argument: ⟪constructor⟫($I.id(⟪class name in quotes⟫))"
            })
          )
        )
      return undefined
    }
    yield* A.fromNullishOr(identifier())

    const application = namedApplication(node, context)
    const applicationName = (): Seen | undefined => {
      if (O.isSome(application)) {
        const name = O.flatMap(argumentAt(node, 0), textOf)
        if (O.isNone(name))
          return refuse(
            "R2",
            "a name is a string literal in its place",
            "⟪named composer record⟫(⟪block name in quotes⟫)"
          )
        else if (!HashSet.has(sharedWireNames, node.start))
          return Seen.Name({
            literal: O.getOrElse(argumentAt(node, 0), () => node),
            given: { name: name.value, line: placed(node.start).line }
          })
      }
      return undefined
    }
    yield* A.fromNullishOr(applicationName())

    const namedInner =
      O.contains(verb, "named") &&
      O.exists(parent, (above) => O.exists(namedApplication(above, context), (inner) => inner.start === node.start))
    const namedPlacement = (): Seen | undefined => {
      if (
        (O.contains(verb, "named") || O.isSome(application)) &&
        !namedInner &&
        !O.exists(
          parent,
          (above) =>
            above.type === "CallExpression" &&
            (isBlockCall(above) || encodedAnnotation(above)) &&
            O.exists(A.last(argumentsOf(above)), (arg) => arg.start === node.start)
        )
      ) {
        return refuse(
          "R7",
          "$I.named belongs in a block record or a schema's encoded annotation",
          O.match(recordArgumentOf({ call: node, verb: "named" }), {
            onSome: sourceOf,
            onNone: () => "{ ⟪existing annotation fields⟫ }"
          })
        )
      }
      return undefined
    }
    yield* A.fromNullishOr(namedPlacement())

    const checkAnnotation = (): Seen | undefined => {
      const maker = O.flatMap(bareAt(node, "callee"), memberNames)
      if (
        O.exists(maker, ({ object, property }) => isModule(object, [schemaModule], context) && checkMaker(property))
      ) {
        const annotation = O.flatMap(maker, ({ property }) => argumentAt(node, checkRecordIndex(property)))
        markRecord(annotation)
        if (
          O.exists(
            annotation,
            (record) => record.type !== "ObjectExpression" || O.isSome(propertyIn(record, "identifier"))
          )
        )
          return refuse(
            "R6",
            "a check takes a plain record without a name",
            O.match(annotation, {
              onSome: (r) =>
                r.type === "ObjectExpression" ? withoutIdentifier(r) : "{ ⟪existing check annotations⟫ }",
              onNone: () => "{ ⟪existing check annotations⟫ }"
            })
          )
      }
      return undefined
    }
    yield* A.fromNullishOr(checkAnnotation())

    const givenName = (): Seen | undefined => {
      if (O.isSome(verb) && !namedInner) {
        const nameNode = nameArgumentOf({ call: node, verb: verb.value })
        const name = O.flatMap(nameNode, textOf)
        if (O.isSome(name) && !HashSet.has(sharedWireNames, node.start)) {
          return Seen.Name({
            literal: O.getOrElse(nameNode, () => node),
            given: { name: name.value, line: placed(node.start).line }
          })
        }
      }
      return undefined
    }
    yield* A.fromNullishOr(givenName())

    function* factoryName(): IterableIterator<Seen> {
      // A factory handed the composer gives a name too.
      const isPipe = bareAt(node, "callee").pipe(
        O.flatMap(identifierName),
        O.exists((name) => name === "pipe")
      )
      if (
        node.type === "CallExpression" &&
        !isPipe &&
        O.exists(argumentAt(node, 0), (first) => O.exists(identifierName(first), isComposer(context)))
      ) {
        const second = argumentAt(node, 1)
        const name = O.flatMap(second, textOf)
        if (O.isNone(name))
          yield Seen.Finding({
            finding: finding({
              node,
              rule: "R2",
              message:
                'a factory takes the composer first and the name second, as a string literal: factory($I, "X", ...)',
              instead: "const ⟪declaration name⟫ = ⟪factory⟫($I, ⟪same name in quotes⟫, ⟪remaining arguments⟫)",
              replace: O.none(),
              mechanical: false
            })
          })
        else
          yield Seen.Name({
            literal: O.getOrElse(second, () => node),
            given: { name: name.value, line: placed(node.start).line }
          })
      }
    }
    yield* factoryName()

    const writtenName = (): Seen | undefined => {
      // A verb whose name is not a literal: the declaration reads it when the call names one; a call nested elsewhere is read here.
      const pipeableNamed = O.contains(verb, "named") && A.length(argumentsOf(node)) === 1
      if (
        O.isSome(verb) &&
        !pipeableNamed &&
        nameArgumentOf({ call: node, verb: verb.value }).pipe(O.flatMap(textOf), O.isNone)
      )
        return Seen.Finding({
          finding: finding({
            node,
            rule: "R2",
            message: "a name is a string literal in its place, never a value or a template with a hole",
            instead:
              "Use the declaration name in the call: " +
              sourceOf(node) +
              " → replace the name argument with ⟪declaration name in quotes⟫",
            replace: O.map(nameArgumentOf({ call: node, verb: verb.value }), (arg) => ({
              node: arg,
              with: declarationNames.pipe(
                HashMap.get(node.start),
                O.match({
                  onSome: quoted,
                  onNone: () => "⟪declaration name in quotes⟫"
                })
              )
            })),
            mechanical: false
          })
        })
      return undefined
    }
    yield* A.fromNullishOr(writtenName())

    const composerReference = (): Seen | undefined => {
      // The composer's own name used anywhere but a verb's object or a factory's first argument.
      if (
        node.type === syntaxNodeTypes.Identifier &&
        O.exists(identifierName(node), (name) => name === "$I" && isComposer(name, context))
      ) {
        const allowed = O.exists(parent, (above) => {
          if (above.type === "MemberExpression")
            return (
              above["computed"] !== true &&
              O.exists(memberProperty(above), (p) => A.contains(["id", "annotate", "named", "requestContext"], p))
            )
          if (above.type === "CallExpression")
            return (
              O.exists(argumentAt(above, 0), (first) => first.start === node.start) &&
              !O.exists(bareAt(above, "callee"), (c) => O.exists(identifierName(c), (n) => n === "pipe"))
            )
          return above.type === "ImportSpecifier"
        })
        if (!allowed)
          return Seen.Finding({
            finding: finding({
              node,
              rule: "R1",
              message:
                "the composer is used as $I.id, $I.requestContext, $I.annotate, $I.named or a factory's first argument, never aliased, destructured, indexed or piped",
              instead: composerImportLine,
              replace: O.none(),
              mechanical: false
            })
          })
      }
      return undefined
    }
    yield* A.fromNullishOr(composerReference())

    const makerReference = (): Seen | undefined => {
      if (!isIdentityFile && HashMap.size(makers) !== 0 && takesMaker(node))
        return Seen.Finding({
          finding: finding({
            node,
            rule: "R1",
            message: "only src/internal/identity.ts calls Identity.make: import $I from it",
            replace: O.none(),
            instead: composerImportLine,
            mechanical: false
          })
        })
      return undefined
    }
    yield* A.fromNullishOr(makerReference())

    if (node.type === "ImportDeclaration") yield* importFindings(node)
    if (node.type === "CallExpression") rememberAnnotation(node)
  }

  /** R3 on a composer called inside a function for no declaration of its own, added to what the walk saw. */
  const helperNaming = (at: {
    readonly node: Node
    readonly scope: Scope
    readonly general: ReadonlyArray<Seen>
  }): ReadonlyArray<Seen> => {
    const { node, scope, general } = at
    return scope.inFunction &&
      O.isSome(composerVerb(node, context)) &&
      !HashMap.has(declarationNames, node.start) &&
      !HashSet.has(sharedWireNames, node.start)
      ? A.append(
          general,
          Seen.Finding({
            finding: finding({
              node,
              rule: "R3",
              message: "a helper cannot give each caller the same name; name the schema in its declaration",
              replace: O.none(),
              instead:
                "const ⟪caller name⟫ = ⟪unnamed schema⟫.pipe($I.annotate(⟪caller name in quotes⟫, { description: ⟪quoted description⟫ }))",
              mechanical: false
            })
          })
        )
      : general
  }

  /** The scope of a node's children that bind nothing: inside a function when the node is one. */
  const innerScope = ({ node, scope }: WalkAt): Scope => ({
    binding: O.none(),
    exported: false,
    // A static field initializer runs once for its class. A function inside it can still run per caller.
    inFunction:
      scope.inFunction ||
      (A.contains(functionTypes, node.type) && !(node.type === "PropertyDefinition" && node["static"] === true)),
    top: false
  })

  /** Every child of `node`, walked in `scope`. */
  const walkChildren = ({ node, scope }: { readonly node: Node; readonly scope: Scope }): ReadonlyArray<Seen> =>
    A.flatMap(children(node), (child) => walk({ node: child, scope, parent: O.some(node) }))

  /** A schema value that a public name reaches, read where it stands, added to what the walk saw. */
  const publicSeen = ({
    at,
    local
  }: {
    readonly at: WalkAt
    readonly local: ReadonlyArray<Seen>
  }): ReadonlyArray<Seen> => {
    const { node, scope } = at
    const publicName = O.fromUndefinedOr(reachable.get(bare(node)))
    return O.isSome(publicName) &&
      O.exists(at.parent, (parent) => parent.type !== "VariableDeclarator" && !A.contains(wrappers, parent.type)) &&
      isSchemaValue(bare(node), context)
      ? A.appendAll(local, constSeen({ init: bare(node), scope: { ...scope, exported: true }, name: publicName.value }))
      : local
  }

  /** A namespace: its body is reachable when the namespace is exported. */
  const moduleWalk = ({ at, own, inner }: WalkStep): ReadonlyArray<Seen> => {
    const { node, scope } = at
    const reachable =
      scope.exported ||
      (scope.top &&
        field(node, "id").pipe(
          O.flatMap(identifierName),
          O.exists((name) => HashSet.has(exported, name))
        ))
    return A.appendAll(own, walkChildren({ node, scope: { ...inner, exported: reachable } }))
  }

  // Only these two adapters return an existing key directly from a parameter.
  // ConfigFile.Service callers supply the identity. Effect Tool owns the handler id.
  const forwardedKey = ({ name, init }: { readonly name: string; readonly init: Node }): O.Option<Node> => {
    if (init.type !== "ArrowFunctionExpression") return O.none()
    if (file === "packages/foundation/capability/config-file/src/ConfigFile.schema.ts" && name === "Service")
      return bareAt(init, "body").pipe(O.flatMap(forwardedParameter("id")))
    if (file === "packages/foundation/capability/mcp-kit/src/SanitizedSpan.ts" && name === "toolHandlerKey")
      return forwardedParameter("toolId")(init)
    return O.none()
  }

  const forwardedParameter =
    (parameter: string) =>
    (arrow: Node): O.Option<Node> => {
      if (
        arrow.type !== "ArrowFunctionExpression" ||
        !A.head(list(arrow, "params")).pipe(O.flatMap(identifierName), O.contains(parameter))
      )
        return O.none()
      return bareAt(arrow, "body").pipe(
        O.filter((call) => call.type === "CallExpression" && argumentsOf(call).length === 1),
        O.filter((call) => argumentAt(call, 0).pipe(O.flatMap(identifierName), O.contains(parameter))),
        O.filter((call) =>
          bareAt(call, "callee").pipe(
            O.flatMap(serviceMember),
            O.exists(({ object, property }) => property === "Service" && serviceModule(object, [contextModule]))
          )
        )
      )
    }

  /** A const's declarator: its initialiser read as a declaration, then walked with the const's binding. */
  const declaratorWalk = ({ at, own, inner }: WalkStep): ReadonlyArray<Seen> => {
    const { node, scope } = at
    const name = O.flatMap(field(node, "id"), identifierName)
    const init = bareAt(node, "init")
    const binding = O.all({ name, init })
    const forwarded = O.flatMap(binding, forwardedKey)
    if (O.isSome(forwarded)) serviceCalls.add(forwarded.value)
    const declared = O.match(binding, {
      onNone: () => [],
      onSome: ({ init: value, name: bound }) =>
        value.type === "ClassExpression" || (value.type === "CallExpression" && isBlockCall(value))
          ? []
          : constSeen({ init: value, scope, name: bound })
    })
    const bound: Scope = {
      ...inner,
      binding: name,
      top: scope.top,
      exported: scope.exported || (scope.top && O.exists(name, (n) => HashSet.has(exported, n))),
      inFunction: scope.inFunction
    }
    return A.appendAll(
      A.appendAll(own, declared),
      A.flatMap(children(node), (child) =>
        walk({
          node: child,
          scope: O.exists(init, (i) => i.start === bare(child).start) ? bound : inner,
          parent: O.some(node)
        })
      )
    )
  }

  /** A class: its heritage read as a declaration, then walked with the class's name. */
  const classWalk = ({ at, own, inner }: WalkStep): ReadonlyArray<Seen> => {
    const { node, scope } = at
    const named = field(node, "id").pipe(
      O.flatMap(identifierName),
      O.orElse(() => scope.binding)
    )
    const classScope: Scope = { ...scope, binding: named }
    return A.appendAll(
      A.appendAll(own, classSeen({ node, scope: classScope })),
      A.flatMap(children(node), (child) =>
        walk({
          node: child,
          scope: O.exists(bareAt(node, "superClass"), (s) => s.start === bare(child).start)
            ? { ...inner, binding: named, inFunction: scope.inFunction }
            : inner,
          parent: O.some(node)
        })
      )
    )
  }

  /** How the walk goes on below a node, by the node's type. */
  const walkByType: R.ReadonlyRecord<string, (step: WalkStep) => ReadonlyArray<Seen>> = {
    ExportNamedDeclaration: ({ at, own }) =>
      A.appendAll(own, walkChildren({ node: at.node, scope: { ...at.scope, exported: at.scope.top } })),
    TSModuleDeclaration: moduleWalk,
    TSModuleBlock: ({ at, own, inner }) =>
      A.appendAll(own, walkChildren({ node: at.node, scope: { ...inner, top: at.scope.exported } })),
    VariableDeclaration: ({ at, own }) => A.appendAll(own, walkChildren(at)),
    VariableDeclarator: declaratorWalk,
    ClassDeclaration: classWalk,
    ClassExpression: classWalk
  }

  /** Below any other node: a block call read as a declaration, a wrapper keeping its binding, else a new scope. */
  const otherWalk = ({ at, own, inner }: WalkStep): ReadonlyArray<Seen> => {
    const { node, scope } = at
    if (node.type === "CallExpression" && isBlockCall(node))
      return A.appendAll(A.appendAll(own, blockSeen({ call: node, scope })), walkChildren({ node, scope: inner }))
    // What only wraps an expression keeps its binding.
    if (A.contains(wrappers, node.type)) return A.appendAll(own, walkChildren(at))
    return A.appendAll(own, walkChildren({ node, scope: inner }))
  }

  const walk = (at: WalkAt): ReadonlyArray<Seen> => {
    const { node, scope } = at
    const general = A.fromIterable(generalSeen({ node, parent: at.parent }))
    const local = helperNaming({ node, scope, general })
    const inner = innerScope(at)
    if (node.type === "Program") return walkChildren({ node, scope: { ...scope, top: true } })
    const step: WalkStep = { at, own: publicSeen({ at, local }), inner }
    return O.match(R.get(walkByType, node.type), {
      onNone: () => otherWalk(step),
      onSome: (next) => next(step)
    })
  }

  const seen = walk({
    node: program,
    scope: { binding: O.none(), exported: false, inFunction: false, top: true },
    parent: O.none()
  })
  const declared = A.filter(seen, Seen.$is("Declared"))
  const loose = A.map(A.filter(seen, Seen.$is("Finding")), (one) => one.finding)
  const isMakerSource = input.package.isMakerSource?.(file) === true
  const written = A.filterMap(
    annotationRecords,
    Filter.fromPredicateOption((record) => {
      const identifier = propertyIn(record, "identifier")
      if (O.isNone(identifier)) return O.none()
      // The composer writes id(name) from its validated name in the resolved implementation module.
      const generated =
        isMakerSource &&
        O.exists(
          bareAt(identifier.value, "value"),
          (value) =>
            value.type === "CallExpression" &&
            bareAt(value, "callee").pipe(O.flatMap(identifierName), O.contains("id")) &&
            A.length(argumentsOf(value)) === 1 &&
            argumentAt(value, 0).pipe(O.flatMap(identifierName), O.contains("name"))
        )
      return generated
        ? O.none()
        : O.some(
            finding({
              node: record,
              rule: "R5",
              message: "a hand-written identifier in an annotation record: a name comes from the composer",
              replace: O.some({ node: record, with: withoutIdentifier(record) }),
              mechanical: false
            })
          )
    })
  )
  const names = A.filter(seen, Seen.$is("Name"))
  // R4: a name given twice in this file, or given already in the package.
  const [, duplicates] = A.mapAccum(names, input.seen, (previously, { given, literal }) => {
    const before = HashMap.get(previously, given.name)
    if (O.isNone(before))
      return [HashMap.set(previously, given.name, `${file}:${given.line}`), O.none<IdentityFinding>()]
    return [
      previously,
      O.some(
        finding({
          rule: "R4",
          node: literal,
          replace: O.some({ node: literal, with: `⟪quoted name ending in ${given.name}⟫` }),
          message: `the name ${quoted(given.name)} is given already, at ${before.value}; choose an unused PascalCase prefix for this declaration`,
          mechanical: false
        })
      )
    ]
  })
  const byLine = Order.mapInput(Order.Number, (found: IdentityFinding) => found.line)
  return {
    declarations: A.map(declared, (item) => item.declaration),
    findings: A.sort(
      A.flatten([A.flatMap(declared, (item) => item.findings), loose, written, A.getSomes(duplicates)]),
      byLine
    ),
    names: A.map(names, (one) => one.given),
    unread: O.none()
  }
}

/**
 * R1 on the package composer: the one `import * as Identity` namespace import, then `export const $I = Identity.make("<the package.json name>")`, and
 * nothing else.
 *
 *
 * @category converting
 */
export const readIdentityFile = (input: {
  readonly source: string
  readonly packageName: string
}): ReadonlyArray<IdentityFinding> => {
  const parsed = parseSync("identity.ts", input.source)
  const program: unknown = parsed.program
  const instead = `import * as Identity from "@beep/identity/Identity"\n  export const $I = Identity.make(${quoted(input.packageName)})`
  const lineAt = linesOf(input.source)
  const textAt = (node: Node) =>
    A.head(Str.split(Str.slice(node.start, node.end)(input.source), "\n")).pipe(
      O.getOrElse(() => ""),
      Str.trim
    )
  /** A refusal at a statement, or at the top of the file when there is none to point at. */
  const refuse = (at: { readonly message: string; readonly node: O.Option<Node> }): IdentityFinding => ({
    rule: "R1",
    line: O.match(at.node, { onNone: () => 1, onSome: (node) => lineAt(node.start) }),
    text: O.match(at.node, { onNone: () => "", onSome: textAt }),
    instead,
    message: at.message,
    mechanical: true
  })
  if (!isNode(program) || !A.isReadonlyArrayEmpty(parsed.errors))
    return [refuse({ message: "src/internal/identity.ts does not parse", node: O.none() })]
  const statements = A.filter(list(program, "body"), (statement) => statement.type !== "ImportDeclaration")
  const identityImports = HashMap.filter(importsOf(program), (imported) => isIdentityModule(imported.module))
  const oneStatement = `src/internal/identity.ts is one statement: export const $I = Identity.make("<package.json name>")`
  const one = (statement: Node): ReadonlyArray<IdentityFinding> => {
    const declarator = field(statement, "declaration").pipe(
      O.filter((d) => d.type === "VariableDeclaration" && d["kind"] === "const"),
      O.flatMap((d) => (A.length(list(d, "declarations")) === 1 ? A.head(list(d, "declarations")) : O.none()))
    )
    const call = declarator.pipe(
      O.flatMap(bareAt("init")),
      O.filter((init) => init.type === "CallExpression")
    )
    const isMake = call.pipe(
      O.flatMap(bareAt("callee")),
      O.exists(
        (callee) =>
          O.exists(
            memberNames(callee),
            ({ object, property }) => property === "make" && HashMap.has(identityImports, object)
          ) ||
          O.exists(identifierName(callee), (name) =>
            identityImports.pipe(
              HashMap.get(name),
              O.exists((i) => O.contains(i.imported, "make"))
            )
          )
      )
    )
    const named$I = declarator.pipe(
      O.flatMap(field("id")),
      O.exists((id) => O.contains(identifierName(id), "$I"))
    )
    const oneArgument = call.pipe(O.match({ onNone: () => [], onSome: argumentsOf }), A.length) === 1
    if (statement.type !== "ExportNamedDeclaration" || !named$I || !isMake || !oneArgument)
      return [refuse({ message: oneStatement, node: O.some(statement) })]
    const literal = call.pipe(O.flatMap(argumentAt(0)), O.flatMap(textOf))
    if (O.contains(literal, input.packageName)) return []
    return [
      refuse({
        message: O.match(literal, {
          onNone: () => "the package name is a string literal",
          onSome: (written) =>
            `the composer names ${quoted(written)}, and package.json names ${quoted(input.packageName)}`
        }),
        node: O.some(statement)
      })
    ]
  }
  const canonical = A.some(
    list(program, "body"),
    (statement) =>
      statement.type === "ImportDeclaration" &&
      field(statement, "source").pipe(O.flatMap(textOf), O.exists(isIdentityModule)) &&
      list(statement, "specifiers").length === 1 &&
      A.some(
        list(statement, "specifiers"),
        (specifier) =>
          specifier.type === "ImportNamespaceSpecifier" &&
          field(specifier, "local").pipe(O.flatMap(identifierName), O.contains("Identity"))
      )
  )
  if (!canonical || list(program, "body").length !== 2 || A.length(statements) !== 1)
    return [refuse({ message: `${oneStatement}; it has ${A.length(statements)}`, node: A.get(statements, 1) })]
  return A.flatMap(statements, one)
}

const makerImports = (at: {
  readonly file: string
  readonly package: PackageOf
  readonly imports: ReturnType<typeof importsOf>
}) =>
  HashMap.filter(at.imports, (entry) => {
    const alias = at.package.imports?.[entry.module]
    const module = typeof alias === "string" ? alias : entry.module
    if (isIdentityModule(module)) return true
    if (!Str.startsWith(".")(module) || at.package.isMakerSource === undefined) return false
    const base = typeof alias === "string" ? at.package.root : folderOf(at.file)
    return at.package.isMakerSource(base + "/" + module)
  })

/** Recognises a maker at its use or where it is taken from a namespace for an alias. */
const makerIn = (at: {
  readonly imports: ReturnType<typeof importsOf>
  readonly bindings: ReturnType<typeof bindingsOf>
}) => {
  const { imports } = at
  const imported = (node: Node) => O.flatMap(at.bindings.unboundName(node), (name) => HashMap.get(imports, name))
  const namespace = (node: Node) => O.exists(imported(node), (entry) => entry.namespace)
  return (node: Node): boolean => {
    if (node.type === "MemberExpression")
      return O.contains(memberProperty(node), "make") && O.exists(bareAt(node, "object"), namespace)
    if (node.type === "VariableDeclarator") {
      const id = field(node, "id")
      return (
        O.exists(id, (n) => n.type === "ObjectPattern" && O.isSome(propertyIn(n, "make"))) &&
        O.exists(bareAt(node, "init"), namespace)
      )
    }
    return (
      node.type === "CallExpression" &&
      O.exists(bareAt(node, "callee"), (callee) =>
        O.exists(imported(callee), (entry) => O.contains(entry.imported, "make"))
      )
    )
  }
}
