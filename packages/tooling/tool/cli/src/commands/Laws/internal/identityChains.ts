/**
 * Recognises constructors and annotation chains from their imported modules.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { normalizedPath } from "../../../Specifier.schema.ts"
import type { DeclarationKind, Described, Naming } from "./identityModels.ts"
import { keepsIdentifier } from "./identityModels.ts"
import type { Imported, bindingsOf } from "./identitySyntax.ts"
import {
  argumentAt,
  argumentsOf,
  bare,
  bareAt,
  callPartsOf,
  chainRoot,
  list,
  memberNames,
  ordinaryReceiver,
  propertyIn,
  propertyName,
  rootOf
} from "./identitySyntax.ts"
import type { Node } from "./tryCode.ts"
import { child as field, identifierName, memberProperty, syntaxNodeTypes, textOf } from "./tryCode.ts"

/** A composer name is a single, capitalized segment.
 * @category predicates
 */
export const isKeySegment = (value: string): boolean => /^[A-Z][A-Za-z0-9]{0,99}$/.test(value)

/** Keep the stored Actor segment in both domains that restore CurrentActor.
 * @category constructors
 */
export const requestGroupRule = ({ packageName, name }: { readonly packageName: string; readonly name: string }) => {
  const pinned =
    name === "CurrentActor" && A.contains(["@inventory/catalog-domain", "@inventory/usage-domain"], packageName)
  return { pinned, accepts: (group: string) => isKeySegment(group) && (!pinned || group === "Actor") }
}

/**
 * Whether a step from `module` named `verb` keeps the schema's identifier: `withStatics`, `withJsonText`, which only
 * adds statics, or a schema operation that keeps it.
 */
const keepsName = ({ verb, module }: { readonly verb: string; readonly module: string }): boolean => {
  if (verb === "withStatics")
    return module === "@beep/schema/SchemaUtils/withStatics" || module === "@beep/schema/SchemaUtils"
  if (verb === "withJsonText") return module === "@beep/schema/Wire"
  return module === schemaModule && A.contains(keepsIdentifier, verb)
}

/**
 * True when the step that follows a naming annotation is an imported operation that keeps the name; false when the step has no callee or no import behind it.
 *
 * @category predicates
 */
export const preservesName = (at: {
  readonly node: Node
  readonly imports: HashMap.HashMap<string, Imported>
  readonly bindings: ReturnType<typeof bindingsOf>
}): boolean => {
  // A step handed to `pipe` by its name (`withJsonText`) is its own callee.
  const named = at.node.type === syntaxNodeTypes.Identifier ? O.some(at.node) : bareAt(at.node, "callee")
  const callee = O.map(named, at.bindings.resolve)
  const receiver = O.flatMap(callee, (c) => (c.type === "MemberExpression" ? bareAt(c, "object") : O.some(c)))
  const entry = receiver.pipe(
    O.flatMap(at.bindings.unboundName),
    O.flatMap((name) => HashMap.get(at.imports, name))
  )
  if (O.isNone(entry) || O.isNone(callee)) return false
  const name =
    callee.value.type === "MemberExpression"
      ? O.isNone(entry.value.imported)
        ? memberProperty(callee.value)
        : O.none()
      : entry.value.imported
  return O.exists(name, (verb) => keepsName({ verb, module: entry.value.module }))
}

/**
 * The module specifier the identity checker recognizes for Effect schemas.
 *
 * @category constants
 */
export const schemaModule = "effect/Schema"
/**
 * The module specifier the identity checker recognizes for Effect services.
 *
 * @category constants
 */
export const contextModule = "effect/Context"
/**
 * The module specifier used to identify Effect schema model constructors.
 *
 * @category constants
 */
export const modelModule = "effect/schema/Model"
/**
 * The HTTP and RPC middleware modules whose constructors introduce identities.
 *
 * @category constants
 */
export const middlewareModules: ReadonlyArray<string> = [
  "effect/http-api/HttpApiMiddleware",
  "effect/rpc/RpcMiddleware"
]
/**
 * The Effect function module used to recognize imported composition helpers.
 *
 * @category constants
 */
export const functionModule = "effect/Function"
/**
 * The supported import spellings for the domain library’s block constructors.
 *
 * @category constants
 */
export const domainModules: ReadonlyArray<string> = ["@alchemy.run/domain", "@alchemy.run/domain/index"]

/**
 * The library's block makers that take a name and a record (`blocksCode.ts`'s, less two): `Relation` takes neither (its
 * name is the key it is written under in a model's `relations`), and `RequestContext` takes a key, read as a service's.
 *
 * @category constants
 */
export const blockMakers: ReadonlyArray<string> = [
  "View",
  "Query",
  "Projection",
  "Stream",
  "Policy",
  "Saga",
  "ExternalSystem",
  "Api",
  "Rewrite",
  "Compaction",
  "Command",
  "Model",
  "Aggregate",
  "Decision",
  "Event",
  "Rejection"
]

/**
 * Whether a call makes a block of `@alchemy.run/domain` that takes a name and a record: one of `blockMakers` picked
 * from the library or under a namespace of it (`isDomain` says which local names are the library), or a block's own
 * module's `make` (`moduleOf` says which module a local name is). A call with no arguments is no block's:
 * `RequestContext<X>()` is the first call of a service key.
 *
 * @category predicates
 */
export const isBlockCall = (input: {
  readonly call: Node
  readonly imports: HashMap.HashMap<string, Imported>
  readonly isDomain: (name: string) => boolean
  readonly moduleOf: (name: string) => O.Option<string>
}): boolean =>
  !A.isReadonlyArrayEmpty(argumentsOf(input.call)) &&
  O.exists(
    bareAt(input.call, "callee"),
    (callee) =>
      identifierName(callee).pipe(
        O.flatMap((name) => HashMap.get(input.imports, name)),
        O.exists(
          (imported) =>
            A.contains(domainModules, imported.module) && O.exists(imported.imported, (n) => A.contains(blockMakers, n))
        )
      ) ||
      O.exists(
        memberNames(callee),
        ({ object, property }) =>
          (input.isDomain(object) && A.contains(blockMakers, property)) ||
          (property === "make" &&
            O.exists(input.moduleOf(object), (module) =>
              A.some(blockMakers, (maker) => module === `@alchemy.run/domain/${maker}`)
            ))
      )
  )

/**
 * The schema class makers whose first call takes the identifier, and where the second call keeps the record.
 *
 * @category constants
 */
export const classMakers: R.ReadonlyRecord<string, { readonly kind: DeclarationKind; readonly record: number }> = {
  Class: { kind: "Class", record: 1 },
  Error: { kind: "Error", record: 1 },
  ErrorClass: { kind: "Class", record: 1 },
  TaggedClass: { kind: "TaggedClass", record: 2 },
  TaggedError: { kind: "Error", record: 2 },
  TaggedErrorClass: { kind: "Error", record: 2 }
}

/**
 * The checks that take an annotation record as their last argument.
 *
 * @category getters
 */
export const checkRecordIndex = (name: string): number =>
  A.contains(
    [
      "isTrimmed",
      "isStringFinite",
      "isStringBigInt",
      "isStringSymbol",
      "isGUID",
      "isULID",
      "isAscii",
      "isBase64",
      "isBase64Url",
      "isUppercased",
      "isLowercased",
      "isCapitalized",
      "isUncapitalized",
      "isFinite",
      "isInt",
      "isInt32",
      "isUint32",
      "isNonEmpty",
      "isUnique",
      "isUniqueKey"
    ],
    name
  )
    ? 0
    : A.contains(["isBetweenLength", "isBetweenCodePoints", "isBetweenSize", "isBetweenProperties"], name)
      ? 2
      : 1

/**
 * Whether a constructor name follows the naming convention for schema checks.
 *
 * @category predicates
 */
export const checkMaker = (name: string): boolean => name === "makeFilter" || /^is[A-Z]/.test(name)

/**
 * The old composer: `$I` bound in the file, or a package's `$<Name>Id`.
 *
 * @category predicates
 */
export const isOldComposer = (name: string): boolean => name === "$I" || /^\$[A-Z][A-Za-z0-9]*Id$/.test(name)

/**
 * The old composer's verbs that give a name: the old composer's names.
 *
 * @category constants
 */
export const oldVerbs: ReadonlyArray<string> = ["annoteSchema", "annote", "annoteError", "make"]

/**
 * Whether a module is the identity package's: by its name, or its module name.
 *
 * @category predicates
 */
export const isIdentityModule = (module: string): boolean => module === "@beep/identity/Identity"

/**
 * Whether an import names the package composer.
 *
 * @category predicates
 */
export const isIdentityFileImport = (module: string): boolean => /(^|\/)internal\/identity(\.ts)?$/.test(module)

/**
 * The folder of a path from the root.
 *
 * @category getters
 */
export const folderOf = (file: string): string => A.join(A.dropRight(Str.split(file, "/"), 1), "/")

/**
 * How one slot (an identifier argument, a key, a record, a step of a pipe) names what it is in.
 *
 * @category models
 */
export interface Slot {
  readonly naming: Naming
  readonly given: O.Option<string>
  /** The node naming it: a call of the composer, a literal, a record. */
  readonly node: O.Option<Node>
  /** The literal holding the name, for R2 and the line to write. */
  readonly nameNode: O.Option<Node>
  readonly described: Described
}

/**
 * The empty identity slot used when a declaration supplies neither a name nor a description.
 *
 * @category constants
 */
export const unnamed: Slot = {
  naming: "None",
  given: O.none(),
  node: O.none(),
  nameNode: O.none(),
  described: "Missing"
}

/**
 * The last segment of a hand-written identifier or key: `Answerer` of `@inventory/catalog-domain/Answer/Answerer`.
 *
 * @category getters
 */
export const lastSegment = (text: string): string =>
  O.getOrElse(A.last(A.filter(Str.split(text, "/"), Str.isNonEmpty)), () => text)

/**
 * Whether a record says what it is.
 *
 * @category getters
 */
export const describedIn = (record: O.Option<Node>): Described =>
  O.match(record, {
    onNone: () => "Missing",
    onSome: (node) => {
      if (node.type !== "ObjectExpression") return "Computed"
      const last = A.findLast(list(node, "properties"), (property) => {
        const name = propertyName(property)
        return O.isNone(name) || name.value === "description"
      })
      if (O.isNone(last)) return "Missing"
      if (!O.contains(propertyName(last.value), "description")) return "Computed"
      const literal = O.flatMap(bareAt(last.value, "value"), textOf)
      return O.exists(literal, (text) => Str.isNonEmpty(Str.trim(text))) ? "Literal" : "Computed"
    }
  })

/**
 * A record written by hand: named by its `identifier:` when it has one.
 *
 * @category getters
 */
export const recordSlot = (record: Node): Slot =>
  propertyIn(record, "identifier").pipe(
    O.flatMap(bareAt("value")),
    O.flatMap(textOf),
    O.match({
      onNone: () => ({ ...unnamed, described: describedIn(O.some(record)) }),
      onSome: (text) => ({
        naming: "Literal",
        given: O.some(lastSegment(text)),
        node: O.some(record),
        nameNode: O.flatMap(propertyIn(record, "identifier"), bareAt("value")),
        described: describedIn(O.some(record))
      })
    })
  )

/**
 * The parts of the file a slot is read against: which names are the composer, the modules, the imports.
 *
 * @category models
 */
export interface Context {
  readonly resolve: (node: Node) => Node
  readonly imports: HashMap.HashMap<string, Imported>
  /** The composer's local name, when the file imports it from the package composer. */
  readonly composer: O.Option<string>
}

/**
 * Look up the module specifier for a locally imported name.
 *
 * @category getters
 */
export const moduleOf: {
  /**
   * Data-last. Leaving a local binding unresolved.
   *
   * **Example** (Leaving a local binding unresolved)
   *
   * ```ts
   * import { moduleOf } from "./identityChains.ts"
   * import * as O from "effect/Option"
   * import * as HashMap from "effect/HashMap"
   * import type { Context } from "./identityChains.ts"
   *
   * const context: Context = {
   *   composer: O.some("$I"), resolve: (node) => node,
   *   imports: HashMap.make(["S", { namespace: true, module: "effect/Schema", imported: O.none<string>() }])
   * }
   *
   * O.isNone(moduleOf(context)("Local")) // => true
   * ```
   */
  (context: Context): (name: string) => O.Option<string>
  /**
   * Data-first. Resolving a schema import alias.
   *
   * **Example** (Resolving a schema import alias)
   *
   * ```ts
   * import { moduleOf } from "./identityChains.ts"
   * import * as O from "effect/Option"
   * import * as HashMap from "effect/HashMap"
   * import type { Context } from "./identityChains.ts"
   *
   * const context: Context = {
   *   composer: O.some("$I"), resolve: (node) => node,
   *   imports: HashMap.make(["S", { namespace: true, module: "effect/Schema", imported: O.none<string>() }])
   * }
   *
   * moduleOf("S", context) // => O.some("effect/Schema")
   * ```
   */
  (name: string, context: Context): O.Option<string>
} = dual(2, (name: string, context: Context): O.Option<string> =>
  context.imports.pipe(
    HashMap.get(name),
    O.map((imported) => imported.module)
  )
)

/**
 * Whether a name refers to a whole-module import from one of the supplied modules.
 *
 * @category predicates
 */
export const isModule: {
  /**
   * Data-last. Distinguishing modules with different specifiers.
   *
   * **Example** (Distinguishing modules with different specifiers)
   *
   * ```ts
   * import { isModule } from "./identityChains.ts"
   * import * as O from "effect/Option"
   * import * as HashMap from "effect/HashMap"
   * import type { Context } from "./identityChains.ts"
   *
   * const context: Context = {
   *   composer: O.some("$I"), resolve: (node) => node,
   *   imports: HashMap.make(["S", { namespace: true, module: "effect/Schema", imported: O.none<string>() }])
   * }
   *
   * isModule(["effect/Array"], context)("S") // => false
   * ```
   */
  (modules: ReadonlyArray<string>, context: Context): (name: string) => boolean
  /**
   * Data-first. Recognizing a whole schema import.
   *
   * **Example** (Recognizing a whole schema import)
   *
   * ```ts
   * import { isModule } from "./identityChains.ts"
   * import * as O from "effect/Option"
   * import * as HashMap from "effect/HashMap"
   * import type { Context } from "./identityChains.ts"
   *
   * const context: Context = {
   *   composer: O.some("$I"), resolve: (node) => node,
   *   imports: HashMap.make(["S", { namespace: true, module: "effect/Schema", imported: O.none<string>() }])
   * }
   *
   * isModule("S", ["effect/Schema"], context) // => true
   * ```
   */
  (name: string, modules: ReadonlyArray<string>, context: Context): boolean
} = dual(3, (name: string, modules: ReadonlyArray<string>, context: Context): boolean =>
  context.imports.pipe(
    HashMap.get(name),
    O.exists((imported) => O.isNone(imported.imported) && A.contains(modules, imported.module))
  )
)

/**
 * Whether a name is the new composer: imported from the package composer.
 *
 * @category predicates
 */
export const isComposer: {
  /**
   * Data-last. Distinguishing a schema import from the composer.
   *
   * **Example** (Distinguishing a schema import from the composer)
   *
   * ```ts
   * import { isComposer } from "./identityChains.ts"
   * import * as O from "effect/Option"
   * import * as HashMap from "effect/HashMap"
   * import type { Context } from "./identityChains.ts"
   *
   * const context: Context = {
   *   composer: O.some("$I"), resolve: (node) => node,
   *   imports: HashMap.make(["S", { namespace: true, module: "effect/Schema", imported: O.none<string>() }])
   * }
   *
   * isComposer(context)("S") // => false
   * ```
   */
  (context: Context): (name: string) => boolean
  /**
   * Data-first. Recognizing the package composer binding.
   *
   * **Example** (Recognizing the package composer binding)
   *
   * ```ts
   * import { isComposer } from "./identityChains.ts"
   * import * as O from "effect/Option"
   * import * as HashMap from "effect/HashMap"
   * import type { Context } from "./identityChains.ts"
   *
   * const context: Context = {
   *   composer: O.some("$I"), resolve: (node) => node,
   *   imports: HashMap.make(["S", { namespace: true, module: "effect/Schema", imported: O.none<string>() }])
   * }
   *
   * isComposer("$I", context) // => true
   * ```
   */
  (name: string, context: Context): boolean
} = dual(2, (name: string, context: Context): boolean => O.contains(context.composer, name))

/**
 * A call of one of the composer's verbs: its verb, or none.
 *
 * @category getters
 */
export const composerVerb: {
  /**
   * Data-last. Ignoring an unrelated receiver with the same method.
   *
   * **Example** (Ignoring an unrelated receiver with the same method)
   *
   * ```ts
   * import { composerVerb } from "./identityChains.ts"
   * import { parseFile } from "./effectImportsCode.ts"
   * import { list } from "./identitySyntax.ts"
   * import { child } from "./tryCode.ts"
   * import * as O from "effect/Option"
   * import * as HashMap from "effect/HashMap"
   * import type { Context } from "./identityChains.ts"
   *
   * const context: Context = {
   *   composer: O.some("$I"), resolve: (node) => node,
   *   imports: HashMap.make(["S", { namespace: true, module: "effect/Schema", imported: O.none<string>() }])
   * }
   * const expression = (source: string) => {
   *   const program = O.getOrThrow(parseFile("example.ts", source).program)
   *   const statement = O.getOrThrow(O.fromUndefinedOr(list(program, "body")[0]))
   *   return O.getOrThrow(child(statement, "expression"))
   * }
   *
   * O.isNone(composerVerb(context)(expression('other.id("Item")'))) // => true
   * ```
   */
  (context: Context): (node: Node) => O.Option<string>
  /**
   * Data-first. Reading the naming verb from the package composer.
   *
   * **Example** (Reading the naming verb from the package composer)
   *
   * ```ts
   * import { composerVerb } from "./identityChains.ts"
   * import { parseFile } from "./effectImportsCode.ts"
   * import { list } from "./identitySyntax.ts"
   * import { child } from "./tryCode.ts"
   * import * as O from "effect/Option"
   * import * as HashMap from "effect/HashMap"
   * import type { Context } from "./identityChains.ts"
   *
   * const context: Context = {
   *   composer: O.some("$I"), resolve: (node) => node,
   *   imports: HashMap.make(["S", { namespace: true, module: "effect/Schema", imported: O.none<string>() }])
   * }
   * const expression = (source: string) => {
   *   const program = O.getOrThrow(parseFile("example.ts", source).program)
   *   const statement = O.getOrThrow(O.fromUndefinedOr(list(program, "body")[0]))
   *   return O.getOrThrow(child(statement, "expression"))
   * }
   *
   * composerVerb(expression('$I.id("Item")'), context) // => O.some("id")
   * ```
   */
  (node: Node, context: Context): O.Option<string>
} = dual(2, (node: Node, context: Context): O.Option<string> => {
  const call = bare(node)
  if (call.type !== "CallExpression") return O.none()
  return bareAt(call, "callee").pipe(
    O.flatMap(memberNames),
    O.flatMap(({ object, property }) =>
      isComposer(object, context) && A.contains(["id", "annotate", "named"], property) ? O.some(property) : O.none()
    )
  )
})

/**
 * Where the name stands in a call of a verb: `annotate` takes it second when it takes the schema first.
 *
 * @category getters
 */
export const namedApplication: {
  /**
   * Data-last. Skipping a naming call that has no outer application.
   *
   * **Example** (Skipping a naming call that has no outer application)
   *
   * ```ts
   * import { namedApplication } from "./identityChains.ts"
   * import { parseFile } from "./effectImportsCode.ts"
   * import { list } from "./identitySyntax.ts"
   * import { child } from "./tryCode.ts"
   * import * as O from "effect/Option"
   * import * as HashMap from "effect/HashMap"
   * import type { Context } from "./identityChains.ts"
   *
   * const context: Context = {
   *   composer: O.some("$I"), resolve: (node) => node,
   *   imports: HashMap.make(["S", { namespace: true, module: "effect/Schema", imported: O.none<string>() }])
   * }
   * const expression = (source: string) => {
   *   const program = O.getOrThrow(parseFile("example.ts", source).program)
   *   const statement = O.getOrThrow(O.fromUndefinedOr(list(program, "body")[0]))
   *   return O.getOrThrow(child(statement, "expression"))
   * }
   *
   * O.isNone(namedApplication(context)(expression('$I.named("Row")'))) // => true
   * ```
   */
  (context: Context): (node: Node) => O.Option<Node>
  /**
   * Data-first. Recognizing a name applied to a prepared description.
   *
   * **Example** (Recognizing a name applied to a prepared description)
   *
   * ```ts
   * import { namedApplication } from "./identityChains.ts"
   * import { parseFile } from "./effectImportsCode.ts"
   * import { list } from "./identitySyntax.ts"
   * import { child } from "./tryCode.ts"
   * import * as O from "effect/Option"
   * import * as HashMap from "effect/HashMap"
   * import type { Context } from "./identityChains.ts"
   *
   * const context: Context = {
   *   composer: O.some("$I"), resolve: (node) => node,
   *   imports: HashMap.make(["S", { namespace: true, module: "effect/Schema", imported: O.none<string>() }])
   * }
   * const expression = (source: string) => {
   *   const program = O.getOrThrow(parseFile("example.ts", source).program)
   *   const statement = O.getOrThrow(O.fromUndefinedOr(list(program, "body")[0]))
   *   return O.getOrThrow(child(statement, "expression"))
   * }
   *
   * O.isSome(namedApplication(expression('$I.named({ description: "A row" })("Row")'), context)) // => true
   * ```
   */
  (node: Node, context: Context): O.Option<Node>
} = dual(2, (node: Node, context: Context): O.Option<Node> =>
  O.filter(
    bareAt(node, "callee"),
    (callee) => O.contains(composerVerb(callee, context), "named") && argumentsOf(callee).length === 1
  )
)

/**
 * Find the name argument of an identity call, accounting for the data-first annotation form.
 *
 * @category getters
 */
export const nameArgumentOf = (input: { readonly call: Node; readonly verb: string }): O.Option<Node> =>
  argumentAt(input.call, input.verb === "annotate" && A.length(argumentsOf(input.call)) >= 3 ? 1 : 0)

/**
 * The record a verb was given: the argument after the name.
 *
 * @category getters
 */
export const recordArgumentOf = (input: { readonly call: Node; readonly verb: string }): O.Option<Node> =>
  input.verb === "id"
    ? O.none()
    : argumentAt(input.call, input.verb === "annotate" && A.length(argumentsOf(input.call)) >= 3 ? 2 : 1)

/** A node a slot is read from, bare, and the file's context. */
interface SlotRead {
  readonly at: Node
  readonly context: Context
}

/** `$I.named("X", record)` applied: the composer names it, its record describes it. */
const appliedSlot = ({ at, context }: SlotRead): O.Option<Slot> =>
  O.map(namedApplication(at, context), (application): Slot => {
    const nameNode = argumentAt(at, 0)
    return {
      naming: "Composer",
      given: O.flatMap(nameNode, textOf),
      node: O.some(at),
      nameNode,
      described: describedIn(argumentAt(application, 0))
    }
  })

/** A call of a composer's verb: the composer names it, its record, if the verb takes one, describes it. */
const composerSlot = ({ at, context }: SlotRead): O.Option<Slot> =>
  O.map(composerVerb(at, context), (verb): Slot => {
    const nameNode = nameArgumentOf({ call: at, verb })
    return {
      naming: "Composer",
      given: O.flatMap(nameNode, textOf),
      node: O.some(at),
      nameNode,
      described: verb === "id" ? "Missing" : describedIn(recordArgumentOf({ call: at, verb }))
    }
  })

/** The old composer's tagged template: it names it by the template's text. */
const oldTemplateSlot = ({ at }: SlotRead): O.Option<Slot> =>
  at.type === "TaggedTemplateExpression" && O.exists(rootOf(at), isOldComposer)
    ? O.some<Slot>({
        naming: "OldComposer",
        given: O.flatMap(field(at, "quasi"), textOf),
        node: O.some(at),
        nameNode: O.none(),
        described: "Missing"
      })
    : O.none()

/** A call of one of the old composer's verbs: it names it by its first argument. */
const oldCallSlot = ({ at }: SlotRead): O.Option<Slot> => {
  if (at.type !== "CallExpression" || !O.exists(rootOf(at), isOldComposer)) return O.none()
  const verbName = O.flatMap(bareAt(at, "callee"), (callee) =>
    callee.type === "MemberExpression" ? memberProperty(callee) : O.none()
  )
  return O.exists(verbName, (name) => A.contains(oldVerbs, name))
    ? O.some<Slot>({
        naming: "OldComposer",
        given: O.flatMap(argumentAt(at, 0), textOf),
        node: O.some(at),
        nameNode: argumentAt(at, 0),
        described: describedIn(argumentAt(at, 1))
      })
    : O.none()
}

/** A literal names it by its last segment. */
const literalSlot = ({ at }: SlotRead): O.Option<Slot> =>
  O.map(textOf(at), (text): Slot => ({
    naming: "Literal",
    given: O.some(lastSegment(text)),
    node: O.some(at),
    nameNode: O.some(at),
    described: "Missing"
  }))

/** The ways a slot is named, in the order they are tried; a slot none of them reads is unnamed. */
const slotRules: ReadonlyArray<(read: SlotRead) => O.Option<Slot>> = [
  appliedSlot,
  composerSlot,
  oldTemplateSlot,
  oldCallSlot,
  literalSlot,
  ({ at }) => (at.type === "ObjectExpression" ? O.some(recordSlot(at)) : O.none())
]

/**
 * How a slot is named, read from its node.
 *
 * @category getters
 */
export const slotOf: {
  /**
   * Data-last. Leaving an ordinary identifier unnamed.
   *
   * **Example** (Leaving an ordinary identifier unnamed)
   *
   * ```ts
   * import { slotOf } from "./identityChains.ts"
   * import { parseFile } from "./effectImportsCode.ts"
   * import { list } from "./identitySyntax.ts"
   * import { child } from "./tryCode.ts"
   * import * as O from "effect/Option"
   * import * as HashMap from "effect/HashMap"
   * import type { Context } from "./identityChains.ts"
   *
   * const context: Context = {
   *   composer: O.some("$I"), resolve: (node) => node,
   *   imports: HashMap.make(["S", { namespace: true, module: "effect/Schema", imported: O.none<string>() }])
   * }
   * const expression = (source: string) => {
   *   const program = O.getOrThrow(parseFile("example.ts", source).program)
   *   const statement = O.getOrThrow(O.fromUndefinedOr(list(program, "body")[0]))
   *   return O.getOrThrow(child(statement, "expression"))
   * }
   *
   * slotOf(context)(expression("item")).naming // => "None"
   * ```
   */
  (context: Context): (node: Node) => Slot
  /**
   * Data-first. Reading a literal identity from the composer.
   *
   * **Example** (Reading a literal identity from the composer)
   *
   * ```ts
   * import { slotOf } from "./identityChains.ts"
   * import { parseFile } from "./effectImportsCode.ts"
   * import { list } from "./identitySyntax.ts"
   * import { child } from "./tryCode.ts"
   * import * as O from "effect/Option"
   * import * as HashMap from "effect/HashMap"
   * import type { Context } from "./identityChains.ts"
   *
   * const context: Context = {
   *   composer: O.some("$I"), resolve: (node) => node,
   *   imports: HashMap.make(["S", { namespace: true, module: "effect/Schema", imported: O.none<string>() }])
   * }
   * const expression = (source: string) => {
   *   const program = O.getOrThrow(parseFile("example.ts", source).program)
   *   const statement = O.getOrThrow(O.fromUndefinedOr(list(program, "body")[0]))
   *   return O.getOrThrow(child(statement, "expression"))
   * }
   *
   * slotOf(expression('$I.id("Item")'), context).given // => O.some("Item")
   * ```
   */
  (node: Node, context: Context): Slot
} = dual(2, (node: Node, context: Context): Slot => {
  const read: SlotRead = { at: bare(node), context }
  for (const rule of slotRules) {
    const slot = rule(read)
    if (O.isSome(slot)) return slot.value
  }
  return unnamed
})

// The steps of a schema's chain

/**
 * One step of a schema's chain: its name, and how it names the schema when it does.
 *
 * @category models
 */
export interface Step {
  readonly name: string
  readonly slot: Slot
  readonly node: Node
}

/**
 * The name of a step's callee: `brand` of `S.brand("X")`, `withStatics` of `withStatics(...)`, the node type for a step that is not a call (`Identifier` of `annoteSchema`), and `call` when the callee has no name.
 *
 * @category getters
 */
export const stepName = (step: Node): string => {
  const at = bare(step)
  if (at.type !== "CallExpression") return at.type
  return bareAt(at, "callee").pipe(
    O.flatMap((callee) => (callee.type === "MemberExpression" ? memberProperty(callee) : identifierName(callee))),
    O.getOrElse(() => "call")
  )
}

/** A step given to a pipe: named when it is a verb, an old verb, or `S.annotate({ identifier })`. */
const stepOf: {
  (context: Context): (node: Node) => Step
  (node: Node, context: Context): Step
} = dual(2, (node: Node, context: Context): Step => {
  const name = stepName(node)
  const at = bare(node)
  const verb = composerVerb(at, context)
  if (O.isSome(verb) || (at.type === "CallExpression" && O.exists(rootOf(at), isOldComposer)))
    return { name, slot: slotOf(at, context), node: at }
  if (name === "annotate" && at.type === "CallExpression")
    return { name, slot: O.match(argumentAt(at, 0), { onNone: () => unnamed, onSome: slotOf(context) }), node: at }
  return { name, slot: unnamed, node: at }
})

/**
 * The base of a chain and its steps in order, innermost first.
 *
 * @category models
 */
export interface Chain {
  readonly base: Node
  readonly steps: ReadonlyArray<Step>
}

/** The chain of a call's first argument, its steps carried on by `more`: the call alone when it has none. */
const chainedFrom = (call: {
  readonly at: Node
  readonly args: ReadonlyArray<Node>
  readonly context: Context
  readonly more: (steps: ReadonlyArray<Step>) => ReadonlyArray<Step>
}): Chain =>
  O.match(A.head(call.args), {
    onNone: () => ({ base: call.at, steps: [] }),
    onSome: (self) => {
      const inner = chainOf(self, call.context)
      return { base: inner.base, steps: call.more(inner.steps) }
    }
  })
/** Whether a callee is `pipe` from effect/Function, under its own name or another. */
const isFunctionPipe = ({ callee, context }: { readonly callee: Node; readonly context: Context }): boolean =>
  O.exists(identifierName(callee), (name) =>
    context.imports.pipe(
      HashMap.get(name),
      O.exists((imported) => imported.module === functionModule)
    )
  ) &&
  O.exists(
    identifierName(callee),
    (name) =>
      name === "pipe" ||
      context.imports.pipe(
        HashMap.get(name),
        O.exists((i) => O.contains(i.imported, "pipe"))
      )
  )

/** Whether a call's object is a module or the composer, so the call is a chain's base. */
const onModuleOrComposer = ({ object, context }: { readonly object: Node; readonly context: Context }): boolean =>
  O.exists(
    identifierName(object),
    (name) =>
      context.imports.pipe(
        HashMap.get(name),
        O.exists((imported) => imported.namespace)
      ) || isComposer(name, context)
  )

/** A method call's chain: the base of its object, then the method as its last step, or each of a pipe's steps. */
const memberChain = ({
  at,
  callee,
  args,
  context
}: {
  readonly at: Node
  readonly callee: Node
  readonly args: ReadonlyArray<Node>
  readonly context: Context
}): Chain => {
  const method = memberProperty(callee)
  const object = O.getOrElse(bareAt(callee, "object"), () => callee)
  // A call on a module (`S.Struct(...)`) or on the composer is the base; a call on any other name steps from it.
  if (onModuleOrComposer({ object, context })) return { base: at, steps: [] }
  const inner = object.type === syntaxNodeTypes.Identifier ? { base: object, steps: [] } : chainOf(object, context)
  if (O.contains(method, "pipe"))
    return { base: inner.base, steps: A.appendAll(inner.steps, A.map(args, stepOf(context))) }
  return {
    base: inner.base,
    steps: A.append(inner.steps, {
      name: O.getOrElse(method, () => "call"),
      slot: O.contains(method, "annotate")
        ? O.match(A.head(args), { onNone: () => unnamed, onSome: slotOf(context) })
        : unnamed,
      node: at
    })
  }
}

/**
 * Read the base expression and ordered steps of an identity construction chain.
 *
 * @category getters
 */
export const chainOf: {
  /**
   * Data-last. Counting the operations in a pipe.
   *
   * **Example** (Counting the operations in a pipe)
   *
   * ```ts
   * import { chainOf } from "./identityChains.ts"
   * import { parseFile } from "./effectImportsCode.ts"
   * import { list } from "./identitySyntax.ts"
   * import { child } from "./tryCode.ts"
   * import * as O from "effect/Option"
   * import * as HashMap from "effect/HashMap"
   * import type { Context } from "./identityChains.ts"
   *
   * const context: Context = {
   *   composer: O.some("$I"), resolve: (node) => node,
   *   imports: HashMap.make(["S", { namespace: true, module: "effect/Schema", imported: O.none<string>() }])
   * }
   * const expression = (source: string) => {
   *   const program = O.getOrThrow(parseFile("example.ts", source).program)
   *   const statement = O.getOrThrow(O.fromUndefinedOr(list(program, "body")[0]))
   *   return O.getOrThrow(child(statement, "expression"))
   * }
   *
   * chainOf(context)(expression("item.pipe(first, second)")).steps.length // => 2
   * ```
   */
  (context: Context): (node: Node) => Chain
  /**
   * Data-first. Keeping the receiver of a schema pipe.
   *
   * **Example** (Keeping the receiver of a schema pipe)
   *
   * ```ts
   * import { chainOf } from "./identityChains.ts"
   * import { parseFile } from "./effectImportsCode.ts"
   * import { list } from "./identitySyntax.ts"
   * import { child } from "./tryCode.ts"
   * import * as O from "effect/Option"
   * import * as HashMap from "effect/HashMap"
   * import type { Context } from "./identityChains.ts"
   *
   * const context: Context = {
   *   composer: O.some("$I"), resolve: (node) => node,
   *   imports: HashMap.make(["S", { namespace: true, module: "effect/Schema", imported: O.none<string>() }])
   * }
   * const expression = (source: string) => {
   *   const program = O.getOrThrow(parseFile("example.ts", source).program)
   *   const statement = O.getOrThrow(O.fromUndefinedOr(list(program, "body")[0]))
   *   return O.getOrThrow(child(statement, "expression"))
   * }
   *
   * chainOf(expression("item.pipe(check)"), context).base.type // => "Identifier"
   * ```
   */
  (node: Node, context: Context): Chain
} = dual(2, (node: Node, context: Context): Chain => {
  const parts = callPartsOf(node)
  if (Result.isFailure(parts)) return { base: parts.failure, steps: [] }
  const { args, at, callee } = parts.success
  // `$I.annotate(schema, "X", r)`: the schema is the chain, the call its last step.
  const verb = composerVerb(at, context)
  if (O.contains(verb, "annotate") && A.length(args) >= 3)
    return chainedFrom({
      at,
      args,
      context,
      more: (steps) => A.append(steps, { name: "annotate", slot: slotOf(at, context), node: at })
    })
  // `pipe(schema, ...steps)` from effect/Function.
  if (isFunctionPipe({ callee, context }))
    return chainedFrom({
      at,
      args,
      context,
      more: (steps) => A.appendAll(steps, A.map(A.drop(args, 1), stepOf(context)))
    })
  if (callee.type !== "MemberExpression") return { base: at, steps: [] }
  return memberChain({ at, callee, args, context })
})

/** Whether a step names the chain, or is a call on the schema module, a method only a schema has, or withStatics. */
const stepsMakeSchema = ({ chain, context }: { readonly chain: Chain; readonly context: Context }): boolean => {
  const named = A.some(chain.steps, (step) => step.slot.naming !== "None")
  const schemaStep = A.some(chain.steps, (step) =>
    bareAt(step.node, "callee").pipe(
      O.orElse(() => O.some(step.node)),
      O.flatMap(memberNames),
      O.exists(({ object }) => isModule(object, [schemaModule], context))
    )
  )
  // A method only a schema has here: `.annotate({ ... })` with a record, `.mapFields`, `.mapMembers`, `.check`.
  const schemaMethod = A.some(
    chain.steps,
    (step) =>
      A.contains(schemaMethods, step.name) &&
      step.node.type === "CallExpression" &&
      O.exists(bareAt(step.node, "callee"), (callee) => callee.type === "MemberExpression") &&
      (step.name !== "annotate" || O.exists(argumentAt(step.node, 0), (record) => record.type === "ObjectExpression"))
  )
  return named || schemaStep || schemaMethod || A.some(chain.steps, (step) => step.name === "withStatics")
}

/**
 * Whether a node is a call of `LiteralKit`, by that name.
 *
 * @category predicates
 */
export const isLiteralKitCall = (node: Node): boolean =>
  node.type === "CallExpression" &&
  bareAt(node, "callee").pipe(
    O.flatMap(identifierName),
    O.exists((name) => name === "LiteralKit")
  )

/**
 * Whether a value is a schema that is not a class: a chain from Effect's schema module, a `LiteralKit`, or named.
 *
 * @category predicates
 */
export const isSchemaValue: {
  /**
   * Data-last. Excluding a string from schema declarations.
   *
   * **Example** (Excluding a string from schema declarations)
   *
   * ```ts
   * import { isSchemaValue } from "./identityChains.ts"
   * import { parseFile } from "./effectImportsCode.ts"
   * import { list } from "./identitySyntax.ts"
   * import { child } from "./tryCode.ts"
   * import * as O from "effect/Option"
   * import * as HashMap from "effect/HashMap"
   * import type { Context } from "./identityChains.ts"
   *
   * const context: Context = {
   *   composer: O.some("$I"), resolve: (node) => node,
   *   imports: HashMap.make(["S", { namespace: true, module: "effect/Schema", imported: O.none<string>() }])
   * }
   * const expression = (source: string) => {
   *   const program = O.getOrThrow(parseFile("example.ts", source).program)
   *   const statement = O.getOrThrow(O.fromUndefinedOr(list(program, "body")[0]))
   *   return O.getOrThrow(child(statement, "expression"))
   * }
   *
   * isSchemaValue(context)(expression('"SKU"')) // => false
   * ```
   */
  (context: Context): (node: Node) => boolean
  /**
   * Data-first. Recognizing a constructor on the imported schema module.
   *
   * **Example** (Recognizing a constructor on the imported schema module)
   *
   * ```ts
   * import { isSchemaValue } from "./identityChains.ts"
   * import { parseFile } from "./effectImportsCode.ts"
   * import { list } from "./identitySyntax.ts"
   * import { child } from "./tryCode.ts"
   * import * as O from "effect/Option"
   * import * as HashMap from "effect/HashMap"
   * import type { Context } from "./identityChains.ts"
   *
   * const context: Context = {
   *   composer: O.some("$I"), resolve: (node) => node,
   *   imports: HashMap.make(["S", { namespace: true, module: "effect/Schema", imported: O.none<string>() }])
   * }
   * const expression = (source: string) => {
   *   const program = O.getOrThrow(parseFile("example.ts", source).program)
   *   const statement = O.getOrThrow(O.fromUndefinedOr(list(program, "body")[0]))
   *   return O.getOrThrow(child(statement, "expression"))
   * }
   *
   * isSchemaValue(expression("S.Struct({})"), context) // => true
   * ```
   */
  (node: Node, context: Context): boolean
} = dual(2, (node: Node, context: Context): boolean => {
  const chain = chainOf(node, context)
  if (ordinaryReceiver(context.resolve(chain.base))) return false
  const fromSchema = O.exists(
    chainRoot(chain.base),
    ({ object, property }) =>
      isModule(object, [schemaModule], context) && (/^[A-Z]/.test(property) || A.contains(schemaMakers, property))
  )
  const literalKit = isLiteralKitCall(chain.base)
  return (
    fromSchema ||
    literalKit ||
    stepsMakeSchema({ chain, context }) ||
    O.exists(bareAt(node, "callee"), (callee) => callee.type === "CallExpression" && isSchemaValue(callee, context))
  )
})

/**
 * The schema module's makers whose names start small: each gives a schema.
 *
 * @category constants
 */
export const schemaMakers: ReadonlyArray<string> = [
  "instanceOf",
  "suspend",
  "declare",
  "declareConstructor",
  "fromJsonString",
  "toType",
  "toEncoded",
  "flip"
]

/**
 * Schema methods recognized as steps when following a declaration’s construction.
 *
 * @category constants
 */
export const schemaMethods: ReadonlyArray<string> = [
  "annotate",
  "annotateKey",
  "check",
  "mapFields",
  "mapMembers",
  "pick",
  "omit",
  "toTaggedUnion"
]

/**
 * The naming of a chain: its outermost named step, and the steps after it.
 *
 * @category getters
 */
export const namedIn = (chain: Chain): { readonly slot: Slot; readonly after: ReadonlyArray<Step> } => {
  const index = A.findLastIndex(chain.steps, (step) => step.slot.naming !== "None")
  return O.match(index, {
    onNone: () => ({
      slot: { ...unnamed, described: describedFromSteps(chain.steps) },
      after: []
    }),
    onSome: (at) => ({
      slot: A.get(chain.steps, at).pipe(
        O.map((step) => step.slot),
        O.getOrElse(() => unnamed)
      ),
      after: A.drop(chain.steps, at + 1)
    })
  })
}

/** A chain with no name may still say what it is: `.annotate({ description })`. */
const describedFromSteps = (steps: ReadonlyArray<Step>): Described =>
  A.some(steps, (step) => step.name === "annotate" && step.slot.described === "Literal")
    ? "Literal"
    : A.some(steps, (step) => step.name === "annotate" && step.slot.described === "Computed")
      ? "Computed"
      : "Missing"

/**
 * The relative path from a file to another, as IM-5 writes it inside a package: `./` or `../`, with the extension.
 *
 *
 * @category getters
 */
export const relativePath = (at: { readonly from: string; readonly to: string }): string => {
  const from = A.filter(Str.split(normalizedPath(folderOf(at.from)), "/"), Str.isNonEmpty)
  const to = A.filter(Str.split(normalizedPath(at.to), "/"), Str.isNonEmpty)
  const common = A.length(A.takeWhile(A.zip(from, to), ([left, right]) => left === right))
  // One `..` for each folder of the file below the folder the two share (`replicate` gives at least one).
  const up = A.map(A.drop(from, common), () => "..")
  const down = A.drop(to, common)
  return A.isReadonlyArrayEmpty(up) ? `./${A.join(down, "/")}` : A.join(A.appendAll(up, down), "/")
}
