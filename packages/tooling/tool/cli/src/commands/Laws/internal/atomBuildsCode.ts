/**
 * What the law of where an atom is built (`AtomBuilds.check.ts`) reads in one file, from its syntax tree alone: no other
 * file is opened and no type is asked for (explorations/module-taxonomy/decisions/2026-11-29-atoms-are-built-only-in-an-
 * atoms-file.md, as refined after the dry run, and 2026-11-29-perkey-is-the-one-way-to-key-an-atom.md). The one thing a
 * reader must not break: a call is a build by what the file's own imports and declarations say it is, never by its
 * name alone, so `Effect.fn`, `vi.fn` and a `Schema`'s `make` are never builds.
 *
 * **Details**
 *
 * A build is a reference to one of these, called or handed on as a value (`atoms.map(Atom.make)` builds when it is
 * called), read through a namespace import of its module or a name picked out of it (a type import binds nothing):
 *
 * - `effect/reactivity/Atom` (effect 4.1.7, `src/reactivity/Atom.ts`), each export that answers a new atom, a runtime
 *   or a runtime factory: the constructors `make`, `readable`, `writable`, `fn`, `fnSync`, `pull`, `family`,
 *   `subscriptionRef`, `kvs`, `searchParam`, `context` and `runtime`, and the combinators that answer a copy of an atom
 *   or a new one over it: `transform`, `map`, `mapResult`, `debounce`, `withRefresh`, `swr`, `optimistic`,
 *   `optimisticFn`, `makeRefreshOnSignal`, `refreshOnWindowFocus`, `withFallback`, `keepAlive`, `autoDispose`,
 *   `setLazy`, `setIdleTTL`, `withEquality`, `withLabel`, `withReactivity`, `serializable`, `withServerValue` and
 *   `withServerValueInitial`. Not builds: `initialValue` (a pair for a registry's start), `batch`, `get`, `set`,
 *   `modify`, `update`, `refresh`, `mount`, `getResult`, `getServerValue`, `toStream`, `toStreamResult`, `isAtom`,
 *   `isWritable`, `isSerializable`, the values `Reset`, `Interrupt` and `windowFocusSignal`, and every type.
 * - `effect/reactivity/AtomRef`: `make` and `collection`.
 * - `@effect/atom-react/ScopedAtom`, and the package's root, which re-exports it: `make`.
 * - `effect/reactivity/AtomHttpApi` and `effect/reactivity/AtomRpc`: `Service`, the class whose members are atoms.
 * - A runtime's builders, `atom`, `fn`, `pull` and `subscriptionRef` (the members of `Atom.AtomRuntime` that answer an
 *   atom), on a name the file binds to a runtime: a value it imports from a `.runtime` module (a specifier whose last
 *   part ends `.runtime` or `.runtime.ts`), or a name it binds to `Atom.runtime(…)`, to a `.pipe(…)` that ends in
 *   `Atom.runtime`, or to a call of a factory it binds to `Atom.context(…)`; such a factory's own call is a build too.
 *
 * One build is one place, its outermost: a build inside another's arguments (`perKey(k => Atom.make(k))` has one,
 * `Atom.make`) and a `.pipe(…)` on a build or with a build among its arguments (`Atom.make(0).pipe(Atom.keepAlive)`,
 * `held.pipe(Atom.keepAlive)`) are one place. A builder read as the object of a member (`Atom.runtime.addGlobalLayer`)
 * is no build. Where it sits does not matter: a component that builds an atom at draw time builds one.
 *
 * Each place has a fault:
 *
 * - `Outside`: a build in a file whose ending is neither `atoms` nor `runtime` (`endingOf`, so `X.atoms.tsx` is an
 *   atoms file): a screen, a component, a hook, a state, a form, a rules or a library file with no ending.
 * - `Family`: `Atom.family` called or handed on outside the package that declares `perKey`, in an atoms or a runtime
 *   file; there every `Atom.family`, nested or not, is a place.
 * - `FamilyOutside`: a build outside those files that is, or holds, `Atom.family` outside that package: both are
 *   wrong, and it is one place.
 *
 * What it cannot see, each passed as no place, the type-checker half left for a follow-up: a builder reached through a
 * re-export (`export { make } from "effect/reactivity/Atom"` read in another file), a helper of another file that
 * builds for its caller (`perKey`, `ofMember`, `optimisticWrite`, `shown`, a kit's `query`, `write`, `command` and
 * `queried`, a form kit's `make`), a runtime known only by its type (a parameter, a value of a file that is not a
 * `.runtime` module, a namespace import of one), a builder bound to a local name (`const make = Atom.make`), and a name
 * a local declaration shadows. Words in comments and strings are no code.
 *
 * The file is read the way the `atom-names` law reads one (`atomNamesCode.ts`): refused at the place being read when
 * the scan before parsing or the parser cannot read it, never passed in silence.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../internal/identity.ts"
import { endingOf } from "../Kinds.schema.ts"
import type { Stopped } from "./budget.ts"
import { LawRead, Unread, unreadable } from "./budget.ts"
import { linesOf } from "./lines.ts"
import type { Node } from "./tryCode.ts"
import {
  child,
  children,
  isNode,
  nameOf,
  nodes,
  parsedAs,
  sourceOf,
  specifierName,
  syntaxNodeTypes
} from "./tryCode.ts"

/**
 * What is wrong with one build of an atom
 *
 * **Details**
 *
 * What is wrong with a build: it sits outside an atoms or a runtime file, it keys an atom with `Atom.family` outside
 * the package that holds `perKey`, or both.
 *
 * @category models
 */
export const AtomBuildFault = LiteralKit(["Outside", "Family", "FamilyOutside"]).pipe(
  $I.annotate("AtomBuildFault", { description: "What is wrong with one build of an atom" })
)

export type AtomBuildFault = typeof AtomBuildFault.Type

export declare namespace AtomBuildFault {
  /**
   * The encoded value of `AtomBuildFault`, written out.
   *
   * @category models
   */
  export type Encoded = "Outside" | "Family" | "FamilyOutside"
}

/**
 * One build of an atom that breaks the rule
 *
 * **Details**
 *
 * One build that breaks the rule: where, the builder as the file writes it, and what is wrong.
 *
 * @category models
 */
export class AtomBuildAt extends S.Opaque<AtomBuildAt, { readonly brand: unique symbol }>()(
  S.Struct({
    line: S.Int.pipe(S.annotateKey({ description: "The line the build starts on, from one" })),
    built: S.String.pipe(S.annotateKey({ description: "The builder as the file writes it (Atom.make, api.atom)" })),
    fault: AtomBuildFault.pipe(S.annotateKey({ description: "What is wrong with it" }))
  }).pipe($I.annotate("AtomBuildAt", { description: "One build of an atom that breaks the rule" }))
) {}

export declare namespace AtomBuildAt {
  /**
   * The encoded value of `AtomBuildAt`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly line: number
    readonly built: string
    readonly fault: AtomBuildFault.Encoded
  }
}

/**
 * What reading one file gives: the places, by line, or where and why the law stopped (`budget.ts`).
 *
 * @category models
 */
export type AtomBuildsRead = LawRead<AtomBuildAt>

/**
 * Whether a file, by its name, may build atoms: its ending is `atoms` or `runtime`.
 *
 * **Example** (Whether a file, by its name, may build atoms: its ending is atoms or runtime)
 *
 * ```ts
 * import { isBuildFile } from "./atomBuildsCode.ts"
 *
 * isBuildFile("packages/catalog/web/src/Notices/Notices.runtime.ts") // => true
 * ```
 *
 * @category predicates
 */
export const isBuildFile = (file: string): boolean =>
  O.exists(endingOf(file), (ending) => ending === "atoms" || ending === "runtime")

/**
 * The exports of `effect/reactivity/Atom` that answer a new atom, a runtime or a runtime factory.
 *
 * @category constants
 */
export const atomBuilders: ReadonlyArray<string> = [
  "make",
  "readable",
  "writable",
  "fn",
  "fnSync",
  "pull",
  "family",
  "subscriptionRef",
  "kvs",
  "searchParam",
  "context",
  "runtime",
  "transform",
  "map",
  "mapResult",
  "debounce",
  "withRefresh",
  "swr",
  "optimistic",
  "optimisticFn",
  "makeRefreshOnSignal",
  "refreshOnWindowFocus",
  "withFallback",
  "keepAlive",
  "autoDispose",
  "setLazy",
  "setIdleTTL",
  "withEquality",
  "withLabel",
  "withReactivity",
  "serializable",
  "withServerValue",
  "withServerValueInitial"
]

/** Each module whose exports build, with the exports that do. */
const builderModules: ReadonlyArray<{ readonly module: string; readonly names: ReadonlyArray<string> }> = [
  { module: "effect/reactivity/Atom", names: atomBuilders },
  { module: "effect/reactivity/AtomRef", names: ["make", "collection"] },
  { module: "@effect/atom-react/ScopedAtom", names: ["make"] },
  { module: "@effect/atom-react", names: ["make"] },
  { module: "effect/reactivity/AtomHttpApi", names: ["Service"] },
  { module: "effect/reactivity/AtomRpc", names: ["Service"] }
]

/**
 * The members of `Atom.AtomRuntime` that answer an atom.
 *
 * @category constants
 */
export const runtimeBuilders: ReadonlyArray<string> = ["atom", "fn", "pull", "subscriptionRef"]

/**
 * Whether a module specifier names a runtime file: its last part ends `.runtime`, or `.runtime` and a TypeScript
 * extension.
 *
 * **Example** (Recognizing a runtime import through an alias)
 *
 * ```ts
 * import { isRuntimeSpecifier } from "./atomBuildsCode.ts"
 *
 * isRuntimeSpecifier("@/Runtime/Api.runtime") // => true
 * ```
 *
 * @category predicates
 */
export const isRuntimeSpecifier = S.is(
  S.String.check(S.isPattern(/\.runtime(\.(m|c)?tsx?)?$/)).pipe(
    $I.annotate("RuntimeSpecifier", { description: "A module specifier that names a runtime file" })
  )
)

/** The local names a file binds to builders. */
interface Builders {
  /** Each namespace import of a builders' module, with the exports that build. */
  readonly namespaces: ReadonlyArray<{ readonly local: string; readonly names: ReadonlyArray<string> }>
  /** Namespace imports of `effect/reactivity/Atom`, whose `.family` keys an atom. */
  readonly atom: ReadonlyArray<string>
  /** Names called bare that build: a name picked out of a builders' module, or a factory of runtimes. */
  readonly bare: ReadonlyArray<string>
  /** Names called bare that are `Atom.family`. */
  readonly family: ReadonlyArray<string>
  /** Names bound to a runtime, whose `atom`, `fn`, `pull` and `subscriptionRef` build. */
  readonly runtimes: ReadonlyArray<string>
}

/** What one import declaration binds to builders and runtimes; a type import binds nothing. */
const importedBy = (statement: Node): Builders => {
  const from = sourceOf(statement)
  const none: Builders = { namespaces: [], atom: [], bare: [], family: [], runtimes: [] }
  if (statement["importKind"] === "type") return none
  const values = A.filter(nodes(statement["specifiers"]), (specifier) => specifier["importKind"] !== "type")
  const localOf = (specifier: Node): string => specifierName(child(specifier, "local"))
  const namespaces = A.map(
    A.filter(values, (specifier) => specifier.type === "ImportNamespaceSpecifier"),
    localOf
  )
  const picked = (names: ReadonlyArray<string>): ReadonlyArray<string> =>
    A.flatMap(values, (specifier) =>
      specifier.type === "ImportSpecifier" && A.contains(names, specifierName(child(specifier, "imported")))
        ? [localOf(specifier)]
        : []
    )
  const runtimes = isRuntimeSpecifier(from)
    ? A.map(
        A.filter(values, (specifier) => specifier.type !== "ImportNamespaceSpecifier"),
        localOf
      )
    : []
  return O.match(
    A.findFirst(builderModules, (builders) => builders.module === from),
    {
      onNone: () => ({ ...none, runtimes }),
      onSome: ({ module, names }) => ({
        namespaces: A.map(namespaces, (local) => ({ local, names })),
        atom: module === "effect/reactivity/Atom" ? namespaces : [],
        bare: picked(names),
        family: module === "effect/reactivity/Atom" ? picked(["family"]) : [],
        runtimes
      })
    }
  )
}

/** The builders of several statements, one list of names each. */
const joinBuilders = (all: ReadonlyArray<Builders>): Builders => ({
  namespaces: A.flatMap(all, (one) => one.namespaces),
  atom: A.flatMap(all, (one) => one.atom),
  bare: A.flatMap(all, (one) => one.bare),
  family: A.flatMap(all, (one) => one.family),
  runtimes: A.flatMap(all, (one) => one.runtimes)
})

/** The nodes that wrap an expression without changing what it stands for. */
const wrappers: ReadonlyArray<string> = [
  "ParenthesizedExpression",
  "ChainExpression",
  "TSNonNullExpression",
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSTypeAssertion",
  "TSInstantiationExpression"
]

/** The node an expression stands for, read through brackets, `!`, `as`, `satisfies` and type arguments. */
const bare = (value: unknown): unknown =>
  isNode(value) && A.contains(wrappers, value.type) ? bare(value["expression"]) : value

/** An identifier's name, or "" for any other node. */
const identifier = (value: unknown): string =>
  isNode(value) && value.type === syntaxNodeTypes.Identifier ? nameOf(value) : ""

/** A plain member `object.property`, as the two names, when it is one. */
const memberOf = (value: unknown): O.Option<{ readonly object: string; readonly property: string }> => {
  const node = bare(value)
  if (!isNode(node) || node.type !== "MemberExpression" || node["computed"] === true) return O.none()
  const object = identifier(bare(node["object"]))
  const property = O.match(child(node, "property"), { onNone: () => "", onSome: nameOf })
  return Str.isNonEmpty(object) && Str.isNonEmpty(property) ? O.some({ object, property }) : O.none()
}

/** What a reference to a builder is: whether it is `Atom.family`. */
interface Builder {
  readonly node: Node
  readonly family: boolean
}

/** The builder a node is, when it is one: a member of a builders' namespace or a runtime, or a bare name. */
const builderAt =
  (builders: Builders) =>
  (value: unknown): O.Option<Builder> => {
    const node = bare(value)
    if (!isNode(node)) return O.none()
    const name = identifier(node)
    if (Str.isNonEmpty(name))
      return A.contains(builders.bare, name) ? O.some({ node, family: A.contains(builders.family, name) }) : O.none()
    return O.flatMap(memberOf(node), ({ object, property }) =>
      A.some(builders.namespaces, (space) => space.local === object && A.contains(space.names, property)) ||
      (A.contains(builders.runtimes, object) && A.contains(runtimeBuilders, property))
        ? O.some({ node, family: A.contains(builders.atom, object) && property === "family" })
        : O.none()
    )
  }

/** Whether a callee is `<something>.pipe`. */
const isPipe = (callee: unknown): callee is Node =>
  isNode(callee) &&
  callee.type === "MemberExpression" &&
  callee["computed"] !== true &&
  O.exists(child(callee, "property"), (name) => nameOf(name) === "pipe")

/**
 * The builder an expression builds with, when it is a build: a builder itself, a call of one (or of a call of one, as
 * `Atom.fn<A>()(f)`), and a `.pipe(…)` on a build or holding one among its arguments.
 */
const buildOf =
  (builders: Builders) =>
  (value: unknown): O.Option<Builder> => {
    const node = bare(value)
    const builder = builderAt(builders)(node)
    if (O.isSome(builder) || !isNode(node) || node.type !== "CallExpression") return builder
    const callee = bare(node["callee"])
    if (isPipe(callee))
      return O.orElse(buildOf(builders)(callee["object"]), () =>
        A.findFirst(A.map(nodes(node["arguments"]), buildOf(builders)), O.isSome).pipe(O.flatten)
      )
    return buildOf(builders)(callee)
  }

/** The keys under which a node's child is a name, a type or a declaration's binding, never a value read. */
const notRead: ReadonlyArray<string> = [
  "typeAnnotation",
  "returnType",
  "typeParameters",
  "typeArguments",
  "superTypeArguments",
  "label",
  "local",
  "imported",
  "exported"
]

/** The kinds of TypeScript node that hold an expression; every other is a type and holds no build. */
const typedExpressions: ReadonlyArray<string> = [
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSNonNullExpression",
  "TSTypeAssertion",
  "TSInstantiationExpression",
  "TSExportAssignment",
  "TSParameterProperty",
  "TSEnumDeclaration",
  "TSEnumMember",
  "TSEnumBody"
]

/** The keys under which a node's child is a binding: its names are not read, the default values it holds are. */
const bindings: ReadonlyArray<string> = ["id", "params"]

/**
 * The default values a binding holds, at any depth: `({ open = Atom.make(false) }) => …` builds at draw time, while the
 * names it binds are no value read.
 */
const defaultsIn = (binding: Node): ReadonlyArray<Node> =>
  Match.value(binding.type).pipe(
    Match.when("AssignmentPattern", () => [
      ...A.getSomes([child(binding, "right")]),
      ...O.match(child(binding, "left"), { onNone: () => [], onSome: defaultsIn })
    ]),
    Match.when("ObjectPattern", () =>
      A.flatMap(nodes(binding["properties"]), (property) =>
        property.type === syntaxNodeTypes.Property
          ? [
              ...(property["computed"] === true ? A.getSomes([child(property, "key")]) : []),
              ...O.match(child(property, "value"), { onNone: () => [], onSome: defaultsIn })
            ]
          : defaultsIn(property)
      )
    ),
    Match.when("ArrayPattern", () => A.flatMap(nodes(binding["elements"]), defaultsIn)),
    Match.when("RestElement", () => O.match(child(binding, "argument"), { onNone: () => [], onSome: defaultsIn })),
    Match.when("TSParameterProperty", () =>
      O.match(child(binding, "parameter"), { onNone: () => [], onSome: defaultsIn })
    ),
    Match.orElse((): ReadonlyArray<Node> => [])
  )

/** The children of a node that hold values the law reads: names, types and a member's own name left out. */
const readChildren = (node: Node): ReadonlyArray<Node> => {
  if (node.type === "MemberExpression") {
    // `Atom.runtime.addGlobalLayer` reads a builder as an object: the builder is not built.
    return A.flatMap(node["computed"] === true ? children(node) : A.getSomes([child(node, "object")]), (part) =>
      part === node["object"] && O.isSome(memberOf(part)) ? A.getSomes([child(part, "object")]) : [part]
    )
  }
  if (A.contains([syntaxNodeTypes, "MethodDefinition", "PropertyDefinition", "AccessorProperty"], node.type)) {
    return A.getSomes([
      node["computed"] === true ? child(node, "key") : O.none(),
      child(node, "value"),
      ...A.map(nodes(node["decorators"]), O.some)
    ])
  }
  return A.filter(
    A.flatMap(R.toEntries(node), readEntry),
    (part) => !Str.startsWith("TS")(part.type) || A.contains(typedExpressions, part.type)
  )
}

/** The nodes a field holds: each node of a list, or the field's own node. */
const nodesHeld = (value: unknown): ReadonlyArray<Node> =>
  A.isArray(value) ? A.filter(value, isNode) : isNode(value) ? [value] : []

/** The nodes of one field the law reads: none of a field it leaves out, and only the defaults of a binding. */
const readEntry = ([key, value]: readonly [string, unknown]): ReadonlyArray<Node> => {
  if (A.contains(notRead, key) || key === "parent") return []
  return A.contains(bindings, key) ? A.flatMap(nodesHeld(value), defaultsIn) : nodesHeld(value)
}

/** Every variable declarator under a node, at any depth, with its name and its value. */
const declaratorsIn = (node: Node): ReadonlyArray<{ readonly name: string; readonly init: unknown }> =>
  node.type === "VariableDeclarator"
    ? child(node, "init").pipe(
        O.match({ onNone: () => [], onSome: declaratorsIn }),
        A.prepend({
          name: O.match(child(node, "id"), { onNone: () => "", onSome: identifier }),
          init: node["init"]
        })
      )
    : A.flatMap(children(node), declaratorsIn)

/**
 * The names a file binds to runtimes and runtime factories by its own declarations: a name bound to `Atom.runtime(…)`,
 * to a `.pipe(…)` whose last argument is `Atom.runtime` or a factory, or to a factory's call is a runtime; a name bound
 * to `Atom.context(…)` is a factory.
 */
const declaredRuntimes = (input: { readonly program: Node; readonly imported: Builders }): Builders => {
  const { imported, program } = input
  const declared = A.filter(declaratorsIn(program), ({ name }) => Str.isNonEmpty(name))
  // `Atom.<property>`, or the name a file picks it out under.
  const isMaker = (property: string) => (value: unknown) =>
    O.exists(memberOf(value), (member) => A.contains(imported.atom, member.object) && member.property === property) ||
    A.contains(
      property === "family" ? imported.family : A.filter(imported.bare, (local) => local === property),
      identifier(bare(value))
    )
  const callOf = (init: unknown): O.Option<Node> =>
    O.filter(O.liftPredicate(bare(init), isNode), (node) => node.type === "CallExpression")
  const factories = A.map(
    A.filter(declared, ({ init }) => O.exists(callOf(init), (call) => isMaker("context")(call["callee"]))),
    ({ name }) => name
  )
  const makesRuntime = (value: unknown): boolean =>
    isMaker("runtime")(value) || A.contains(factories, identifier(bare(value)))
  const runtimes = A.map(
    A.filter(declared, ({ init }) =>
      O.exists(callOf(init), (call) => {
        const callee = bare(call["callee"])
        return isPipe(callee) ? O.exists(A.last(nodes(call["arguments"])), makesRuntime) : makesRuntime(callee)
      })
    ),
    ({ name }) => name
  )
  return { namespaces: [], atom: [], bare: factories, family: [], runtimes }
}

const byLine: Order.Order<AtomBuildAt> = Order.mapInput(Order.Number, (found: AtomBuildAt) => found.line)

/** Whether a statement binds names only (an import, a re-export), which hold no build. */
const bindsOnly = (node: Node): boolean => node.type === "ImportDeclaration" || node.type === "ExportAllDeclaration"

/**
 * Every build of a file's tree that breaks the rule, in the order of their lines. `builds` says whether the file may
 * build (an atoms or a runtime file), and `family` whether it may call `Atom.family` (it is in the package that
 * declares `perKey`).
 *
 * **Example** (Locating an atom constructed outside a build file)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { parsedAs } from "./tryCode.ts"
 * import { atomBuildsOf } from "./atomBuildsCode.ts"
 *
 * const file = "sample.ts"
 * const source = "import * as Atom from \"effect/reactivity/Atom\"\nconst a = Atom.make(1)"
 * const parsed = parsedAs({ file, source })
 * const program = O.getOrThrow(parsed.program)
 * const places = atomBuildsOf({ program, source, builds: false, family: false })
 * A.map(places, (p) => [p.line, p.built, p.fault]) // => [[2, "Atom.make", "Outside"]]
 * ```
 *
 * @category getters
 */
export const atomBuildsOf = (input: {
  readonly program: Node
  readonly source: string
  readonly builds: boolean
  readonly family: boolean
}): ReadonlyArray<AtomBuildAt> => {
  const { program, source } = input
  const body = nodes(program["body"])
  const lineAt = linesOf(source)
  const imported = joinBuilders(
    A.map(
      A.filter(body, (statement) => statement.type === "ImportDeclaration"),
      importedBy
    )
  )
  const builders = joinBuilders([imported, declaredRuntimes({ program, imported })])
  const builderOf = builderAt(builders)
  const written = (node: Node): string => Str.slice(node.start, node.end)(source)
  // The first `Atom.family` at a node or under it, in the order of the tree.
  const familyIn = (node: Node): O.Option<Node> =>
    builderOf(node).pipe(
      O.filter((builder) => builder.family),
      O.map((builder) => builder.node),
      O.orElse(() => A.findFirst(A.map(readChildren(node), familyIn), O.isSome).pipe(O.flatten))
    )
  // Every outermost build under a node, in the order of the tree: one that holds `Atom.family` outside perKey's
  // package names the `Atom.family`, the call that keys an atom.
  const outermost = (node: Node): ReadonlyArray<AtomBuildAt> =>
    O.match(buildOf(builders)(node), {
      onNone: () => (bindsOnly(node) ? [] : A.flatMap(readChildren(node), outermost)),
      onSome: (builder) => [
        O.match(input.family ? O.none() : familyIn(node), {
          onNone: () =>
            AtomBuildAt.make({
              line: lineAt(node.start),
              built: written(builder.node),
              fault: AtomBuildFault.Enum.Outside
            }),
          onSome: (family) =>
            AtomBuildAt.make({
              line: lineAt(node.start),
              built: written(family),
              fault: AtomBuildFault.Enum.FamilyOutside
            })
        })
      ]
    })
  // Every reference to `Atom.family` under a node, nested or not.
  const families = (node: Node): ReadonlyArray<AtomBuildAt> =>
    bindsOnly(node)
      ? []
      : builderOf(node).pipe(
          O.filter((builder) => builder.family),
          O.match({
            onNone: () => A.flatMap(readChildren(node), families),
            onSome: (builder) => [
              AtomBuildAt.make({
                line: lineAt(builder.node.start),
                built: written(builder.node),
                fault: AtomBuildFault.Enum.Family
              })
            ]
          })
        )
  const found = input.builds ? (input.family ? [] : A.flatMap(body, families)) : A.flatMap(body, outermost)
  return A.sort(found, byLine)
}

/**
 * Whether a module's own statements export a value named `perKey` (`export const perKey`, `export function perKey`,
 * or `export { perKey }` of its own declaration): what makes its package the one where `Atom.family` may be called.
 *
 * **Example** (Recognizing the exported per-key builder declaration)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { parsedAs } from "./tryCode.ts"
 * import { declaresPerKey } from "./atomBuildsCode.ts"
 *
 * const file = "sample.ts"
 * const source = "export const perKey = (make) => make"
 * const parsed = parsedAs({ file, source })
 * const program = O.getOrThrow(parsed.program)
 * declaresPerKey(program) // => true
 * ```
 *
 * @category predicates
 */
export const declaresPerKey = (program: Node): boolean => {
  const body = nodes(program["body"])
  const declaredHere = (declaration: Node): boolean =>
    declaration.type === "VariableDeclaration"
      ? A.some(nodes(declaration["declarations"]), (declarator) =>
          O.exists(child(declarator, "id"), (id) => identifier(id) === "perKey")
        )
      : O.exists(child(declaration, "id"), (id) => identifier(id) === "perKey")
  const local = A.some(body, (statement) =>
    statement.type === "ExportNamedDeclaration" || statement.type === "ImportDeclaration"
      ? false
      : declaredHere(statement)
  )
  return A.some(body, (statement) =>
    statement.type !== "ExportNamedDeclaration" || statement["exportKind"] === "type"
      ? false
      : O.exists(child(statement, "declaration"), declaredHere) ||
        (local &&
          !isNode(statement["source"]) &&
          A.some(
            nodes(statement["specifiers"]),
            (specifier) =>
              specifierName(child(specifier, "local")) === "perKey" &&
              specifierName(child(specifier, "exported")) === "perKey"
          ))
  )
}

/** A file's tree, or where and why it could not be read. */
const treeOf = (input: { readonly file: string; readonly source: string }): Result.Result<Node, Stopped> => {
  const refused = O.fromUndefinedOr(unreadable(input.source))
  if (O.isSome(refused)) return Result.fail(refused.value)
  const whole = parsedAs(input)
  if (O.isSome(whole.failed)) return Result.fail(whole.failed.value)
  return Result.fromOption(whole.program, (): Stopped => ({
    at: 0,
    unread: Unread.cases.Unparsed.make({ message: "no program" })
  }))
}

/**
 * Whether a file's source declares and exports `perKey`; a file the parser cannot read declares nothing.
 *
 * **Example** (Finding a per-key atom declaration)
 *
 * ```ts
 * import { sourceDeclaresPerKey } from "./atomBuildsCode.ts"
 *
 * sourceDeclaresPerKey({ file: "a.atoms.ts", source: "export const perKey = 1" }) // => true
 * ```
 *
 * @category predicates
 */
export const sourceDeclaresPerKey = (input: { readonly file: string; readonly source: string }): boolean =>
  Result.match(treeOf(input), { onFailure: () => false, onSuccess: declaresPerKey })

/**
 * Every build of a file that breaks the rule, or where and why it was not read. `home` is the folder (from the root,
 * with its closing slash) of the package that declares `perKey`.
 *
 * **Example** (Reporting a screen that constructs its own atom)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { readAtomBuilds } from "./atomBuildsCode.ts"
 *
 * const report = readAtomBuilds({ file: "sample.screen.tsx", source: "import * as Atom from \"effect/reactivity/Atom\"\nconst a = Atom.make(1)", home: "packages/foundation/browser/browser/" })
 * const places = report._tag === "Read" ? report.found : []
 * A.map(places, (p) => [p.line, p.built, p.fault]) // => [[2, "Atom.make", "Outside"]]
 * ```
 *
 * @category getters
 */
export const readAtomBuilds = (input: {
  readonly file: string
  readonly source: string
  readonly home: string
}): AtomBuildsRead => {
  const { file, home, source } = input
  const lineAt = linesOf(source)
  return Result.match(treeOf({ file, source }), {
    onFailure: (stopped): AtomBuildsRead => LawRead.Stopped({ line: lineAt(stopped.at), unread: stopped.unread }),
    onSuccess: (program): AtomBuildsRead =>
      LawRead.Read({
        found: atomBuildsOf({
          program,
          source,
          builds: isBuildFile(file),
          family: Str.isNonEmpty(home) && Str.startsWith(home)(file)
        })
      })
  })
}
