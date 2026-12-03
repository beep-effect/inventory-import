/**
 * Checks declarations against the identity rules in one source file.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"

import type { Chain, Context, Slot, Step } from "./identityChains.ts"
import {
  blockMakers,
  chainOf,
  checkMaker,
  checkRecordIndex,
  classMakers,
  composerVerb,
  contextModule,
  describedIn,
  domainModules,
  folderOf,
  isComposer,
  isIdentityFileImport,
  isIdentityModule,
  isModule,
  isSchemaValue,
  middlewareModules,
  modelModule,
  moduleOf,
  nameArgumentOf,
  namedApplication,
  namedIn,
  normalised,
  preservesName,
  recordArgumentOf,
  relativePath,
  schemaModule,
  slotOf,
  unnamed
} from "./identityChains.ts"
import type { Declaration, Given, IdentityFinding, IdentityRead, IdentityRule, PackageOf } from "./identityModels.ts"
import { DeclarationKind } from "./identityModels.ts"
import type { Node } from "./identitySyntax.ts"
import {
  argumentAt,
  argumentsOf,
  bare,
  bareAt,
  bindingsOf,
  children,
  field,
  identifierOf,
  importsOf,
  isNode,
  keepSome,
  linesOf,
  list,
  memberNames,
  ordinaryReceiver,
  propertyIn,
  propertyOf,
  textOf,
  wrappers
} from "./identitySyntax.ts"

export const quoted = (name: string): string => `"${name}"`

/** What a check const's name gives: `isEven` is `Even`, `notNegative` is `NotNegative`. */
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

/** What one file is read with, besides its text. */
export interface IdentityInput {
  /** The file, from the root. */
  readonly file: string
  readonly source: string
  readonly package: PackageOf
  /** The names the package's files read before this one gave, each with where: `file:line`. */
  readonly seen: HashMap.HashMap<string, string>
}

/** Where a node stands for the declarations: what it is bound to, whether it is exported, whether in a function. */
export interface Scope {
  readonly binding: O.Option<string>
  readonly exported: boolean
  readonly inFunction: boolean
  readonly top: boolean
}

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
        return O.match(O.flatMap(bareAt(statement, "declaration"), identifierOf), { onNone: () => [], onSome: A.of })
      if (statement.type !== "ExportNamedDeclaration" || statement["exportKind"] === "type") return []
      if (O.isSome(field(statement, "source"))) return []
      const declared = O.match(field(statement, "declaration"), {
        onNone: () => [],
        onSome: (declaration): ReadonlyArray<string> =>
          declaration.type === "VariableDeclaration"
            ? A.flatMap(list(declaration, "declarations"), (declarator) =>
                O.match(O.flatMap(field(declarator, "id"), identifierOf), { onNone: () => [], onSome: A.of })
              )
            : O.match(O.flatMap(field(declaration, "id"), identifierOf), { onNone: () => [], onSome: A.of })
      })
      const listed = A.flatMap(list(statement, "specifiers"), (specifier) =>
        specifier["exportKind"] === "type"
          ? []
          : O.match(O.flatMap(field(specifier, "local"), identifierOf), { onNone: () => [], onSome: A.of })
      )
      return A.appendAll(declared, listed)
    })
  )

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
      unread: O.some(O.match(firstError, { onNone: () => "no program", onSome: (error) => error.message }))
    }
  const imports = importsOf(program)
  const resolvedImport = (module: string) =>
    Str.replace(/\.ts$/, "")(Str.startsWith(".")(module) ? normalised(`${folderOf(file)}/${module}`) : module)
  const ownImport = (module: string) => resolvedImport(module) === `${input.package.root}/src/internal/identity`
  const composerImport = A.findFirst(
    HashMap.toEntries(imports),
    ([, imported]) => ownImport(imported.module) && O.contains(imported.imported, "$I")
  )
  const bindings = bindingsOf(program)
  const makers = makerImports({ file, package: input.package, imports })
  const takesMaker = makerIn({ imports: makers, bindings })
  const { resolve } = bindings
  const context: Context = { resolve, imports, composer: O.map(composerImport, ([local]) => local) }
  const exported = exportedNames(program)
  let reachable = HashMap.empty<Node, string>()
  const memberValue = (at: {
    readonly object: Node
    readonly key: string
    readonly seen: HashSet.HashSet<Node>
  }): O.Option<Node> => {
    const object = resolve(at.object)
    if (HashSet.has(at.seen, object)) return O.none()
    const seen = HashSet.add(at.seen, object)
    if (object.type === "MemberExpression") {
      const inner = O.flatMap(bareAt(object, "object"), (base) =>
        O.flatMap(propertyOf(object), (key) => memberValue({ object: base, key, seen }))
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
          O.contains(
            O.orElse(identifierOf(k), () => textOf(k)),
            at.key
          )
        )
      )
        return bareAt(property, "value")
    }
    return O.none()
  }
  const expose = (at: { readonly node: Node; readonly name: string }): void => {
    const value = resolve(at.node)
    if (HashMap.has(reachable, value)) return
    reachable = HashMap.set(reachable, value, at.name)
    if (value.type === "MemberExpression") {
      const member = O.flatMap(bareAt(value, "object"), (object) =>
        O.flatMap(propertyOf(value), (key) => memberValue({ object, key, seen: HashSet.empty() }))
      )
      if (O.isSome(member)) expose({ node: member.value, name: at.name })
    }
    if (value.type === "ArrayExpression")
      for (const element of list(value, "elements")) expose({ node: element, name: "" })
    if (value.type === "SpreadElement") O.map(bareAt(value, "argument"), (node) => expose({ node, name: "" }))
    if (value.type === "ObjectExpression")
      for (const prop of list(value, "properties")) {
        const entry = bareAt(prop, prop.type === "SpreadElement" ? "argument" : "value")
        const key = O.flatMap(field(prop, "key"), (k) => O.orElse(identifierOf(k), () => textOf(k)))
        if (O.isSome(entry)) expose({ node: entry.value, name: O.getOrElse(key, () => "") })
      }
  }
  const exposeExports = (body: Node): void => {
    const names = exportedNames(body)
    for (const statement of list(body, "body")) {
      const decl = O.getOrElse(bareAt(statement, "declaration"), () => statement)
      if (statement.type === "ExportDefaultDeclaration") expose({ node: decl, name: "" })
      for (const binding of list(decl, "declarations")) {
        const name = O.flatMap(field(binding, "id"), identifierOf)
        const init = bareAt(binding, "init")
        if (O.isSome(name) && HashSet.has(names, name.value) && O.isSome(init))
          expose({ node: init.value, name: name.value })
      }
      if (
        decl.type === "TSModuleDeclaration" &&
        O.exists(O.flatMap(field(decl, "id"), identifierOf), (n) => HashSet.has(names, n))
      )
        O.map(field(decl, "body"), exposeExports)
    }
  }
  exposeExports(program)
  let declarationNames = HashMap.empty<number, string>()
  let annotationRecords = HashSet.empty<Node>()
  const markRecord = (record: O.Option<Node>): void => {
    if (O.isSome(record)) annotationRecords = HashSet.add(annotationRecords, resolve(record.value))
  }
  let identifierRecords = HashMap.empty<Node, Node>()
  const idPositions = A.empty<number>()
  const sharedWireNames = A.empty<number>()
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
    const name = Str.capitalize(O.getOrElse(expected, () => ""))
    if (O.isSome(slot.node) && O.isSome(expected))
      declarationNames = HashMap.set(declarationNames, slot.node.value.start, name)
    const findings: Array<IdentityFinding> = []
    const call = (bound: string) => {
      const written = Str.isEmpty(bound) ? "⟪choose a declaration name⟫" : quoted(bound)
      return at.verb === "id"
        ? `$I.id(${written})`
        : `$I.${at.verb}(${written}, { description: ⟪write a quoted description⟫ })`
    }
    if (at.verb === "id" && O.isSome(slot.node) && O.contains(composerVerb(slot.node.value, context), "id"))
      idPositions.push(slot.node.value.start)
    if (
      slot.naming === "composer" &&
      O.exists(slot.node, (node) => {
        const verb = composerVerb(node, context)
        return O.isSome(verb) && verb.value !== at.verb
      })
    )
      findings.push(
        finding({
          node: at.node,
          rule: "R7",
          message: "this declaration takes $I." + at.verb,
          replace: O.none(),
          instead: call(name),
          mechanical: false
        })
      )
    if (slot.naming === "composer") {
      // A name that is not a literal is R2's, said once where the verb is called (generalSeen).
      if (
        O.isSome(slot.given) &&
        O.isSome(expected) &&
        !O.contains(slot.given, name) &&
        !(Str.endsWith(name)(slot.given.value) && HashMap.has(input.seen, name))
      )
        findings.push(
          finding({
            node: O.getOrElse(slot.nameNode, () => at.node),
            ...(Str.endsWith(name)(slot.given.value) && HashMap.has(input.seen, name) === false
              ? { prefixFor: name }
              : {}),
            rule: "R3",
            message: `the name ${quoted(O.getOrElse(slot.given, () => ""))} is not the name of what it names, ${name}`,
            replace: O.map(slot.nameNode, (node) => ({ node, with: quoted(name) })),
            mechanical: false
          })
        )
    } else if (declaration.covered) {
      const differs = O.isSome(slot.given) && O.isSome(expected) && !O.contains(slot.given, name)
      const noName = O.isNone(expected)
      const needsDescription =
        slot.naming === "none" &&
        at.verb !== "id" &&
        declaration.described === "missing" &&
        !DeclarationKind.is.service(declaration.kind) &&
        !DeclarationKind.is.reference(declaration.kind) &&
        !DeclarationKind.is.middleware(declaration.kind)
      const why =
        slot.naming === "old-composer"
          ? "takes its name from the composer this package replaces"
          : slot.naming === "literal"
            ? "has a name written by hand"
            : "is not named"
      const decided = noName
        ? "; it has no name of its own to take one from"
        : differs
          ? `; the name written, ${quoted(O.getOrElse(slot.given, () => ""))}, is not ${name}`
          : declaration.inFunction
            ? "; it is built inside a function, so every call makes one more of the same name"
            : needsDescription
              ? "; it has no description to give with its name"
              : ""
      const repair = (): O.Option<{ readonly node: Node; readonly with: string }> => {
        if (noName) return O.none()
        if (at.verb === "annotate") {
          const schema = DeclarationKind.is.opaque(declaration.kind)
            ? O.getOrElse(argumentAt(at.node, 0), () => at.node)
            : at.node
          const chain = chainOf(schema, context)
          const step = A.findLast(
            chain.steps,
            (step) => step.name === "annotate" || step.slot.naming === "old-composer"
          )
          const record = O.flatMap(step, (step) => A.last(argumentsOf(step.node)))
          if (O.isSome(step) && O.isSome(record) && record.value.type === "ObjectExpression") {
            const plain = withoutIdentifier(record.value)
            const retained =
              describedIn(record) === "literal" ? plain : "{ ⟪retain other fields⟫, description: ⟪quoted description⟫ }"
            const annotation = `$I.annotate(${quoted(name)}, ${retained})`
            const receiver = O.flatMap(bareAt(step.value.node, "callee"), bareAt("object"))
            const method = O.exists(receiver, (r) => r.start === schema.start)
            return O.some({
              node: step.value.node,
              with: method && O.isSome(receiver) ? sourceOf(receiver.value) + ".pipe(" + annotation + ")" : annotation
            })
          }
          return O.some({ node: schema, with: sourceOf(schema) + ".pipe(" + call(name) + ")" })
        }
        if (at.verb === "named") {
          const record = A.last(argumentsOf(at.node))
          if (argumentsOf(at.node).length >= 3 && O.isSome(record)) {
            const plain = resolve(record.value)
            const annotation =
              describedIn(O.some(plain)) === "literal"
                ? `$I.named(${quoted(name)}, ${plain === record.value ? withoutIdentifier(plain) : sourceOf(record.value)})`
                : call(name)
            return O.some({ node: record.value, with: annotation })
          }
          return O.some({
            node: at.node,
            with: Str.slice(at.node.start, at.node.end - 1)(source) + ", " + call(name) + ")"
          })
        }
        const schemaClass = A.contains(["class", "error", "tagged-class", "model-class"], declaration.kind)
        const holder = schemaClass ? O.getOrElse(bareAt(at.node, "callee"), () => at.node) : at.node
        const key = argumentAt(holder, 0)
        if (O.isSome(key)) return O.some({ node: key.value, with: call(name) })
        return O.some({ node: holder, with: Str.slice(holder.start, holder.end - 1)(source) + call(name) + ")" })
      }
      findings.push(
        finding({
          node: O.getOrElse(slot.node, () => at.node),
          rule: "R5",
          message: `${declaration.kind} ${name || "(no name)"} ${why}: it takes its name from the composer${decided}`,
          ...(noName ? {} : { proposedName: name }),
          replace: repair(),
          instead: noName
            ? `Extract a named const: const ⟪name⟫ = ${sourceOf(at.node)}.pipe(${call("")})`
            : DeclarationKind.is["schema-export"](declaration.kind)
              ? sourceOf(at.node) + ".pipe(" + call(name) + ")"
              : call(name),
          mechanical: !noName && !differs && !declaration.inFunction && !needsDescription
        })
      )
    }
    // A tagged class's tag names it too.
    O.match(at.tag, {
      onNone: () => undefined,
      onSome: (tag) => {
        if (O.isSome(expected) && !O.contains(textOf(tag), name))
          findings.push(
            finding({
              node: tag,
              rule: "R3",
              message: `the tag ${quoted(O.getOrElse(textOf(tag), () => ""))} is not the name of the class, ${name}`,
              replace: O.some({ node: tag, with: quoted(name) }),
              mechanical: false
            })
          )
      }
    })
    return findings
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
    const name = O.orElse(O.flatMap(field(node, "id"), identifierOf), () => scope.binding)
    const isExported = scope.top && O.exists(name, (n) => HashSet.has(exported, n))
    return O.match(bareAt(node, "superClass"), {
      onNone: () => [],
      onSome: (heritage) => {
        if (heritage.type !== "CallExpression") return []
        const inner = O.filter(bareAt(heritage, "callee"), (callee) => callee.type === "CallExpression")
        return O.match(inner, {
          onNone: () => [],
          onSome: (first) => {
            const maker = O.flatMap(bareAt(first, "callee"), (callee) =>
              O.orElse(bindings.member(callee), () => memberNames(callee))
            )
            return O.match(maker, {
              onNone: () => [],
              onSome: ({ object, property }) => {
                const base = { name, exported: isExported, inFunction: scope.inFunction, covered: true }
                // S.Class, S.TaggedClass, S.TaggedError, Model.Class, X.extend: the identifier in the first call.
                const schemaMaker =
                  isModule(object, [schemaModule], context) && R.has(classMakers, property)
                    ? R.get(classMakers, property)
                    : isModule(object, [modelModule], context) && property === "Class"
                      ? R.get(classMakers, "Class")
                      : property === "extend" && !isModule(object, [schemaModule], context)
                        ? R.get(classMakers, "Class")
                        : O.none()
                if (O.isSome(schemaMaker)) {
                  const idSlot = O.match(argumentAt(first, 0), { onNone: () => unnamed, onSome: slotOf(context) })
                  const recordNode = argumentAt(heritage, schemaMaker.value.record)
                  markRecord(recordNode)
                  const recordSlotRead = O.match(recordNode, { onNone: () => unnamed, onSome: slotOf(context) })
                  const slot =
                    idSlot.naming !== "none" || recordSlotRead.naming === "composer" ? idSlot : recordSlotRead
                  const described = O.match(recordNode, {
                    onNone: (): "missing" => "missing",
                    onSome: (record) =>
                      A.some(list(record, "properties"), (p) => p.type === "SpreadElement")
                        ? "computed"
                        : recordSlotRead.naming === "old-composer"
                          ? recordSlotRead.described
                          : describedIn(O.some(record))
                  })
                  const declaration: Declaration = {
                    ...base,
                    kind: schemaMaker.value.kind,
                    given: slot.given,
                    naming:
                      slot.naming === "none" && recordSlotRead.naming !== "none" ? recordSlotRead.naming : slot.naming,
                    described,
                    line: placed(node.start).line
                  }
                  const tag = schemaMaker.value.record === 2 ? argumentAt(heritage, 0) : O.none()
                  const findings = A.appendAll(
                    judged({ declaration, slot, node: heritage, verb: "id", tag }),
                    recordFindings({ declaration, record: recordNode, recordSlot: recordSlotRead, heritage })
                  )
                  return [Seen.Declared({ declaration, findings })]
                }
                // S.Opaque<X>()(schema): the schema's chain names it.
                if (isModule(object, [schemaModule], context) && property === "Opaque") {
                  const chain = O.map(argumentAt(heritage, 0), chainOf(context))
                  const read = O.match(chain, { onNone: () => ({ slot: unnamed, after: [] }), onSome: namedIn })
                  const declaration: Declaration = {
                    ...base,
                    kind: "opaque",
                    given: read.slot.given,
                    naming: read.slot.naming,
                    described: read.slot.naming === "none" ? read.slot.described : read.slot.described,
                    line: placed(node.start).line
                  }
                  return [
                    Seen.Declared({
                      declaration,
                      findings: A.appendAll(
                        judged({ declaration, slot: read.slot, node: heritage, verb: "annotate", tag: O.none() }),
                        lastFindings({ chain, after: read.after, slot: read.slot })
                      )
                    })
                  ]
                }
                // Context.Service<X, S>()(key), a middleware's Service<X>()(key, options).
                // A request context is a service key too: `Domain.RequestContext<X>()(key, schema)`.
                if (isModule(object, domainModules, context) && property === "RequestContext") {
                  const key = O.flatMap(argumentAt(heritage, 0), textOf)
                  const parts = O.map(key, (literal) =>
                    Str.split(Str.slice(input.package.name.length + 1)(literal), "/")
                  )
                  const valid =
                    O.exists(key, Str.startsWith(input.package.name + "/")) &&
                    O.exists(
                      parts,
                      (segments) =>
                        segments.length === 2 &&
                        O.exists(A.head(segments), Str.isNonEmpty) &&
                        O.contains(name, segments[1] ?? "")
                    )
                  return [
                    Seen.Declared({
                      declaration: {
                        ...base,
                        kind: "request-context",
                        given: key,
                        naming: O.isSome(key) ? "literal" : "none",
                        persistedKey: valid,
                        described: "missing",
                        line: placed(node.start).line
                      },
                      findings: valid
                        ? []
                        : [
                            finding({
                              node: heritage,
                              rule: "R5",
                              message: "a request context keeps its three-part literal key",
                              replace: O.none(),
                              instead: `Choose the persisted segment: ⟪quoted ${input.package.name}/SEGMENT/${O.getOrElse(name, () => "CLASS")} key⟫`,
                              mechanical: false
                            })
                          ]
                    })
                  ]
                }
                const service = isModule(object, [contextModule], context) && property === "Service"
                const middleware = isModule(object, middlewareModules, context) && property === "Service"
                if (service || middleware) {
                  const slot = O.match(argumentAt(heritage, 0), { onNone: () => unnamed, onSome: slotOf(context) })
                  const declaration: Declaration = {
                    ...base,
                    kind: service ? "service" : "middleware",
                    given: slot.given,
                    naming: slot.naming,
                    described: "missing",
                    line: placed(node.start).line
                  }
                  return [
                    Seen.Declared({
                      declaration,
                      findings: A.appendAll(
                        judged({ declaration, slot, node: heritage, verb: "id", tag: O.none() }),
                        middleware &&
                          !O.exists(
                            O.flatMap(field(first, "typeArguments"), (args) => A.head(list(args, "params"))),
                            (self) => O.contains(name, selfName(self))
                          )
                          ? [
                              finding({
                                node: first,
                                rule: "R8",
                                message: "a middleware Service takes its own class as its first type argument",
                                replace: O.some({
                                  node: first,
                                  with:
                                    O.getOrElse(O.map(bareAt(first, "callee"), sourceOf), () => object + ".Service") +
                                    "<" +
                                    O.getOrElse(name, () => "⟪own class⟫") +
                                    ">()"
                                }),
                                mechanical: false
                              })
                            ]
                          : []
                      )
                    })
                  ]
                }
                return []
              }
            })
          }
        })
      }
    })
  }

  /** R6 on a class's record: plain, with a literal description. */
  const recordFindings = (at: {
    readonly declaration: Declaration
    readonly record: O.Option<Node>
    readonly recordSlot: Slot
    readonly heritage: Node
  }): ReadonlyArray<IdentityFinding> => {
    const { declaration, record } = at
    if (at.recordSlot.naming === "composer")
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
    if (at.recordSlot.naming === "old-composer")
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
    if (declaration.described === "literal") return []
    const spread = O.exists(record, (r) => A.some(list(r, "properties"), (p) => p.type === "SpreadElement"))
    const description = O.flatMap(record, (r) => O.flatMap(propertyIn(r, "description"), bareAt("value")))
    const plain = spread
      ? "{ ⟪write the fields from the spread explicitly⟫, description: " +
        O.match(description, { onNone: () => "⟪quoted description⟫", onSome: sourceOf }) +
        " }"
      : "{ description: ⟪write a quoted description⟫ }"
    return [
      finding({
        node: O.getOrElse(record, () => at.heritage),
        rule: "R6",
        message: O.exists(record, (r) => A.some(list(r, "properties"), (p) => p.type === "SpreadElement"))
          ? "a class or error annotation record must spell out its fields; a spread can replace its description"
          : declaration.described === "computed"
            ? `${declaration.kind} ${O.getOrElse(declaration.name, () => "")}'s description is not a nonblank string literal`
            : `${declaration.kind} ${O.getOrElse(declaration.name, () => "")} has no description`,
        replace: O.none(),
        instead: plain,
        mechanical: false
      })
    ]
  }

  const encodedAnnotation = (call: Node): boolean =>
    O.exists(
      O.flatMap(bareAt(call, "callee"), memberNames),
      ({ object, property }) => property === "annotateEncoded" && isModule(object, [schemaModule], context)
    )

  /** R7: nothing that drops the identifier follows the composer's annotation, and `.annotate($I.named)` is refused. */
  const lastFindings = (at: {
    readonly chain: O.Option<Chain>
    readonly after: ReadonlyArray<Step>
    readonly slot: Slot
  }): ReadonlyArray<IdentityFinding> => {
    const steps = O.match(at.chain, { onNone: () => [], onSome: (chain) => chain.steps })
    const annotations = A.filter(steps, (step) => O.contains(composerVerb(step.node, context), "annotate"))
    for (const step of steps)
      if (encodedAnnotation(step.node)) {
        const arg = A.last(argumentsOf(step.node))
        if (
          O.isSome(arg) &&
          (O.contains(composerVerb(arg.value, context), "named") || O.isSome(namedApplication(arg.value, context))) &&
          O.exists(slotOf(arg.value, context).given, (name) => O.contains(at.slot.given, name))
        )
          sharedWireNames.push(arg.value.start)
      }
    const named = keepSome(steps, (step) =>
      step.name === "annotate" &&
      step.node.type === "CallExpression" &&
      O.exists(argumentAt(step.node, 0), (arg) => O.contains(composerVerb(arg, context), "named"))
        ? O.some(step)
        : O.none()
    )
    const viaNamed = A.map(named, (step) =>
      finding({
        node: step.node,
        rule: "R7",
        message: ".annotate($I.named(...)) drops a schema's statics: write .pipe($I.annotate(...))",
        replace: O.none(),
        instead: O.getOrElse(
          O.map(argumentAt(step.node, 0), (arg) => `.pipe(${Str.replace("$I.named(", "$I.annotate(")(sourceOf(arg))})`),
          () => "⟪schema⟫.pipe($I.annotate(⟪quoted name⟫, ⟪description record⟫))"
        ),
        mechanical: true
      })
    )
    if (at.slot.naming === "none") return viaNamed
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
          instead: O.getOrElse(
            O.map(at.chain, (chain) => {
              const ordered = [...A.filter(chain.steps, (one) => !A.contains(annotations, one)), ...annotations]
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
            () => "⟪schema with check applied⟫.pipe(⟪composer annotation⟫)"
          ),
          mechanical: true
        })
      )
    )
  }

  /** A const's initialiser, read as a declaration: a schema, a reference, a check or a factory. */
  const constSeen = (at: {
    readonly init: Node
    readonly scope: Scope
    readonly name: string
  }): ReadonlyArray<Seen> => {
    const { init, scope, name } = at
    const isExported = scope.exported || HashMap.has(reachable, init)
    const base = {
      name: O.liftPredicate(name, Str.isNonEmpty),
      exported: isExported,
      inFunction: scope.inFunction,
      line: placed(init.start).line
    }
    const call = init.type === "CallExpression" ? O.some(init) : O.none()
    const callee = O.flatMap(call, bareAt("callee"))
    const member = O.flatMap(callee, memberNames)
    // Context.Reference<T>(key, options)
    if (
      O.exists(
        member,
        ({ object, property }) =>
          isModule(object, [contextModule], context) && (property === "Reference" || property === "Service")
      )
    ) {
      const slot = O.match(O.flatMap(call, argumentAt(0)), { onNone: () => unnamed, onSome: slotOf(context) })
      const declaration: Declaration = {
        ...base,
        kind: O.exists(member, (maker) => maker.property === "Reference") ? "reference" : "service",
        given: slot.given,
        naming: slot.naming,
        described: "missing",
        covered: true
      }
      return [
        Seen.Declared({ declaration, findings: judged({ declaration, slot, node: init, verb: "id", tag: O.none() }) })
      ]
    }
    // A check: S.makeFilter(f, record), S.isPattern(re, record).
    if (O.exists(member, ({ object, property }) => isModule(object, [schemaModule], context) && checkMaker(property))) {
      const record = O.flatMap(member, ({ property }) => argumentAt(init, checkRecordIndex(property)))
      const slot = O.match(record, { onNone: () => unnamed, onSome: slotOf(context) })
      const declaration: Declaration = {
        ...base,
        name: O.some(checkName(name)),
        kind: "check",
        given: slot.given,
        naming: slot.naming,
        described: slot.described,
        covered: false
      }
      return [Seen.Declared({ declaration, findings: [] })]
    }
    // A factory handed the composer: factory($I, "X", ...).
    if (O.exists(O.flatMap(call, argumentAt(0)), (first) => O.exists(identifierOf(first), isComposer(context)))) {
      const nameNode = O.flatMap(call, argumentAt(1))
      const slot: Slot = {
        naming: "composer",
        given: O.flatMap(nameNode, textOf),
        node: call,
        nameNode,
        described: "literal"
      }
      const declaration: Declaration = {
        ...base,
        kind: "factory",
        given: slot.given,
        naming: "composer",
        described: "literal",
        covered: false
      }
      return [
        Seen.Declared({
          declaration,
          findings: judged({ declaration, slot, node: init, verb: "annotate", tag: O.none() })
        })
      ]
    }
    if (!isSchemaValue(init, context)) {
      const helper = O.map(callee, resolve)
      if (!isExported || !O.exists(helper, (node) => A.contains(functionTypes, node.type))) return []
      const body = O.flatMap(helper, bareAt("body"))
      const returnsSchema = (node: Node): boolean => {
        if (A.contains(functionTypes, node.type)) return false
        if (node.type === "ReturnStatement")
          return O.exists(O.map(bareAt(node, "argument"), resolve), isSchemaValue(context))
        return A.some(children(node), returnsSchema)
      }
      if (
        !O.exists(body, (node) =>
          node.type === "BlockStatement" ? returnsSchema(node) : isSchemaValue(resolve(node), context)
        )
      )
        return []
    }
    const chain = chainOf(init, context)
    const read = namedIn(chain)
    const declaration: Declaration = {
      ...base,
      kind: isExported ? "schema-export" : "schema-local",
      given: read.slot.given,
      naming: read.slot.naming,
      described: read.slot.described,
      covered: isExported
    }
    return [
      Seen.Declared({
        declaration,
        findings: A.appendAll(
          judged({ declaration, slot: read.slot, node: init, verb: "annotate", tag: O.none() }),
          lastFindings({ chain: O.some(chain), after: read.after, slot: read.slot })
        )
      })
    ]
  }

  /** A block of @alchemy.run/domain: its maker, under a namespace, a picked name or its own module. */
  const isBlockCall = (call: Node): boolean =>
    // `RequestContext<X>()` is the first call of a service key, read with the class (classSeen).
    !A.isReadonlyArrayEmpty(argumentsOf(call)) &&
    O.exists(bareAt(call, "callee"), (callee) => {
      const picked = O.flatMap(identifierOf(callee), (name) => HashMap.get(imports, name))
      if (
        O.exists(
          picked,
          (imported) =>
            A.contains(domainModules, imported.module) && O.exists(imported.imported, (n) => A.contains(blockMakers, n))
        )
      )
        return true
      return O.exists(
        memberNames(callee),
        ({ object, property }) =>
          (isModule(object, domainModules, context) && A.contains(blockMakers, property)) ||
          (property === "make" &&
            O.exists(moduleOf(object, context), (module) =>
              A.some(blockMakers, (maker) => module === `@alchemy.run/domain/${maker}`)
            ))
      )
    })

  const blockSeen = (at: { readonly call: Node; readonly scope: Scope }): ReadonlyArray<Seen> => {
    const { call, scope } = at
    const decision = O.exists(
      bareAt(call, "callee"),
      (callee) =>
        O.exists(
          memberNames(callee),
          ({ object, property }) =>
            property === "Decision" ||
            (property === "make" && O.contains(moduleOf(object, context), "@alchemy.run/domain/Decision"))
        ) ||
        O.exists(
          O.flatMap(identifierOf(callee), (n) => HashMap.get(imports, n)),
          (entry) => O.contains(entry.imported, "Decision")
        )
    )
    const literal = argumentAt(call, 0)
    const own = O.flatMap(literal, textOf)
    const record = A.length(argumentsOf(call)) >= 3 ? A.last(argumentsOf(call)) : O.none()
    const slot = O.match(record, { onNone: () => unnamed, onSome: slotOf(context) })
    markRecord(record)
    const name = decision ? scope.binding : own
    const declaration: Declaration = {
      kind: "block",
      bareRecord: O.isSome(record) && (slot.naming === "none" || slot.naming === "literal"),
      name,
      given: slot.given,
      naming: slot.naming,
      described: slot.naming === "none" ? describedIn(record) : slot.described,
      line: placed(call.start).line,
      exported: scope.top && O.exists(scope.binding, (n) => HashSet.has(exported, n)),
      inFunction: scope.inFunction,
      covered: true
    }
    // The block's own literal is its name: the library forces it, and a block file declares its class under the
    // block's kind (`class Event extends Domain.Event("GroupDecided", ...)`), so the class name is not compared.
    const naming = judged({ declaration, slot, node: call, verb: "named", tag: O.none() })
    const findings =
      !decision && O.isNone(own)
        ? A.append(
            naming,
            finding({
              node: call,
              rule: "R3",
              message: "a block takes its name from its literal first argument",
              replace: O.none(),
              instead: "⟪block constructor⟫(⟪persisted name in quotes⟫, ⟪fields⟫, ⟪named record⟫)",
              mechanical: false
            })
          )
        : naming
    return [Seen.Declared({ declaration, findings })]
  }

  /** R2 and R1 on one node, wherever it stands; and the names given. */
  const generalSeen = (at: { readonly node: Node; readonly parent: O.Option<Node> }): ReadonlyArray<Seen> => {
    const { node, parent } = at
    const found: Array<Seen> = []
    const refuse: {
      (message: string, instead: string): (rule: IdentityRule) => Seen
      (rule: IdentityRule, message: string, instead: string): Seen
    } = dual(3, (rule: IdentityRule, message: string, instead: string): Seen =>
      Seen.Finding({ finding: finding({ node, rule, message, instead, replace: O.none(), mechanical: false }) })
    )
    if (
      node.type === "ExportAllDeclaration" &&
      O.exists(O.flatMap(field(node, "source"), textOf), (module) => isIdentityFileImport(resolvedImport(module)))
    )
      found.push(
        refuse(
          "R1",
          "the package composer cannot be re-exported",
          "export { ⟪public declaration names⟫ } from ⟪declaring module⟫"
        )
      )
    if (
      node.type === "ExportSpecifier" &&
      O.exists(field(node, "local"), (local) => O.contains(identifierOf(local), "$I"))
    )
      found.push(refuse("R1", "the package composer cannot be re-exported", composerImportLine))
    if (
      node.type === "MemberExpression" &&
      O.exists(bareAt(node, "object"), (object) => O.exists(identifierOf(object), isComposer(context))) &&
      !O.exists(
        parent,
        (above) =>
          above.type === "CallExpression" && O.exists(bareAt(above, "callee"), (callee) => callee.start === node.start)
      )
    )
      found.push(
        refuse("R1", "call the composer verb where it names the declaration", "$I.id(⟪declaration name in quotes⟫)")
      )
    // A name given through a verb, or through the composer this package replaces.
    if (node.type === "ObjectExpression") {
      const identifier = O.flatMap(propertyIn(node, "identifier"), bareAt("value"))
      if (O.isSome(identifier) && O.contains(composerVerb(identifier.value, context), "id"))
        identifierRecords = HashMap.set(identifierRecords, identifier.value, node)
    }
    const verb = composerVerb(node, context)
    if (O.isSome(verb) && verb.value !== "id") {
      const record = recordArgumentOf({ call: node, verb: verb.value })
      const description = O.flatMap(record, (r) => O.flatMap(propertyIn(r, "description"), bareAt("value")))
      if (O.exists(O.flatMap(description, textOf), (text) => Str.isEmpty(Str.trim(text))))
        found.push(
          Seen.Finding({
            finding: finding({
              node,
              rule: "R6",
              message: "write a nonblank description of this declaration",
              replace: O.map(description, (node) => ({ node, with: "⟪quoted description⟫" })),
              mechanical: false
            })
          })
        )
    }
    if (O.contains(verb, "id") && !A.contains(idPositions, node.start))
      found.push(
        refuse(
          "R7",
          "$I.id belongs in an identifier argument",
          O.match(HashMap.get(identifierRecords, node), {
            onSome: withoutIdentifier,
            onNone: () => "Use the declaration’s identifier argument: ⟪constructor⟫($I.id(⟪class name in quotes⟫))"
          })
        )
      )
    const application = namedApplication(node, context)
    if (O.isSome(application)) {
      const name = O.flatMap(argumentAt(node, 0), textOf)
      if (O.isNone(name))
        found.push(
          refuse("R2", "a name is a string literal in its place", "⟪named composer record⟫(⟪block name in quotes⟫)")
        )
      else if (!A.contains(sharedWireNames, node.start))
        found.push(
          Seen.Name({
            literal: O.getOrElse(argumentAt(node, 0), () => node),
            given: { name: name.value, line: placed(node.start).line }
          })
        )
    }
    const namedInner =
      O.contains(verb, "named") &&
      O.exists(parent, (above) => O.exists(namedApplication(above, context), (inner) => inner.start === node.start))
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
      found.push(
        refuse(
          "R7",
          "$I.named belongs in a block record or a schema's encoded annotation",
          O.match(recordArgumentOf({ call: node, verb: "named" }), {
            onSome: sourceOf,
            onNone: () => "{ ⟪existing annotation fields⟫ }"
          })
        )
      )
    }
    const maker = O.flatMap(bareAt(node, "callee"), memberNames)
    if (O.exists(maker, ({ object, property }) => isModule(object, [schemaModule], context) && checkMaker(property))) {
      const annotation = O.flatMap(maker, ({ property }) => argumentAt(node, checkRecordIndex(property)))
      markRecord(annotation)
      if (
        O.exists(
          annotation,
          (record) => record.type !== "ObjectExpression" || O.isSome(propertyIn(record, "identifier"))
        )
      )
        found.push(
          refuse(
            "R6",
            "a check takes a plain record without a name",
            O.match(annotation, {
              onSome: (r) =>
                r.type === "ObjectExpression" ? withoutIdentifier(r) : "{ ⟪existing check annotations⟫ }",
              onNone: () => "{ ⟪existing check annotations⟫ }"
            })
          )
        )
    }
    if (O.isSome(verb) && !namedInner) {
      const nameNode = nameArgumentOf({ call: node, verb: verb.value })
      O.match(O.flatMap(nameNode, textOf), {
        onNone: () => undefined,
        onSome: (name) => {
          if (!A.contains(sharedWireNames, node.start))
            found.push(
              Seen.Name({ literal: O.getOrElse(nameNode, () => node), given: { name, line: placed(node.start).line } })
            )
        }
      })
    }
    // A factory handed the composer gives a name too.
    const isPipe = O.exists(O.flatMap(bareAt(node, "callee"), identifierOf), (name) => name === "pipe")
    if (
      node.type === "CallExpression" &&
      !isPipe &&
      O.exists(argumentAt(node, 0), (first) => O.exists(identifierOf(first), isComposer(context)))
    ) {
      const second = argumentAt(node, 1)
      O.match(O.flatMap(second, textOf), {
        onNone: () =>
          found.push(
            Seen.Finding({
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
          ),
        onSome: (name) =>
          found.push(
            Seen.Name({ literal: O.getOrElse(second, () => node), given: { name, line: placed(node.start).line } })
          )
      })
    }
    // A verb whose name is not a literal: the declaration reads it when the call names one; a call nested elsewhere is read here.
    const pipeableNamed = O.contains(verb, "named") && A.length(argumentsOf(node)) === 1
    if (
      O.isSome(verb) &&
      !pipeableNamed &&
      O.isNone(O.flatMap(nameArgumentOf({ call: node, verb: verb.value }), textOf))
    )
      found.push(
        Seen.Finding({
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
              with: O.match(HashMap.get(declarationNames, node.start), {
                onSome: quoted,
                onNone: () => "⟪declaration name in quotes⟫"
              })
            })),
            mechanical: false
          })
        })
      )
    // The composer's own name used anywhere but a verb's object or a factory's first argument.
    if (
      node.type === "Identifier" &&
      O.exists(identifierOf(node), (name) => name === "$I" && isComposer(name, context))
    ) {
      const allowed = O.exists(parent, (above) => {
        if (above.type === "MemberExpression")
          return (
            above["computed"] !== true && O.exists(propertyOf(above), (p) => A.contains(["id", "annotate", "named"], p))
          )
        if (above.type === "CallExpression")
          return (
            O.exists(argumentAt(above, 0), (first) => first.start === node.start) &&
            !O.exists(bareAt(above, "callee"), (c) => O.exists(identifierOf(c), (n) => n === "pipe"))
          )
        return above.type === "ImportSpecifier"
      })
      if (!allowed)
        found.push(
          Seen.Finding({
            finding: finding({
              node,
              rule: "R1",
              message:
                "the composer is used as $I.id, $I.annotate, $I.named or a factory's first argument, never aliased, destructured, indexed or piped",
              instead: composerImportLine,
              replace: O.none(),
              mechanical: false
            })
          })
        )
    }
    if (!isIdentityFile && HashMap.size(makers) !== 0 && takesMaker(node))
      found.push(
        Seen.Finding({
          finding: finding({
            node,
            rule: "R1",
            message: "only src/internal/identity.ts calls Identity.make: import $I from it",
            replace: O.none(),
            instead: composerImportLine,
            mechanical: false
          })
        })
      )
    // R1 and R2 on imports: no other package's identity, no alias of $I.
    if (node.type === "ImportDeclaration") {
      const module = O.getOrElse(O.flatMap(field(node, "source"), textOf), () => "")
      if (
        isIdentityFileImport(resolvedImport(module)) ||
        A.some(list(node, "specifiers"), (specifier) =>
          O.contains(O.flatMap(field(specifier, "imported"), identifierOf), "$I")
        )
      ) {
        const own = `${input.package.root}/src/internal/identity`
        const resolved = Str.startsWith(".")(module) ? normalised(`${folderOf(file)}/${module}`) : module
        if (Str.replace(/\.ts$/, "")(resolved) !== own)
          found.push(
            Seen.Finding({
              finding: finding({
                node,
                rule: "R1",
                message: `${module} is not this package's internal/identity.ts: a package names only its own declarations`,
                instead: composerImportLine,
                replace: O.none(),
                mechanical: false
              })
            })
          )
        A.forEach(list(node, "specifiers"), (specifier) => {
          const local = O.flatMap(field(specifier, "local"), identifierOf)
          const imported = O.flatMap(field(specifier, "imported"), identifierOf)
          if (specifier.type !== "ImportSpecifier" || !O.contains(imported, "$I") || !O.contains(local, "$I"))
            found.push(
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
        })
      }
    }
    // A hand-written identifier, wherever it is written: the declarations' own records are taken off later.
    if (
      node.type === "CallExpression" &&
      O.exists(
        bareAt(node, "callee"),
        (c) =>
          O.exists(propertyOf(c), (key) => A.contains(["annotate", "annotateEncoded", "annotateKey"], key)) &&
          !O.exists(O.map(bareAt(c, "object"), resolve), ordinaryReceiver)
      )
    )
      markRecord(A.last(argumentsOf(node)))
    return found
  }

  const walk = (at: {
    readonly node: Node
    readonly scope: Scope
    readonly parent: O.Option<Node>
  }): ReadonlyArray<Seen> => {
    const { node, scope } = at
    const own: Array<Seen> = [...generalSeen({ node, parent: at.parent })]
    if (
      scope.inFunction &&
      O.isSome(composerVerb(node, context)) &&
      !HashMap.has(declarationNames, node.start) &&
      !A.contains(sharedWireNames, node.start)
    )
      own.push(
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
    const inner: Scope = {
      binding: O.none(),
      exported: false,
      inFunction: scope.inFunction || A.contains(functionTypes, node.type),
      top: false
    }
    const visitIn = (childScope: Scope) => (child: Node) =>
      walk({ node: child, scope: childScope, parent: O.some(node) })
    if (node.type === "Program") return A.flatMap(children(node), visitIn({ ...scope, top: true }))
    const publicName = HashMap.get(reachable, bare(node))
    if (
      O.isSome(publicName) &&
      O.exists(at.parent, (parent) => parent.type !== "VariableDeclarator" && !A.contains(wrappers, parent.type)) &&
      isSchemaValue(bare(node), context)
    )
      own.push(...constSeen({ init: bare(node), scope: { ...scope, exported: true }, name: publicName.value }))
    if (node.type === "ExportNamedDeclaration")
      return A.appendAll(own, A.flatMap(children(node), visitIn({ ...scope, exported: scope.top })))
    if (node.type === "TSModuleDeclaration") {
      const reachable =
        scope.exported ||
        (scope.top && O.exists(O.flatMap(field(node, "id"), identifierOf), (name) => HashSet.has(exported, name)))
      return A.appendAll(own, A.flatMap(children(node), visitIn({ ...inner, exported: reachable })))
    }
    if (node.type === "TSModuleBlock")
      return A.appendAll(own, A.flatMap(children(node), visitIn({ ...inner, top: scope.exported })))
    if (node.type === "VariableDeclaration") return A.appendAll(own, A.flatMap(children(node), visitIn(scope)))
    if (node.type === "VariableDeclarator") {
      const name = O.flatMap(field(node, "id"), identifierOf)
      const init = bareAt(node, "init")
      const declared = O.match(O.all({ name, init }), {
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
          visitIn(O.exists(init, (i) => i.start === bare(child).start) ? bound : inner)(child)
        )
      )
    }
    if (node.type === "ClassDeclaration" || node.type === "ClassExpression") {
      const named = O.orElse(O.flatMap(field(node, "id"), identifierOf), () => scope.binding)
      const classScope: Scope = { ...scope, binding: named }
      return A.appendAll(
        A.appendAll(own, classSeen({ node, scope: classScope })),
        A.flatMap(children(node), (child) =>
          visitIn(
            O.exists(bareAt(node, "superClass"), (s) => s.start === bare(child).start)
              ? { ...inner, binding: named, inFunction: scope.inFunction }
              : inner
          )(child)
        )
      )
    }
    if (node.type === "CallExpression" && isBlockCall(node))
      return A.appendAll(A.appendAll(own, blockSeen({ call: node, scope })), A.flatMap(children(node), visitIn(inner)))
    // What only wraps an expression keeps its binding.
    if (A.contains(wrappers, node.type)) return A.appendAll(own, A.flatMap(children(node), visitIn(scope)))
    return A.appendAll(own, A.flatMap(children(node), visitIn(inner)))
  }

  const seen = walk({
    node: program,
    scope: { binding: O.none(), exported: false, inFunction: false, top: true },
    parent: O.none()
  })
  const declared = A.filter(seen, Seen.$is("Declared"))
  const loose = A.map(A.filter(seen, Seen.$is("Finding")), (one) => one.finding)
  for (const record of annotationRecords) {
    if (O.isSome(propertyIn(record, "identifier")))
      loose.push(
        finding({
          node: record,
          rule: "R5",
          message: "a hand-written identifier in an annotation record: a name comes from the composer",
          replace: O.some({ node: record, with: withoutIdentifier(record) }),
          mechanical: false
        })
      )
  }
  const names = A.filter(seen, Seen.$is("Name"))
  // R4: a name given twice in this file, or given already in the package.
  let previously = input.seen
  const twice = A.empty<IdentityFinding>()
  for (const { given, literal } of names) {
    const before = HashMap.get(previously, given.name)
    if (O.isSome(before))
      twice.push(
        finding({
          rule: "R4",
          node: literal,
          replace: O.some({ node: literal, with: `⟪quoted name ending in ${given.name}⟫` }),
          message: `the name ${quoted(given.name)} is given already, at ${before.value}; choose an unused PascalCase prefix for this declaration`,
          mechanical: false
        })
      )
    else previously = HashMap.set(previously, given.name, `${file}:${given.line}`)
  }
  const byLine = Order.mapInput(Order.Number, (found: IdentityFinding) => found.line)
  return {
    declarations: A.map(declared, (item) => item.declaration),
    findings: A.sort(
      A.appendAll(
        A.appendAll(
          A.flatMap(declared, (item) => item.findings),
          loose
        ),
        twice
      ),
      byLine
    ),
    names: A.map(names, (one) => one.given),
    unread: O.none()
  }
}

/**
 * R1 on the package composer: imports, then `export const $I = Identity.make("<the package.json name>")`, and
 * nothing else.
 *
 */
export const readIdentityFile = (input: {
  readonly source: string
  readonly packageName: string
}): ReadonlyArray<IdentityFinding> => {
  const parsed = parseSync("identity.ts", input.source)
  const program: unknown = parsed.program
  const instead = `import * as Identity from "@beep/identity-next/Identity"\n  export const $I = Identity.make(${quoted(input.packageName)})`
  const lineAt = linesOf(input.source)
  const textAt = (node: Node) =>
    Str.trim(O.getOrElse(A.head(Str.split(Str.slice(node.start, node.end)(input.source), "\n")), () => ""))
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
    const declarator = O.flatMap(
      O.filter(field(statement, "declaration"), (d) => d.type === "VariableDeclaration" && d["kind"] === "const"),
      (d) => (A.length(list(d, "declarations")) === 1 ? A.head(list(d, "declarations")) : O.none())
    )
    const call = O.filter(O.flatMap(declarator, bareAt("init")), (init) => init.type === "CallExpression")
    const isMake = O.exists(
      O.flatMap(call, bareAt("callee")),
      (callee) =>
        O.exists(
          memberNames(callee),
          ({ object, property }) => property === "make" && HashMap.has(identityImports, object)
        ) ||
        O.exists(identifierOf(callee), (name) =>
          O.exists(HashMap.get(identityImports, name), (i) => O.contains(i.imported, "make"))
        )
    )
    const named$I = O.exists(O.flatMap(declarator, field("id")), (id) => O.contains(identifierOf(id), "$I"))
    const oneArgument = A.length(O.match(call, { onNone: () => [], onSome: argumentsOf })) === 1
    if (statement.type !== "ExportNamedDeclaration" || !named$I || !isMake || !oneArgument)
      return [refuse({ message: oneStatement, node: O.some(statement) })]
    const literal = O.flatMap(O.flatMap(call, argumentAt(0)), textOf)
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
      O.exists(O.flatMap(field(statement, "source"), textOf), isIdentityModule) &&
      list(statement, "specifiers").length === 1 &&
      A.some(
        list(statement, "specifiers"),
        (specifier) =>
          specifier.type === "ImportNamespaceSpecifier" &&
          O.contains(O.flatMap(field(specifier, "local"), identifierOf), "Identity")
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
      return O.contains(propertyOf(node), "make") && O.exists(bareAt(node, "object"), namespace)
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

/** Finds the first use of the identity maker, even when it moves out of the marker. */
export const makerLine = (at: {
  readonly file: string
  readonly source: string
  readonly package: PackageOf
}): O.Option<number> => {
  if (!/make|\\/.test(at.source)) return O.none()
  const program: unknown = parseSync(at.file, at.source).program
  if (!isNode(program)) return O.none()
  const imports = makerImports({ ...at, imports: importsOf(program) })
  if (HashMap.size(imports) === 0) return O.none()
  const maker = makerIn({ imports, bindings: bindingsOf(program) })
  const first = (node: Node): O.Option<Node> => (maker(node) ? O.some(node) : A.findFirst(children(node), first))
  return O.map(first(program), (node) => linesOf(at.source)(node.start))
}
