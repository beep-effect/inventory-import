/**
 * Repairs names whose spelling and description follow from the source.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"

import { normalizedPath } from "../../../Specifier.schema.ts"
import {
  classMakers,
  contextModule,
  describedIn,
  domainModules,
  folderOf,
  functionModule,
  isBlockCall as isBlockCallOf,
  isKeySegment,
  isLiteralKitCall,
  lastSegment,
  middlewareModules,
  modelModule,
  preservesName,
  relativePath,
  requestGroupRule,
  schemaMakers,
  schemaMethods,
  schemaModule,
  stepName
} from "./identityChains.ts"
import { readIdentityFile } from "./identityCode.ts"
import type { PackageOf } from "./identityModels.ts"
import {
  argumentsOf,
  bare,
  bareAt,
  bindingsOf,
  callPartsOf,
  chainRoot,
  importsOf,
  list,
  localNamedExports,
  memberNames,
  ordinaryReceiver,
  propertyIn,
  rootOf,
  wrappers
} from "./identitySyntax.ts"
import { isLineCommentType } from "./idiomsCode.ts"
import { linesOf } from "./lines.ts"
import type { Node } from "./tryCode.ts"
import {
  children,
  child as field,
  identifierName,
  isNode,
  memberProperty,
  preorder,
  syntaxNodeTypes,
  textOf
} from "./tryCode.ts"

/**
 * The source, package identity and conflict information used to plan identity repairs for one file.
 *
 * @category models
 */
export interface FixInput {
  readonly conflicts?: HashMap.HashMap<string, string>
  readonly tests?: boolean
  /** The file, from the repository root. */
  readonly file: string
  readonly source: string
  readonly package: PackageOf
}

/**
 * A place the fix left alone, and why.
 *
 * @category models
 */
export interface FixLeft {
  readonly line: number
  /** The line it stands on, trimmed. */
  readonly text: string
  readonly reason: string
}

/**
 * One file, fixed.
 *
 * @category models
 */
export interface FixOutput {
  readonly source: string
  /** How many rewrites were applied: a rewrite is the few edits one place needs. */
  readonly rewrites: number
  /** Whether the fixed file imports the package composer. */
  readonly usesComposer: boolean
  readonly left: ReadonlyArray<FixLeft>
}

/** One edit at offsets of the original text: the text from `start` to `end` replaced (an insertion when they are equal). */
interface Edit {
  readonly start: number
  readonly end: number
  readonly text: string
}

/** The edits one place needs, applied together or not at all. */
interface Rewrite {
  readonly edits: ReadonlyArray<Edit>
  /** Where it stands, for the note when it is dropped. */
  readonly at: number
  readonly what: string
}

const quoted = (name: string): string => `"${name}"`

/** Whether an edit inserts text and replaces none. */
const isInsertion = (edit: Edit): boolean => edit.start === edit.end

/** Whether an offset is strictly inside an edit's span. */
const within = ({ offset, edit }: { readonly offset: number; readonly edit: Edit }): boolean =>
  edit.start < offset && offset < edit.end

/** Whether two edits touch the same text: two insertions never do, an insertion does inside the other's span. */
const overlaps = (at: { readonly left: Edit; readonly right: Edit }): boolean => {
  const { left, right } = at
  if (isInsertion(left) && isInsertion(right)) return false
  if (isInsertion(left)) return within({ offset: left.start, edit: right })
  if (isInsertion(right)) return within({ offset: right.start, edit: left })
  return left.start < right.end && right.start < left.end
}

const byStart = Order.combine(
  Order.mapInput(Order.Number, (edit: { readonly edit: Edit; readonly order: number }) => edit.edit.start),
  Order.combine(
    // An insertion before a replacement that starts at the same offset.
    Order.mapInput(
      Order.Number,
      (edit: { readonly edit: Edit; readonly order: number }) => edit.edit.end - edit.edit.start
    ),
    Order.mapInput(Order.Number, (edit: { readonly edit: Edit; readonly order: number }) => edit.order)
  )
)

/** The text with the edits applied, each at offsets of the original. */
const applied = (at: { readonly source: string; readonly edits: ReadonlyArray<Edit> }): string => {
  const sorted = A.sort(
    A.map(at.edits, (edit, order) => ({ edit, order })),
    byStart
  )
  const end = A.reduce(sorted, { text: "", cursor: 0 }, (state, { edit }) => ({
    text: `${state.text}${Str.slice(state.cursor, Math.max(state.cursor, edit.start))(at.source)}${edit.text}`,
    cursor: Math.max(state.cursor, edit.end)
  }))
  return `${end.text}${Str.slice(end.cursor)(at.source)}`
}

const isOldIdentityModule = (module: string): boolean =>
  module === "@beep/identity" || Str.startsWith("@beep/identity/")(module)

/** The old composer's verbs and what each becomes. */
const oldVerbs: ReadonlyArray<string> = ["annoteSchema", "annote", "annoteError", "annoteKey", "make"]

/** A record that is an annotation: it says what it is, or is the argument of an annotating call. */
const annotationCallee = /^(annotate|annotateKey|annotateEncoded|declare|makeFilter|refine|is[A-Z].*)$/

/** The package composer's own file: only the npm literal of an otherwise canonical composer is replaced. */
const fixComposerFile = ({ input, program }: { readonly input: FixInput; readonly program: Node }): FixOutput => {
  const { source } = input
  const unchanged: FixOutput = { source, rewrites: 0, usesComposer: false, left: [] }
  // Replace only the npm literal of an otherwise canonical composer. Comments belong to the author.
  const statements = list(program, "body")
  const declaration = O.flatMap(A.last(statements), field("declaration"))
  const init = declaration.pipe(
    O.flatMap((variable) => A.head(list(variable, "declarations"))),
    O.flatMap(bareAt("init"))
  )
  const key = O.flatMap(init, (call) => A.head(argumentsOf(call)))
  if (O.isNone(key) || O.isNone(textOf(key.value)) || O.contains(textOf(key.value), input.package.name))
    return unchanged
  const sourceAfter =
    Str.slice(0, key.value.start)(source) + quoted(input.package.name) + Str.slice(key.value.end)(source)
  if (!A.isReadonlyArrayEmpty(readIdentityFile({ source: sourceAfter, packageName: input.package.name })))
    return unchanged
  return { ...unchanged, source: sourceAfter, rewrites: Number(source !== sourceAfter) }
}

/** Whether a call of the composer's id, annotate or named has a literal PascalCase name of at most 100 characters. */
const composerCallNamed = (node: Node): boolean => {
  const member = O.flatMap(bareAt(node, "callee"), memberNames)
  if (!O.exists(member, ({ object, property }) => object === "$I" && A.contains(["id", "annotate", "named"], property)))
    return true
  const args = argumentsOf(node)
  const nameIndex = O.exists(member, ({ property }) => property === "annotate") && args.length === 3 ? 1 : 0
  return (
    (O.exists(member, ({ property }) => property === "named") && args.length === 1) ||
    A.get(args, nameIndex).pipe(
      O.flatMap(textOf),
      O.exists((name) => /^[A-Z][A-Za-z0-9]{0,99}$/.test(name))
    )
  )
}

/** Whether every converted composer call under a node has a literal name the composer accepts. */
const validNames = (node: Node): boolean =>
  (node.type !== "CallExpression" || composerCallNamed(node)) && A.every(children(node), validNames)

/** Whether a rewrite writes the composer, or the file imports it already. */
const usesComposerIn = ({
  accepted,
  newImport
}: {
  readonly accepted: ReadonlyArray<Rewrite>
  readonly newImport: O.Option<Node>
}): boolean => A.some(accepted, (r) => A.some(r.edits, (edit) => Str.includes("$I")(edit.text))) || O.isSome(newImport)

/**
 * One file of a package's `src` rewritten to the chosen design wherever no person's judgement is needed, with every
 * place left alone and why.
 *
 *
 * @category converting
 */
export const fixIdentity = (input: FixInput): FixOutput => {
  const { file, source } = input
  const identityPath = `${input.package.root}/src/internal/identity.ts`

  const lines = Str.split(source, "\n")
  const lineOf = linesOf(source)
  const textAt = (offset: number): string =>
    A.get(lines, lineOf(offset) - 1).pipe(
      O.getOrElse(() => ""),
      Str.trim
    )
  const unchanged = (left: ReadonlyArray<FixLeft>): FixOutput => ({ source, rewrites: 0, usesComposer: false, left })

  const parsed = parseSync(file, source)
  const program: unknown = parsed.program
  if (!A.isReadonlyArrayEmpty(parsed.errors) || !isNode(program))
    return unchanged([{ line: 1, text: "", reason: "the file does not parse" }])

  if (file === identityPath) return fixComposerFile({ input, program })
  const sourceOf = (node: Node): string => Str.slice(node.start, node.end)(source)
  // Each node's parent, by the node's kind and span (a call and its callee start at the same offset).
  const keyOf = (node: Node): string => `${node.type}:${node.start}:${node.end}`
  const edges = (node: Node): ReadonlyArray<readonly [string, Node]> =>
    A.flatMap(children(node), (child) =>
      A.prepend<readonly [string, Node], readonly [string, Node]>(edges(child), [keyOf(child), node])
    )
  const parents: HashMap.HashMap<string, Node> = HashMap.fromIterable(edges(program))
  const parentOf = (node: Node): O.Option<Node> => HashMap.get(parents, keyOf(node))
  const body = list(program, "body")

  // The file's imports, by local name.
  const importStatements = A.filter(body, (statement) => statement.type === "ImportDeclaration")
  const bindings = bindingsOf(program)
  const { resolve } = bindings
  const imports = importsOf(program)
  const isModule = (at: { readonly name: string; readonly modules: ReadonlyArray<string> }): boolean =>
    imports.pipe(
      HashMap.get(at.name),
      O.exists((imported) => O.isNone(imported.imported) && A.contains(at.modules, imported.module))
    )
  const schemaName = imports.pipe(
    HashMap.toEntries,
    A.findFirst(([, imported]) => imported.module === schemaModule && O.isNone(imported.imported))
  )

  // Compare the resolved import to the package composer.
  const ownIdentity = `${input.package.root}/src/internal/identity`
  const isOwnIdentity = (module: string): boolean =>
    Str.startsWith(".")(module)
      ? Str.replace(/\.ts$/, "")(normalizedPath(`${folderOf(file)}/${module}`)) === ownIdentity
      : false
  const isNewImport = (statement: Node): boolean =>
    field(statement, "source").pipe(O.flatMap(textOf), O.exists(isOwnIdentity)) &&
    A.every(
      list(statement, "specifiers"),
      (specifier) =>
        specifier.type === "ImportSpecifier" &&
        field(specifier, "imported").pipe(
          O.flatMap(identifierName),
          O.exists((name) => name === "$I")
        )
    )
  const newImport = A.findFirst(importStatements, isNewImport)
  const composer = O.map(newImport, (): string => "$I")
  const isComposer = (name: string): boolean => O.contains(composer, name)

  // The old composer's imports: every name taken from the identity package, or from the package composer other than `$I`.
  const oldImports = A.filter(importStatements, (statement) => {
    if (statement["importKind"] === "type" || isNewImport(statement)) return false
    return field(statement, "source").pipe(
      O.flatMap(textOf),
      O.exists((module) => isOwnIdentity(module) || isOldIdentityModule(module))
    )
  })
  const oldImportNames = A.flatMap(oldImports, (statement) =>
    A.filterMap(
      list(statement, "specifiers"),
      Filter.fromPredicateOption((specifier) => O.flatMap(field(specifier, "local"), identifierName))
    )
  )
  const composerLike = (name: string): boolean => /^\$[A-Za-z0-9]*$/.test(name)

  /** The root identifier of a chain of `.create(...)` calls on an old composer: `$KernelId` of `$KernelId.create("A")`. */
  const createRoot: {
    (names: ReadonlyArray<string>): (node: Node) => O.Option<Node>
    (node: Node, names: ReadonlyArray<string>): O.Option<Node>
  } = dual(2, (node: Node, names: ReadonlyArray<string>): O.Option<Node> => {
    const at = bare(node)
    if (at.type === syntaxNodeTypes.Identifier)
      return O.exists(identifierName(at), (name) => A.contains(names, name)) ? O.some(at) : O.none()
    if (at.type !== "CallExpression") return O.none()
    return O.flatMap(bareAt(at, "callee"), (callee) =>
      callee.type === "MemberExpression" && O.contains(memberProperty(callee), "create")
        ? O.flatMap(bareAt(callee, "object"), (object) => createRoot(object, names))
        : O.none()
    )
  })

  // `const $I = $KernelId.create("Role")`: the file's own composers, at the top of the file, deleted by the fix.
  const aliases = A.filterMap(
    body,
    Filter.fromPredicateOption((statement) => {
      if (statement.type !== "VariableDeclaration") return O.none()
      const declarators = list(statement, "declarations")
      if (A.length(declarators) !== 1) return O.none()
      return O.flatMap(A.head(declarators), (declarator) =>
        field(declarator, "id").pipe(
          O.flatMap(identifierName),
          O.flatMap((name) =>
            O.flatMap(bareAt(declarator, "init"), (init) =>
              init.type === "CallExpression" && O.isSome(createRoot(init, oldImportNames))
                ? O.some({ name, statement, declarator, root: createRoot(init, oldImportNames) })
                : O.none()
            )
          )
        )
      )
    })
  )
  const oldNames = A.appendAll(
    oldImportNames,
    A.map(aliases, (alias) => alias.name)
  )
  const isOld = (name: string): boolean => A.contains(oldNames, name)

  type Finding = { readonly left: FixLeft } | { readonly rewrite: Rewrite }

  // Nodes a rule has taken, by their start: another rule leaves them alone.
  const taken = MutableHashSet.empty<number>()
  // The identifiers of the old composer a rewrite replaced, by their start.
  const rootsDone = MutableHashSet.empty<number>()

  const leave = (at: { readonly node: Node; readonly reason: string }): Finding => ({
    left: { line: lineOf(at.node.start), text: textAt(at.node.start), reason: at.reason }
  })
  const rewrite = (at: {
    readonly node: Node
    readonly what: string
    readonly edits: ReadonlyArray<Edit>
  }): Finding => ({
    rewrite: { at: at.node.start, what: at.what, edits: at.edits }
  })
  const replace: { (text: string): (node: Node) => Edit; (node: Node, text: string): Edit } = dual(
    2,
    (node: Node, text: string): Edit => ({ start: node.start, end: node.end, text })
  )
  const insert: { (text: string): (offset: number) => Edit; (offset: number, text: string): Edit } = dual(
    2,
    (offset: number, text: string): Edit => ({ start: offset, end: offset, text })
  )
  const typeArgumentsGone = (call: Node): ReadonlyArray<Edit> =>
    O.match(field(call, "typeArguments"), { onNone: () => [], onSome: (types) => [replace(types, "")] })

  const commentsIn = (range: { readonly start: number; readonly end: number }): string =>
    A.join(
      A.map(
        A.filter(parsed.comments, (c) => c.start >= range.start && c.end <= range.end),
        (c) => Str.slice(c.start, c.end)(source) + (isLineCommentType(c.type) ? "\n" : " ")
      ),
      ""
    )

  /** The edit that takes a property out of a record, with its comma and the space after it; comments are kept. */
  const propertyGone = (property: Node): Edit => {
    const text = commentsIn(property)
    const after = Str.slice(property.end)(source)
    const comma = /^[ \t]*,[ \t]*(\r?\n[ \t]*)?/.exec(after)
    if (comma !== null) return { start: property.start, end: property.end + comma[0].length, text }
    const before = Str.slice(0, property.start)(source)
    const previous = /,\s*$/.exec(before)
    return previous !== null
      ? { start: previous.index, end: property.end, text }
      : { start: property.start, end: property.end, text }
  }

  /**
   * `x.annotate(r)` as the composer's step of a pipe, `r` less the edits inside it: on a plain `x`,
   * `x.pipe($I.annotate("X", r))`; on `x.pipe(a, b)`, `x.pipe(a, b, $I.annotate("X", r))`, since a second `.pipe`
   * after a first is what the language service's `unnecessaryPipeChain` refuses.
   */
  const methodToStep = (at: {
    readonly call: Node
    readonly record: Node
    readonly name: string
    readonly inside: ReadonlyArray<Edit>
  }): ReadonlyArray<Edit> => {
    const { call, record, name, inside } = at
    const callee = bareAt(call, "callee")
    const property = O.flatMap(callee, (c) => field(c, "property"))
    const piped = callee.pipe(
      O.flatMap((c) => bareAt(c, "object")),
      O.filter(
        (object) =>
          object.type === "CallExpression" &&
          O.exists(
            bareAt(object, "callee"),
            (c) => c.type === "MemberExpression" && O.contains(memberProperty(c), "pipe")
          ) &&
          !A.isReadonlyArrayEmpty(argumentsOf(object))
      )
    )
    const prefix = `$I.annotate(${quoted(name)}, `
    // The record's text when it moves, its own edits made on the text that moves.
    const moved = (): string =>
      applied({
        source: sourceOf(record),
        edits: A.map(inside, (edit) => ({
          start: edit.start - record.start,
          end: edit.end - record.start,
          text: edit.text
        }))
      })
    // `x.annotate(r).pipe(a)`: the step goes first in the pipe that follows.
    const following = parentOf(call).pipe(
      O.flatMap((member) =>
        member.type === "MemberExpression" &&
        O.exists(bareAt(member, "object"), (object) => object.start === call.start && object.end === call.end) &&
        O.contains(memberProperty(member), "pipe")
          ? parentOf(member)
          : O.none()
      ),
      O.filter((next) => next.type === "CallExpression" && !A.isReadonlyArrayEmpty(argumentsOf(next)))
    )
    const receiverEnd = callee.pipe(
      O.flatMap((c) => bareAt(c, "object")),
      O.getOrElse(() => call)
    ).end
    const trivia =
      commentsIn({ start: receiverEnd, end: record.start }) + commentsIn({ start: record.end, end: call.end })
    if (O.isNone(piped) && O.isSome(following))
      return O.match(A.head(list(following.value, "arguments")), {
        onNone: () => [],
        onSome: (firstArg) => [
          {
            start: receiverEnd,
            end: call.end,
            text: trivia
          },
          insert(firstArg.start, `${prefix}${moved()}), `)
        ]
      })
    return O.match(piped, {
      onNone: () =>
        O.match(property, {
          onNone: () => [],
          onSome: (prop) =>
            A.appendAll(
              [replace(prop, "pipe"), insert(record.start, prefix)],
              A.append(inside, insert(record.end, ")"))
            )
        }),
      onSome: (pipeCall) =>
        O.match(A.last(list(pipeCall, "arguments")), {
          onNone: () => [],
          onSome: (lastArg) => [
            insert(lastArg.end, `, ${prefix}${moved()})`),
            { start: pipeCall.end, end: call.end, text: trivia }
          ]
        })
    })
  }

  // -------------------------------------------------------------------------------------------------------------
  // Chains of schema steps

  interface Step {
    readonly name: string
    readonly node: Node
    /** `x.annotate(r)` is a method; `S.annotate(r)` in a pipe is an argument. */
    readonly form: "method" | "argument"
  }

  const chainOf = (node: Node): { readonly base: Node; readonly steps: ReadonlyArray<Step> } => {
    const parts = callPartsOf(node)
    if (Result.isFailure(parts)) return { base: parts.failure, steps: [] }
    const { args, at, callee } = parts.success
    const isPipe = O.exists(identifierName(callee), (name) =>
      imports.pipe(
        HashMap.get(name),
        O.exists((imported) => imported.module === functionModule && O.contains(imported.imported, "pipe"))
      )
    )
    if (isPipe)
      return O.match(A.head(args), {
        onNone: () => ({ base: at, steps: [] }),
        onSome: (self) => {
          const inner = chainOf(self)
          return {
            base: inner.base,
            steps: A.appendAll(
              inner.steps,
              A.map(A.drop(args, 1), (arg): Step => ({ name: stepName(arg), node: arg, form: "argument" }))
            )
          }
        }
      })
    if (callee.type !== "MemberExpression") return { base: at, steps: [] }
    const method = O.getOrElse(memberProperty(callee), () => "call")
    const object = O.getOrElse(bareAt(callee, "object"), () => callee)
    const onModule = O.exists(
      identifierName(object),
      (name) =>
        imports.pipe(
          HashMap.get(name),
          O.exists((imported) => imported.namespace)
        ) ||
        isComposer(name) ||
        isOld(name)
    )
    if (onModule) return { base: at, steps: [] }
    const inner = object.type === syntaxNodeTypes.Identifier ? { base: object, steps: [] } : chainOf(object)
    if (method === "pipe")
      return {
        base: inner.base,
        steps: A.appendAll(
          inner.steps,
          A.map(args, (arg): Step => ({ name: stepName(arg), node: arg, form: "argument" }))
        )
      }
    return { base: inner.base, steps: A.append<Step, Step>(inner.steps, { name: method, node: at, form: "method" }) }
  }

  const hasIdentifier = (record: Node): boolean =>
    record.type === "ObjectExpression" && O.isSome(propertyIn(record, "identifier"))

  /** Whether a node is a call of a composer, old or new, or the old template tag. */
  const byComposer = (node: Node): boolean => {
    const at = bare(node)
    if (at.type === "TaggedTemplateExpression") return O.exists(rootOf(at), isOld)
    return at.type === "CallExpression" && O.exists(rootOf(at), (name) => isOld(name) || isComposer(name))
  }

  /** Whether the base of a chain names the schema already: `$I.annotate(self, "X", r)`. */
  const baseNamed = (node: Node): boolean => byComposer(node)

  /** Whether a step names the schema already: a verb, an old verb, or an annotation record with an identifier. */
  const namesIt = (node: Node): boolean => {
    const at = bare(node)
    if (byComposer(at)) return true
    if (at.type !== "CallExpression" || !annotationCallee.test(stepName(at))) return false
    return A.some(argumentsOf(at), (arg) => hasIdentifier(arg) || byComposer(arg))
  }

  /** Whether a chain's base or one of its steps names the schema already. */
  const chainNamed = (chain: { readonly base: Node; readonly steps: ReadonlyArray<Step> }): boolean =>
    baseNamed(chain.base) || A.some(chain.steps, (step) => namesIt(step.node))

  const isSchemaValue = (node: Node): boolean => {
    const chain = chainOf(node)
    if (ordinaryReceiver(resolve(chain.base))) return false
    const fromSchema = O.exists(
      chainRoot(chain.base),
      ({ object, property }) =>
        isModule({ name: object, modules: [schemaModule] }) &&
        (/^[A-Z]/.test(property) || A.contains(schemaMakers, property))
    )
    const literalKit = isLiteralKitCall(chain.base)
    const named = chainNamed(chain)
    const schemaStep = A.some(chain.steps, (step) =>
      bareAt(step.node, "callee").pipe(
        O.flatMap(memberNames),
        O.exists(({ object }) => isModule({ name: object, modules: [schemaModule] }))
      )
    )
    const schemaMethod = A.some(
      chain.steps,
      (step) =>
        step.form === "method" &&
        A.contains(schemaMethods, step.name) &&
        (step.name !== "annotate" || A.some(argumentsOf(step.node), (arg) => arg.type === "ObjectExpression"))
    )
    return fromSchema || literalKit || named || schemaStep || schemaMethod
  }

  /** The record of an annotating step: `r` of `x.annotate(r)` or of `S.annotate(r)`. */
  const annotateRecord = (step: Step): O.Option<Node> => {
    if (step.name !== "annotate" || step.node.type !== "CallExpression") return O.none()
    const args = argumentsOf(step.node)
    if (A.length(args) !== 1) return O.none()
    if (
      step.form === "argument" &&
      !bareAt(step.node, "callee").pipe(
        O.flatMap(memberNames),
        O.exists(({ object }) => isModule({ name: object, modules: [schemaModule] }))
      )
    )
      return O.none()
    return O.filter(A.head(args), (record) => record.type === "ObjectExpression")
  }

  /** The edits that turn an annotating step into the composer's, with the name. */
  const annotateEdits = (at: {
    readonly step: Step
    readonly record: Node
    readonly name: string
  }): ReadonlyArray<Edit> => {
    const { step, record, name } = at
    if (step.form === "method") return methodToStep({ call: step.node, record, name, inside: [] })
    return O.match(bareAt(step.node, "callee"), {
      onNone: () => [],
      onSome: (callee) => [replace(callee, "$I.annotate"), insert(record.start, `${quoted(name)}, `)]
    })
  }

  /** An exported schema or an `S.Opaque` class with no name: its last `{ description }` annotation takes the name. */
  const importedReceiver = (value: Node): boolean => {
    const base = chainOf(value).base
    return bindings.unboundName(base).pipe(
      O.flatMap((name) => HashMap.get(imports, name)),
      O.exists((entry) => entry.module !== schemaModule)
    )
  }

  const nameChain = (at: {
    readonly value: Node
    readonly name: string
    readonly where: Node
  }): Finding | undefined => {
    const chain = chainOf(at.value)
    if (chainNamed(chain)) return
    if (importedReceiver(at.value))
      return leave({
        node: at.where,
        reason:
          "the imported receiver may have an ordinary method; verify its schema type before adding a composer annotation"
      })
    const index = A.findLastIndex(chain.steps, (step) => O.isSome(annotateRecord(step)))
    return O.match(index, {
      onNone: () =>
        leave({ node: at.where, reason: `${at.name} has no name and no description: a person writes the description` }),
      onSome: (i) => {
        const after = A.drop(chain.steps, i + 1)
        const step = A.getUnsafe(chain.steps, i)
        const record = annotateRecord(step)
        if (!A.every(after, (later) => preservesName({ node: later.node, imports, bindings })))
          return leave({
            node: step.node,
            reason: `${at.name}'s description is on a step followed by ${A.join(
              A.map(
                A.filter(after, (later) => !preservesName({ node: later.node, imports, bindings })),
                (later) => later.name
              ),
              ", "
            )}, which drops an identifier: a person moves it`
          })
        return O.match(record, {
          onNone: () => undefined,
          onSome: (node) => {
            if (describedIn(O.some(node)) !== "Literal")
              return leave({ node, reason: `${at.name}'s annotation has no description: a person writes it` })
            MutableHashSet.add(taken, node.start)
            return rewrite({
              node,
              what: `name ${at.name}`,
              edits: annotateEdits({ step, record: node, name: at.name })
            })
          }
        })
      }
    })
  }

  // -------------------------------------------------------------------------------------------------------------
  // The rules

  const isCheck = (call: Node): boolean => {
    const factory = bareAt(call, "callee").pipe(O.map(resolve), O.flatMap(bareAt("callee")))
    if (
      factory.pipe(
        O.flatMap(memberNames),
        O.exists(
          ({ object, property }) => isModule({ name: object, modules: [schemaModule] }) && property === "makeIsBetween"
        )
      )
    )
      return true
    return bareAt(call, "callee").pipe(
      O.flatMap(memberNames),
      O.exists(
        ({ object, property }) =>
          isModule({ name: object, modules: [schemaModule] }) && /^(makeFilter|is[A-Z].*)$/.test(property)
      )
    )
  }
  const oldTemplate = (node: Node): Finding | undefined => {
    const root = O.flatMap(bareAt(node, "tag"), (tag) => createRoot(tag, oldNames))
    if (O.isNone(root)) return
    MutableHashSet.add(taken, node.start)
    return field(node, "quasi").pipe(
      O.flatMap(textOf),
      O.match({
        onNone: () =>
          leave({ node, reason: "a template with a hole names nothing the law can read: a person writes the name" }),
        onSome: (name) => {
          MutableHashSet.add(rootsDone, root.value.start)
          return rewrite({ node, what: `$I.id(${quoted(name)})`, edits: [replace(node, `$I.id(${quoted(name)})`)] })
        }
      })
    )
  }

  type FinishRewrite = (edit: { readonly what: string; readonly edits: ReadonlyArray<Edit> }) => Finding

  const oldAnnotation = ({
    node,
    parent,
    callee,
    first,
    done
  }: {
    readonly node: Node
    readonly parent: O.Option<Node>
    readonly callee: Node
    readonly first: O.Option<Node>
    readonly done: FinishRewrite
  }): Finding | undefined => {
    // annote and annoteError outside a class's record: `.annotate(old)` is `.pipe($I.annotate(...))`, `S.annotate(old)`
    // is `$I.annotate(...)`, and anything else takes the record `$I.named` makes.
    const holder = O.filter(
      parent,
      (above) =>
        above.type === "CallExpression" &&
        A.length(argumentsOf(above)) === 1 &&
        O.exists(A.head(argumentsOf(above)), (arg) => arg.start === node.start)
    )
    const holderCallee = O.flatMap(holder, (above) => bareAt(above, "callee"))
    const holderMember = O.flatMap(holderCallee, memberNames)
    if (
      O.exists(
        holderMember,
        ({ object, property }) => property === "annotate" && isModule({ name: object, modules: [schemaModule] })
      )
    )
      return O.match(holder, {
        onNone: () => undefined,
        onSome: (above) =>
          done({
            what: "$I.annotate",
            edits: [
              { start: above.start, end: O.getOrElse(first, () => node).start, text: "$I.annotate(" },
              { start: node.end, end: above.end, text: "" }
            ]
          })
      })
    if (O.exists(holderCallee, (c) => c.type === "MemberExpression" && O.contains(memberProperty(c), "annotate")))
      return holderCallee.pipe(
        O.flatMap((c) => field(c, "property")),
        O.match({
          onNone: () => undefined,
          onSome: (property) =>
            done({
              what: ".pipe($I.annotate)",
              edits: [replace(property, "pipe"), replace(callee, "$I.annotate"), ...typeArgumentsGone(node)]
            })
        })
      )
    if (!O.exists(parent, (holder) => isBlockCall(holder) || stepName(holder) === "annotateEncoded"))
      return leave({ node, reason: "the record has no naming position: a person decides where the name belongs" })
    return done({ what: "$I.named", edits: [replace(callee, "$I.named"), ...typeArgumentsGone(node)] })
  }

  const rewriteOldAnnotation = ({
    node,
    parent,
    callee,
    first,
    record,
    verb,
    done
  }: {
    readonly node: Node
    readonly parent: O.Option<Node>
    readonly callee: Node
    readonly first: O.Option<Node>
    readonly record: Node
    readonly verb: string
    readonly done: FinishRewrite
  }): Finding | undefined => {
    if (verb === "annoteSchema")
      return done({ what: "$I.annotate", edits: [replace(callee, "$I.annotate"), ...typeArgumentsGone(node)] })
    if (verb === "annoteKey")
      return O.match(schemaName, {
        onNone: () =>
          leave({
            node,
            reason: "annoteKey becomes S.annotateKey, and the file does not import effect/Schema whole"
          }),
        onSome: ([s]) =>
          done({ what: "S.annotateKey", edits: [{ start: node.start, end: record.start, text: `${s}.annotateKey(` }] })
      })
    return oldAnnotation({ node, parent, callee, first, done })
  }

  const oldCall = ({
    node,
    parent,
    callee,
    root,
    verb
  }: {
    readonly node: Node
    readonly parent: O.Option<Node>
    readonly callee: Node
    readonly root: Node
    readonly verb: string
  }): Finding | undefined => {
    const args = argumentsOf(node)
    if (!A.contains(oldVerbs, verb))
      return leave({ node, reason: `the old composer's ${verb} has no counterpart: a person rewrites it` })
    const done: FinishRewrite = ({ what, edits }) => {
      MutableHashSet.add(rootsDone, root.start)
      return rewrite({ node, what, edits })
    }
    if (verb === "make")
      return O.match(A.head(args), {
        onNone: () => leave({ node, reason: "make with no name" }),
        onSome: (name) => done({ what: "$I.id", edits: [replace(node, `$I.id(${sourceOf(name)})`)] })
      })
    if (A.length(args) < 2) return leave({ node, reason: `${verb} with no record: a person writes the description` })
    const record = A.getUnsafe(args, 1)
    if (O.exists(parent, isCheck)) return done({ what: "plain check record", edits: [replace(node, sourceOf(record))] })
    if (verb !== "annoteKey" && describedIn(O.some(record)) !== "Literal")
      return leave({
        node: record,
        reason: "a person supplies the nonblank description before converting the composer"
      })
    return rewriteOldAnnotation({ node, parent, callee, first: A.head(args), record, verb, done })
  }

  /** A call of the old composer, or its template tag. */
  const oldRule = ({ node, parent }: { readonly node: Node; readonly parent: O.Option<Node> }): Finding | undefined => {
    if (MutableHashSet.has(taken, node.start)) return
    if (node.type === "TaggedTemplateExpression") return oldTemplate(node)
    if (node.type !== "CallExpression") return
    const callee = O.getOrElse(bareAt(node, "callee"), () => node)
    if (callee.type !== "MemberExpression") return
    const root = O.flatMap(bareAt(callee, "object"), (object) => createRoot(object, oldNames))
    if (O.isNone(root)) return
    const verb = O.getOrElse(memberProperty(callee), () => "")
    if (verb === "create") return // A `create` the aliases did not take is left whole: the root stays, and the file with it.
    MutableHashSet.add(taken, node.start)
    return oldCall({ node, parent, callee, root: root.value, verb })
  }

  const isOldMake = (node: Node): boolean => {
    if (node.type !== "CallExpression") return false
    const callee = O.filter(bareAt(node, "callee"), (callee) => callee.type === "MemberExpression")
    if (!callee.pipe(O.flatMap(memberProperty), O.contains("make"))) return false
    return callee.pipe(
      O.flatMap(bareAt("object")),
      O.exists((object) => O.isSome(createRoot(object, oldNames)))
    )
  }

  const annotatePlacement = ({
    call,
    callee,
    name
  }: {
    readonly call: Node
    readonly callee: Node
    readonly name: string
  }): O.Option<"module" | "method"> => {
    if (name !== "annotate" || A.length(argumentsOf(call)) !== 1) return O.none()
    if (O.exists(memberNames(callee), ({ object }) => isModule({ name: object, modules: [schemaModule] })))
      return O.some("module")
    return callee.type === "MemberExpression" ? O.some("method") : O.none()
  }

  const annotationRecord = ({
    node,
    above,
    calleeName,
    name,
    property,
    markMake
  }: {
    readonly node: Node
    readonly above: Node
    readonly calleeName: string
    readonly name: string
    readonly property: Node
    readonly markMake: () => void
  }): Finding | undefined => {
    const gone = propertyGone(property)
    const calleeNode = O.getOrElse(bareAt(above, "callee"), () => above)
    if (calleeName === "annotateKey")
      return leave({ node, reason: `a key's record names ${name}: a key takes no identifier, a person decides` })
    const placement = annotatePlacement({ call: above, callee: calleeNode, name: calleeName })
    if (O.isSome(placement)) {
      markMake()
      return rewrite(
        placement.value === "module"
          ? {
              node,
              what: `$I.annotate(${quoted(name)})`,
              edits: [replace(calleeNode, "$I.annotate"), insert(node.start, `${quoted(name)}, `), gone]
            }
          : {
              node,
              what: `.pipe($I.annotate(${quoted(name)}))`,
              edits: methodToStep({ call: above, record: node, name, inside: [gone] })
            }
      )
    }
    if (!isBlockCall(above) && calleeName !== "annotateEncoded")
      return leave({ node, reason: "the record has no naming position" })
    markMake()
    return rewrite({
      node,
      what: `$I.named(${quoted(name)})`,
      edits: [insert(node.start, `$I.named(${quoted(name)}, `), gone, insert(node.end, ")")]
    })
  }

  const annotationTarget = ({
    call,
    name,
    check
  }: {
    readonly call: O.Option<Node>
    readonly name: string
    readonly check: boolean
  }): boolean => annotationCallee.test(name) || check || O.exists(call, isBlockCall)

  const recordIdentifier = ({ node, parent }: { readonly node: Node; readonly parent: O.Option<Node> }) => {
    if (MutableHashSet.has(taken, node.start) || node.type !== "ObjectExpression") return O.none()
    if (
      O.exists(parent, (call) =>
        bareAt(call, "callee").pipe(O.flatMap(bareAt("object")), O.map(resolve), O.exists(ordinaryReceiver))
      )
    )
      return O.none()
    const property = propertyIn(node, "identifier")
    const value = O.flatMap(property, (p) => bareAt(p, "value"))
    const oldMake = O.filter(value, isOldMake)
    const given = value.pipe(
      O.flatMap(textOf),
      O.map(lastSegment),
      O.orElse(() =>
        oldMake.pipe(
          O.flatMap((call) => A.head(argumentsOf(call))),
          O.flatMap(textOf)
        )
      )
    )
    return O.all({ property, name: given, oldMake: O.some(oldMake) })
  }

  // A converted record also consumes the old composer's `make` call and its root.
  const markOldMaker = (oldMake: O.Option<Node>): void => {
    if (O.isNone(oldMake)) return
    const make = oldMake.value
    MutableHashSet.add(taken, make.start)
    const object = O.flatMap(bareAt(make, "callee"), bareAt("object"))
    const root = O.flatMap(object, (node) => createRoot(node, oldNames))
    if (O.isSome(root)) MutableHashSet.add(rootsDone, root.value.start)
  }

  /** A record with a hand-written `identifier:` (a literal, or the old composer's `make`). */
  const recordRule = ({
    node,
    parent
  }: {
    readonly node: Node
    readonly parent: O.Option<Node>
  }): Finding | undefined => {
    const named = recordIdentifier({ node, parent })
    if (O.isNone(named)) return undefined
    const { property, name, oldMake } = named.value
    const call = O.filter(parent, (above) => above.type === "CallExpression")
    const calleeName = call.pipe(
      O.map(stepName),
      O.getOrElse(() => "")
    )
    const check = O.exists(call, isCheck)
    if (!annotationTarget({ call, name: calleeName, check })) return undefined
    if (O.exists(call, importedReceiver))
      return leave({
        node,
        reason: "the imported receiver may have an ordinary method; verify its schema type before converting its record"
      })
    MutableHashSet.add(taken, node.start)
    const markMake = () => markOldMaker(oldMake)
    if (check) {
      markMake()
      return rewrite({ node, what: "plain check record", edits: [propertyGone(property)] })
    }
    return moveRecord({ node, call, calleeName, name, property, markMake })
  }

  const moveRecord = ({
    node,
    call,
    calleeName,
    name,
    property,
    markMake
  }: {
    readonly node: Node
    readonly call: O.Option<Node>
    readonly calleeName: string
    readonly name: string
    readonly property: Node
    readonly markMake: () => void
  }): Finding | undefined => {
    if (describedIn(O.some(node)) !== "Literal")
      return leave({ node, reason: `the record naming ${name} has no description of its own: a person writes it` })
    if (O.isNone(call))
      return leave({
        node,
        reason: `the record naming ${name} is not an argument of a call: a person moves the name`
      })
    const above = call.value
    if (!A.some(argumentsOf(above), (arg) => arg.start === node.start))
      return leave({ node, reason: `the record naming ${name} is not an argument of its call` })
    return annotationRecord({ node, above, calleeName, name, property, markMake })
  }

  function* schemaClassFindings({
    node,
    scope,
    first,
    outer,
    property,
    className
  }: {
    readonly node: Node
    readonly scope: Scope
    readonly first: Node
    readonly outer: Node
    readonly property: string
    readonly className: string
  }): Generator<Finding> {
    const recordIndex = R.get(classMakers, property).pipe(
      O.map((maker) => maker.record),
      O.getOrElse(() => 1)
    )
    const record = A.get(argumentsOf(outer), recordIndex)
    const idArg = A.head(argumentsOf(first))
    // The name the record gives, when it gives one: the old composer's, `$I.named`'s or a hand-written identifier.
    const recordGiven = O.flatMap(record, (r) => {
      if (r.type === "ObjectExpression")
        return propertyIn(r, "identifier").pipe(
          O.flatMap((p) => bareAt(p, "value")),
          O.flatMap(textOf),
          O.map(lastSegment)
        )
      if (r.type === "CallExpression" && O.exists(rootOf(r), (n) => isOld(n) || isComposer(n)))
        return O.flatMap(A.head(argumentsOf(r)), textOf)
      return O.none()
    })
    // The record: plain, its name moved to the class's identifier.
    yield* record.pipe(
      O.match({
        onNone: () => undefined,
        onSome: (r) => {
          if (r.type === "CallExpression") {
            const rootNode = O.flatMap(bareAt(r, "callee"), (c) =>
              c.type === "MemberExpression" ? O.flatMap(bareAt(c, "object"), (o) => createRoot(o, oldNames)) : O.none()
            )
            const isNamed = bareAt(r, "callee").pipe(
              O.flatMap(memberNames),
              O.exists(({ object: o, property: p }) => isComposer(o) && p === "named")
            )
            if (O.isNone(rootNode) && !isNamed) return
            MutableHashSet.add(taken, r.start)
            const inner = A.get(argumentsOf(r), 1)
            return O.match(inner, {
              onNone: () =>
                leave({
                  node: r,
                  reason: `${className}'s record names it and gives no description: a person writes { description }`
                }),
              onSome: (plain) => {
                O.match(rootNode, {
                  onNone: () => undefined,
                  onSome: (root) => {
                    MutableHashSet.add(rootsDone, root.start)
                  }
                })
                return rewrite({
                  node: r,
                  what: `${className}'s record made plain`,
                  edits: [
                    { start: r.start, end: plain.start, text: "" },
                    { start: plain.end, end: r.end, text: "" }
                  ]
                })
              }
            })
          }
          if (r.type === "ObjectExpression" && hasIdentifier(r)) {
            MutableHashSet.add(taken, r.start)
            if (A.length(list(r, "properties")) < 2)
              return leave({
                node: r,
                reason: `${className}'s record holds only its identifier: a person writes the description`
              })
            return O.match(propertyIn(r, "identifier"), {
              onNone: () => undefined,
              onSome: (p) =>
                rewrite({ node: r, what: `${className}'s identifier out of its record`, edits: [propertyGone(p)] })
            })
          }
          return undefined
        }
      }),
      A.fromNullishOr
    )
    // The identifier: `$I.id("<name>")` in the first call.
    const idName = O.getOrElse(recordGiven, () => className)
    yield* idArg.pipe(
      O.match({
        onNone: () => {
          if (scope.inFunction)
            return leave({ node, reason: `${className} is built inside a function: a person decides its name` })
          return rewrite({
            node: first,
            what: `$I.id(${quoted(idName)})`,
            edits: [insert(first.end - 1, `$I.id(${quoted(idName)})`)]
          })
        },
        onSome: (id) => {
          const text = textOf(id)
          if (O.isSome(text)) {
            if (scope.inFunction)
              return leave({ node: id, reason: `${className} is built inside a function: a person decides its name` })
            MutableHashSet.add(taken, id.start)
            return rewrite({
              node: id,
              what: `$I.id`,
              edits: [replace(id, `$I.id(${quoted(lastSegment(text.value))})`)]
            })
          }
          if (byComposer(id)) return
          return leave({ node: id, reason: `${className}'s identifier is an expression: a person writes the name` })
        }
      }),
      A.fromNullishOr
    )
  }

  const schemaClassMaker = ({ object, property }: { readonly object: string; readonly property: string }): boolean => {
    if (isModule({ name: object, modules: [schemaModule] })) return R.has(classMakers, property)
    return property === "extend" || (property === "Class" && isModule({ name: object, modules: [modelModule] }))
  }

  const composerClassOnly = ({ outer, property }: { readonly outer: Node; readonly property: string }): boolean => {
    const index = R.get(classMakers, property).pipe(
      O.map((maker) => maker.record),
      O.getOrElse(() => 1)
    )
    return O.exists(A.get(argumentsOf(outer), index), (record) => O.exists(rootOf(record), isOld))
  }

  const classHeritage = ({ node, scope }: { readonly node: Node; readonly scope: Scope }) => {
    const call = (node: Node) => node.type === "CallExpression"
    const outer = O.filter(bareAt(node, "superClass"), call)
    const first = outer.pipe(O.flatMap(bareAt("callee")), O.filter(call))
    return O.all({
      className: field(node, "id").pipe(
        O.flatMap(identifierName),
        O.orElse(() => scope.binding)
      ),
      outer,
      first,
      maker: first.pipe(O.flatMap(bareAt("callee")), O.flatMap(memberNames))
    })
  }

  const matchKey = ({
    text,
    leaf,
    persisted
  }: {
    readonly text: string
    readonly leaf: string
    readonly persisted: boolean
  }) => {
    const prefix = input.package.name + "/"
    const group = Str.slice(prefix.length, -leaf.length - 1)(text)
    const { accepts } = requestGroupRule({ packageName: input.package.name, name: leaf })
    const exact = persisted ? text === prefix + group + "/" + leaf && accepts(group) : text === prefix + leaf
    return { group, exact: exact && isKeySegment(leaf) }
  }

  const keyRepair = ({
    key,
    name,
    scope,
    persisted
  }: {
    readonly key: Node
    readonly name: string
    readonly scope: Scope
    readonly persisted: boolean
  }): Finding | undefined => {
    // A legacy tag or call may have embedded a module segment. The general legacy rewrite cannot prove equality.
    if (O.exists(rootOf(key), isOld)) {
      MutableHashSet.add(taken, key.start)
      return leave({ node: key, reason: "Verify the old composer’s full service key before replacing it" })
    }
    const text = textOf(key)
    if (O.isNone(text)) return
    const leaf = Str.capitalize(name)
    const { group, exact } = matchKey({ text: text.value, leaf, persisted })
    if (scope.inFunction || !exact)
      return leave({
        node: key,
        reason: `Verify the stored key for ${name} before composing it. Keep every segment unchanged.`
      })
    MutableHashSet.add(taken, key.start)
    const what = persisted ? "$I.requestContext" : "$I.id"
    const args = persisted ? [quoted(group), quoted(leaf)] : [quoted(leaf)]
    return rewrite({ node: key, what, edits: [replace(key, what + "(" + A.join(args, ", ") + ")")] })
  }

  const serviceFactory = ({ object, property }: { readonly object: string; readonly property: string }) =>
    property === "Service" && isModule({ name: object, modules: [contextModule, ...middlewareModules] })

  function* namedClassFactory({
    node,
    scope,
    outer,
    className,
    object,
    property
  }: {
    readonly node: Node
    readonly scope: Scope
    readonly outer: Node
    readonly className: string
    readonly object: string
    readonly property: string
  }): Generator<Finding> {
    if (isModule({ name: object, modules: [schemaModule] }) && property === "Opaque") {
      if (scope.inFunction) return
      yield* A.head(argumentsOf(outer)).pipe(
        O.match({
          onNone: () => undefined,
          onSome: (value) => nameChain({ value, name: className, where: node })
        }),
        A.fromNullishOr
      )
      return
    }

    const persisted = property === "RequestContext" && isModule({ name: object, modules: domainModules })
    if (!persisted && !serviceFactory({ object, property })) return
    yield* A.head(argumentsOf(outer)).pipe(
      O.flatMap((key) => O.fromNullishOr(keyRepair({ key, name: className, scope, persisted }))),
      O.toArray
    )
  }

  /** A class: a schema class, an `S.Opaque`, a service, a middleware or a request context. */
  function* classRule({ node, scope }: { readonly node: Node; readonly scope: Scope }): Generator<Finding> {
    const heritage = classHeritage({ node, scope })
    if (O.isNone(heritage)) return
    const { className, outer, first, maker } = heritage.value
    const { object, property } = maker
    const isSchemaClass = schemaClassMaker(maker)
    if (input.tests === true && !(isSchemaClass && composerClassOnly({ outer, property }))) return

    if (isSchemaClass) {
      yield* schemaClassFindings({ node, scope, first, outer, property, className })
      return
    }

    yield* namedClassFactory({ node, scope, outer, className, object, property })
  }

  /** A const: a reference, or an exported schema with no name. */
  const constRule = (at: {
    readonly name: string
    readonly init: Node
    readonly scope: Scope
    readonly exported: boolean
  }): Finding | undefined => {
    const { init, name, scope } = at
    const member = O.some(init).pipe(
      O.filter((i) => i.type === "CallExpression"),
      O.flatMap((call) => O.flatMap(bareAt(call, "callee"), memberNames))
    )
    if (
      O.exists(
        member,
        ({ object, property }) =>
          isModule({ name: object, modules: [contextModule] }) && (property === "Reference" || property === "Service")
      )
    ) {
      return O.match(A.head(argumentsOf(init)), {
        onNone: () => undefined,
        onSome: (key) => keyRepair({ key, name, scope, persisted: false })
      })
    }
    if (!at.exported || !scope.top || scope.inFunction) return
    if (init.type === "ClassExpression" || !isSchemaValue(init)) return
    return nameChain({ value: init, name, where: init })
  }

  /** A block of `@alchemy.run/domain`, whose bare record takes `$I.named` with the block's own literal. */
  const isBlockCall = (call: Node): boolean =>
    isBlockCallOf({
      call,
      imports,
      isDomain: (name: string) => isModule({ name, modules: domainModules }),
      moduleOf: (name: string) =>
        imports.pipe(
          HashMap.get(name),
          O.map((imported) => imported.module)
        )
    })

  const canNameBlockRecord = (record: Node): boolean =>
    record.type === "ObjectExpression" && !MutableHashSet.has(taken, record.start) && !hasIdentifier(record)

  const blockRule = ({ call, scope }: { readonly call: Node; readonly scope: Scope }): Finding | undefined => {
    const args = argumentsOf(call)
    // A block's name is its own literal; a decision has none (it takes its command), and is named by its class.
    const own = stepName(call) === "Decision" ? scope.binding : O.flatMap(A.head(args), textOf)
    if (O.isNone(own))
      return leave({
        node: call,
        reason: "a block with no literal and no class to take a name from: a person writes it"
      })
    if (A.length(args) < 3)
      return leave({ node: call, reason: `block ${own.value} has no record: a person writes { description }` })
    const record = A.getUnsafe(args, A.length(args) - 1)
    if (!canNameBlockRecord(record)) return
    if (scope.inFunction)
      return leave({ node: call, reason: `block ${own.value} is built inside a function: a person decides` })
    if (describedIn(O.some(record)) !== "Literal")
      return leave({ node: record, reason: `block ${own.value}'s record has no description: a person writes it` })
    MutableHashSet.add(taken, record.start)
    return rewrite({
      node: record,
      what: `$I.named(${quoted(own.value)})`,
      edits: [insert(record.start, `$I.named(${quoted(own.value)}, `), insert(record.end, ")")]
    })
  }

  const methodAnnotation = (node: Node): O.Option<Node> => {
    if (node.type !== "CallExpression") return O.none()
    const callee = O.filter(bareAt(node, "callee"), (node) => node.type === "MemberExpression")
    if (!callee.pipe(O.flatMap(memberProperty), O.contains("annotate"))) return O.none()
    const object = O.flatMap(callee, bareAt("object"))
    if (object.pipe(O.map(resolve), O.exists(ordinaryReceiver))) return O.none()
    if (
      object.pipe(
        O.flatMap(identifierName),
        O.exists((name) => HashMap.has(imports, name) || isComposer(name))
      )
    )
      return O.none()
    return callee
  }

  const namedArgument = (node: Node) => {
    const args = argumentsOf(node)
    if (A.length(args) !== 1) return O.none()
    const argument = A.getUnsafe(args, 0)
    if (argument.type !== "CallExpression") return O.none()
    const callee = O.filter(bareAt(argument, "callee"), (callee) =>
      O.exists(memberNames(callee), ({ object, property }) => isComposer(object) && property === "named")
    )
    return O.map(callee, (callee) => ({ argument, callee }))
  }

  /** `.annotate($I.named("X", r))` on a schema: `.pipe($I.annotate("X", r))`, which keeps the statics. */
  const namedRule = (node: Node): Finding | undefined => {
    const method = methodAnnotation(node)
    if (O.isNone(method)) return
    const named = namedArgument(node)
    if (O.isNone(named)) return
    const { argument, callee } = named.value
    const record = A.last(argumentsOf(argument))
    if (O.exists(record, (record) => describedIn(O.some(record)) !== "Literal"))
      return leave({ node, reason: "supply a nonblank description before moving the annotation" })
    const property = field(method.value, "property")
    if (O.isNone(property)) return
    MutableHashSet.add(taken, argument.start)
    return rewrite({
      node,
      what: ".pipe($I.annotate)",
      edits: [replace(property.value, "pipe"), replace(callee, "$I.annotate")]
    })
  }

  // -------------------------------------------------------------------------------------------------------------
  // The walk

  interface Scope {
    readonly top: boolean
    readonly inFunction: boolean
    readonly binding: O.Option<string>
  }

  const functionTypes: ReadonlyArray<string> = [
    "FunctionDeclaration",
    "FunctionExpression",
    "ArrowFunctionExpression",
    "MethodDefinition",
    "PropertyDefinition",
    "StaticBlock"
  ]

  const exported = HashSet.fromIterable(
    A.flatMap(body, (statement) => localNamedExports({ statement, includeTypeSpecifiers: true }))
  )

  const aliasStatements = HashSet.fromIterable(A.map(aliases, (alias) => alias.statement.start))

  const classNodes: ReadonlyArray<string> = ["ClassDeclaration", "ClassExpression"]
  const preservedScopeNodes: ReadonlyArray<string> = [
    "ExportNamedDeclaration",
    "VariableDeclaration",
    "ExportDefaultDeclaration"
  ]
  // A static field initializer runs once for its class. A function inside it can still run per caller.
  const runsPerCaller = (node: Node): boolean =>
    A.contains(functionTypes, node.type) && !(node.type === "PropertyDefinition" && node["static"] === true)
  const scopeForChildren = ({ node, scope }: Location): Scope => {
    if (node.type === "Program") return { ...scope, top: true }
    if (A.contains(preservedScopeNodes, node.type) || A.contains(wrappers, node.type)) return scope
    const inner: Scope = {
      top: false,
      inFunction: scope.inFunction || runsPerCaller(node),
      binding: O.none()
    }
    const binding = O.flatMap(field(node, "id"), identifierName)
    if (node.type === "VariableDeclarator") return { ...scope, binding }
    if (A.contains(classNodes, node.type)) return { ...inner, binding: O.orElse(binding, () => scope.binding) }
    return inner
  }
  type Location = { readonly node: Node; readonly parent: O.Option<Node>; readonly scope: Scope }
  const variableRule = ({ node, scope }: Location): Iterable<Finding> =>
    O.all({ name: O.flatMap(field(node, "id"), identifierName), init: bareAt(node, "init") }).pipe(
      O.match({
        onNone: () => undefined,
        onSome: ({ name, init }) => constRule({ name, init, scope, exported: HashSet.has(exported, name) })
      }),
      A.fromNullishOr
    )
  const migrationRules: Readonly<Record<string, (location: Location) => Iterable<Finding>>> = {
    VariableDeclarator: variableRule,
    CallExpression: ({ node, scope }) =>
      A.fromNullishOr(isBlockCall(node) ? blockRule({ call: node, scope }) : undefined),
    ObjectExpression: (at) => A.fromNullishOr(recordRule(at))
  }
  const scanClasses = input.tests !== true || A.isReadonlyArrayNonEmpty(oldNames)
  const callNodes: ReadonlyArray<string> = ["CallExpression", "TaggedTemplateExpression"]
  function* rulesAt(at: Location): Generator<Finding> {
    const { node, parent, scope } = at
    if (scanClasses && A.contains(classNodes, node.type)) yield* classRule({ node, scope })
    if (input.tests !== true)
      yield* R.get(migrationRules, node.type).pipe(
        O.map((read) => read(at)),
        O.getOrElse(Iterable.empty<Finding>)
      )
    if (A.contains(callNodes, node.type)) yield* A.fromNullishOr(oldRule({ node, parent }))
    if (input.tests !== true) yield* A.fromNullishOr(namedRule(node))
  }
  const conflictAt = (node: Node): O.Option<string> => {
    const conflicts = input.conflicts
    if (
      conflicts === undefined ||
      !A.contains(["VariableDeclarator", "ClassDeclaration", "ClassExpression"], node.type)
    )
      return O.none()
    const name = field(node, "id").pipe(O.flatMap(identifierName), O.map(Str.capitalize))
    return O.flatMap(name, (name) => HashMap.get(conflicts, name))
  }

  function* visit(root: Node): Generator<Finding> {
    const pending: Array<Location> = [
      { node: root, parent: O.none(), scope: { top: true, inFunction: false, binding: O.none() } }
    ]
    for (let current = pending.pop(); current !== undefined; current = pending.pop()) {
      const { node } = current
      if (node.type === "ImportDeclaration" || HashSet.has(aliasStatements, node.start)) continue
      const reason = conflictAt(node)
      if (O.isSome(reason)) {
        yield leave({ node, reason: reason.value })
        continue
      }
      yield* rulesAt(current)
      const nextScope = scopeForChildren(current)
      const parent = O.some(bare(node))
      for (const child of A.reverse(children(node))) pending.push({ node: child, parent, scope: nextScope })
    }
  }
  const findings = A.fromIterable(visit(program))
  const rewrites = A.flatMap(findings, (found) => ("rewrite" in found ? [found.rewrite] : []))

  // -------------------------------------------------------------------------------------------------------------
  // The rewrites that fit together

  const chosen = A.reduce(rewrites, { kept: A.empty<Rewrite>(), dropped: A.empty<Rewrite>() }, (state, candidate) => {
    const clash = A.some(state.kept, (other) =>
      A.some(other.edits, (one) => A.some(candidate.edits, (two) => overlaps({ left: one, right: two })))
    )
    return clash
      ? { kept: state.kept, dropped: A.append(state.dropped, candidate) }
      : { kept: A.append(state.kept, candidate), dropped: state.dropped }
  })
  const accepted = chosen.kept
  const left = A.appendAll(
    A.flatMap(findings, (found) => ("left" in found ? [found.left] : [])),
    A.map(chosen.dropped, (candidate) => ({
      line: lineOf(candidate.at),
      text: textAt(candidate.at),
      reason: `${candidate.what} overlaps another rewrite: a person writes it`
    }))
  )
  const usesComposer = usesComposerIn({ accepted, newImport })

  // Every use of the old composer must be one a rewrite replaced, or the file is left as it was.
  const aliasIds = HashSet.fromIterable(
    A.filterMap(
      aliases,
      Filter.fromPredicateOption((alias) => O.map(field(alias.declarator, "id"), (id) => id.start))
    )
  )
  const oldUse = ([node, parent]: readonly [Node, O.Option<Node>]): boolean => {
    if (node.type !== syntaxNodeTypes.Identifier || !O.exists(identifierName(node), isOld)) return false
    const propertyKey = O.flatMap(parent, (above) => {
      if (above["computed"] === true) return O.none()
      if (above.type === "MemberExpression") return field(above, "property")
      if (above.type === syntaxNodeTypes.Property) return field(above, "key")
      return O.none()
    })
    if (O.exists(propertyKey, (key) => key.start === node.start)) return false
    if (HashSet.has(aliasIds, node.start) || MutableHashSet.has(rootsDone, node.start)) return false
    // An alias's own `create` chain is deleted with its line.
    return !A.some(aliases, (alias) => alias.statement.start <= node.start && node.start < alias.statement.end)
  }
  const candidates = preorder<readonly [Node, O.Option<Node>]>([[program, O.none()]], ([node]) =>
    node.type === "ImportDeclaration" ? [] : A.map(children(node), (child) => [child, O.some(node)] as const)
  )
  /** A use of the old composer no rewrite replaced, or a dropped rewrite that leaves its old call standing. */
  const strayLeft = (): O.Option<FixLeft> => {
    const stray = O.map(Iterable.findFirst(candidates, oldUse), ([node]) => node)
    // A rewrite that was dropped leaves its old call standing.
    return O.isSome(stray) || (!A.isReadonlyArrayEmpty(chosen.dropped) && !A.isReadonlyArrayEmpty(oldNames))
      ? O.some({
          line: stray.pipe(
            O.map((s) => lineOf(s.start)),
            O.getOrElse(() => 1)
          ),
          text: stray.pipe(
            O.map((s) => textAt(s.start)),
            O.getOrElse(() => "")
          ),
          reason: "the file is left as it was: a use of the old composer has no rewrite, and its import cannot go"
        })
      : O.none()
  }

  /** A `$I` of the file's own, other than the old composer's: the composer's name is taken. */
  const ownComposerLeft = (): O.Option<FixLeft> => {
    const ownI = A.some(
      body,
      (statement) =>
        !HashSet.has(aliasStatements, statement.start) &&
        statement.type !== "ImportDeclaration" &&
        Str.includes("$I")(sourceOf(statement)) &&
        /(const|let|var|function|class)\s+\$I\b/.test(sourceOf(statement))
    )
    return ownI && !isOld("$I") && usesComposer
      ? O.some({ line: 1, text: "", reason: "the file binds a $I of its own: a person renames it" })
      : O.none()
  }

  /** An old import with names that are not composers stays: a person splits it. */
  const mixedImportLeft = (): O.Option<FixLeft> => {
    const mixed = A.filter(oldImports, (statement) =>
      A.some(
        list(statement, "specifiers"),
        (specifier) => !field(specifier, "local").pipe(O.flatMap(identifierName), O.exists(composerLike))
      )
    )
    return O.map(A.head(mixed), (first) => ({
      line: lineOf(first.start),
      text: textAt(first.start),
      reason: "an import of the identity package takes more than a composer: a person splits it"
    }))
  }

  /** Why the file is left as it was, by the first of the reasons that holds. */
  const leftAsItWas = (): O.Option<FixLeft> => {
    for (const reason of [strayLeft, ownComposerLeft, mixedImportLeft]) {
      const found = reason()
      if (O.isSome(found)) return found
    }
    return O.none()
  }
  const blocked = leftAsItWas()
  if (O.isSome(blocked)) return unchanged(A.append(left, blocked.value))

  // The lines of the file's own composers go, with the blank lines after them and a comment just before.
  const lineGone = (statement: Node): Edit => {
    // The line's end and the blank lines after it.
    const after = /^(?:[ \t]*\r?\n)+/.exec(Str.slice(statement.end)(source))
    // A comment on the line just above, never the module's header.
    const comment = A.findFirst(
      parsed.comments,
      (c) =>
        c.end <= statement.start &&
        /^[ \t]*\r?\n[ \t]*$/.test(Str.slice(c.end, statement.start)(source)) &&
        !Str.includes("@packageDocumentation")(c.value)
    )
    const start = O.match(comment, { onNone: () => statement.start, onSome: (c) => c.start })
    const end = statement.end + (after === null ? 0 : after[0].length)
    return { start, end, text: "" }
  }
  const aliasEdits = A.map(aliases, (alias) => lineGone(alias.statement))

  // The import: the old one replaced, or a new line in the relative layer.
  const importPath = relativePath({ from: file, to: `${input.package.root}/src/internal/identity.ts` })
  const importLine = `import { $I } from "${importPath}"`
  /** The old imports go, the first of them replaced by the composer's when a rewrite writes it. */
  const oldImportEdits = (): ReadonlyArray<Edit> => {
    const [firstOld, ...rest] = oldImports
    return A.appendAll(
      firstOld === undefined ? [] : [usesComposer ? replace(firstOld, importLine) : lineGone(firstOld)],
      A.map(rest, lineGone)
    )
  }

  /** The composer's import as a new line: before a later relative import, after the last import, else at the top. */
  const newImportEdit = (): Edit => {
    const relatives = A.filter(importStatements, (statement) =>
      field(statement, "source").pipe(O.flatMap(textOf), O.exists(Str.startsWith(".")))
    )
    const later = A.findFirst(relatives, (statement) =>
      field(statement, "source").pipe(
        O.flatMap(textOf),
        O.exists((module) => module > importPath)
      )
    )
    if (O.isSome(later)) return insert(later.value.start, `${importLine}\n`)
    const last = A.last(importStatements)
    if (O.isSome(last))
      return insert(last.value.end, A.isReadonlyArrayEmpty(relatives) ? `\n\n${importLine}` : `\n${importLine}`)
    const directive = A.last(A.takeWhile(body, (statement) => typeof statement["directive"] === "string"))
    if (O.isSome(directive)) return insert(directive.value.end, `\n\n${importLine}`)
    const header = A.findFirst(parsed.comments, (c) => Str.includes("@packageDocumentation")(c.value))
    return O.match(header, {
      onNone: () => insert(0, `${importLine}\n\n`),
      onSome: (c) => insert(c.end, `\n\n${importLine}`)
    })
  }

  /** The import: the old one replaced, or a new line in the relative layer. */
  const importEditsOf = (): ReadonlyArray<Edit> => {
    if (O.isSome(newImport)) return A.map(oldImports, (statement) => lineGone(statement))
    if (!A.isReadonlyArrayEmpty(oldImports)) return oldImportEdits()
    if (!usesComposer) return []
    return [newImportEdit()]
  }
  const importEdits = importEditsOf()

  /** Why an applied fix is refused: it does not parse, or a converted call has no name the composer accepts. */
  const fixRefusal = (fixed: string): O.Option<string> => {
    if (fixed === source) return O.none()
    const parsedFix = parseSync(file, fixed)
    const tree: unknown = parsedFix.program
    if (A.isReadonlyArrayNonEmpty(parsedFix.errors) || !isNode(tree))
      return O.some("the repair would produce invalid TypeScript")
    // The composer accepts a single PascalCase literal. Keep the old import until every rewritten call can type-check.
    return validNames(tree)
      ? O.none()
      : O.some("a converted composer call needs a literal PascalCase name of at most 100 characters")
  }

  const edits = A.appendAll(
    A.flatMap(accepted, (r) => r.edits),
    A.appendAll(aliasEdits, importEdits)
  )
  const fixed = applied({ source, edits })
  const refused = fixRefusal(fixed)
  if (O.isSome(refused)) return unchanged(A.append(left, { line: 1, text: "", reason: refused.value }))
  return {
    source: fixed,
    rewrites: A.length(accepted) + A.length(aliases) + Number(A.isReadonlyArrayNonEmpty(importEdits)),
    usesComposer,
    left
  }
}
