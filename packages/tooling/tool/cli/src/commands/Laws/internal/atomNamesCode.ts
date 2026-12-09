/**
 * What the law of atom names (`AtomNames.check.ts`) reads in one `.atoms.ts` file, from its syntax tree alone: no
 * other file is opened and no type is asked for. The one thing a reader must not break: only the names the file
 * exports are read (explorations/module-taxonomy/decisions/2026-11-29-how-an-atom-is-named.md, "The law reads the
 * exported names of a `.atoms.ts` file"), and what makes an export keyed or scoped is read from the call that makes it.
 *
 * **Details**
 *
 * An exported name is any value the file exports: a `const` (each name of a destructuring too), a function, a class,
 * an enum, a name given in `export { … }` (a local one, an import handed on, or a re-export from another module), and
 * `export * as name`. A type is not read (`export type`, an interface, a type alias, a namespace, `export { type A }`,
 * and a name bound only by `import type`): a type may be named for an atom it describes.
 *
 * Each exported name gives one place at most, its fault the first that holds:
 *
 * - `Keyed`: its value is made by `perKey(…)` or `Atom.family(…)` and its name does not end in `Of`. `perKey` is the
 *   local name a named import of `perKey` binds, whatever module it comes from (today `@beep/browser/PerKey`),
 *   a namespace import's `.perKey`, or the file's own top-level `perKey`, where it
 *   is declared. `Atom.family` is `.family` of a namespace import of `effect/reactivity/Atom`, or a named import of
 *   `family` from it.
 * - `Scoped`: its value is made by `ScopedAtom.make(…)` and its name does not end in `Scope`. The scoped constructor is
 *   `make` of `@effect/atom-react/ScopedAtom` (the package's root re-exports it by the same name), read through a
 *   namespace import of either module or a named import of `make` from either.
 * - `Suffix`: its name ends in `Atom` (`regionAtom`; `makeApiAtoms` ends in `Atoms` and passes, and so does the bare
 *   name `Atom`, a namespace handed on).
 *
 * A value is read through `as`, `satisfies`, `!` and brackets, and a `.pipe(…)` through the value it is called on, so
 * `perKey(f).pipe(g)` is made by `perKey`. A name exported through `export { x }` is made by what the file declares
 * `x` with; one handed on from an import or re-exported from another module is read for its suffix only, since its
 * maker is in a file this law does not open.
 *
 * What it cannot read, each passed as no place, and held by review (docs/ui.md, "State is atoms"):
 *
 * - Noun against verb: a name does not say whether it reads (`notices`) or writes (`dismissNotice`).
 * - The converse of `Of` and `Scope`: `Of` also ends plain functions (`lockOf`, `formOf`), so a name ending in `Of`
 *   or `Scope` that is made otherwise is not refused.
 * - A keyed or scoped atom made through a name of another file (a helper that calls `perKey` for it), or by
 *   `perKey` under a name bound otherwise than by an import or its own declaration (`const key = perKey`).
 * - A name that is not exported, an ambient export (`export declare const`, which the parser marks a type), and
 *   every file that is not a `.atoms.ts` (screens, components, `.runtime.ts`).
 *
 * The file is read the way the `waits` law reads one (`waitsCode.ts`): refused at the place being read when the scan
 * before parsing or the parser cannot read it, never passed in silence.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../internal/identity.ts"
import { endingOf } from "../Kinds.schema.ts"
import type { Stopped } from "./budget.ts"
import { LawRead } from "./budget.ts"
import { bare } from "./idiomsCode.ts"
import { linesOf } from "./lines.ts"
import type { Node } from "./tryCode.ts"
import { child, isNode, nameOf, nodes, readProgram, sourceOf, specifierName, syntaxNodeTypes } from "./tryCode.ts"

/**
 * What is wrong with an exported name of an atoms file
 *
 * **Details**
 *
 * What is wrong with an exported name: a keyed atom that does not end in `Of`, a scoped one that does not end in
 * `Scope`, or a name that ends in `Atom`.
 *
 * @category models
 */
export const AtomNameFault = LiteralKit(["Keyed", "Scoped", "Suffix"]).pipe(
  $I.annotate("AtomNameFault", { description: "What is wrong with an exported name of an atoms file" })
)

export type AtomNameFault = typeof AtomNameFault.Type

export declare namespace AtomNameFault {
  /**
   * The encoded value of `AtomNameFault`, written out.
   *
   * @category models
   */
  export type Encoded = "Keyed" | "Scoped" | "Suffix"
}

/**
 * One exported name of an atoms file that breaks the rule
 *
 * **Details**
 *
 * One exported name that breaks the rule: where, what it is called, what is wrong, and the name to write instead.
 *
 * @category models
 */
export class AtomNameAt extends S.Opaque<AtomNameAt, { readonly brand: unique symbol }>()(
  S.Struct({
    line: S.Int.pipe(S.annotateKey({ description: "The line the name is declared or exported on, from one" })),
    name: S.String.pipe(S.annotateKey({ description: "The name as the file exports it" })),
    fault: AtomNameFault.pipe(S.annotateKey({ description: "What is wrong with it" })),
    instead: S.String.pipe(S.annotateKey({ description: "The name to write instead" }))
  }).pipe($I.annotate("AtomNameAt", { description: "One exported name of an atoms file that breaks the rule" }))
) {}

export declare namespace AtomNameAt {
  /**
   * The encoded value of `AtomNameAt`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly line: number
    readonly name: string
    readonly fault: AtomNameFault.Encoded
    readonly instead: string
  }
}

/**
 * What reading one file gives: the places, by line, or where and why the law stopped (`budget.ts`).
 *
 * @category models
 */
export type AtomNamesRead = LawRead<AtomNameAt>

/**
 * Whether a file, by its name, is an atoms file: its ending is `atoms` (`X.atoms.ts`, `X.atoms.tsx`).
 *
 * **Example** (Recognizing an atoms module)
 *
 * ```ts
 * import { isAtomsFile } from "./atomNamesCode.ts"
 *
 * isAtomsFile("packages/catalog/web/src/Notices/Notices.atoms.ts") // => true
 * ```
 *
 * @category predicates
 */
export const isAtomsFile = (file: string): boolean => O.contains(endingOf(file), "atoms")

/** The module `Atom.family` comes from. */
const atomModule = "effect/reactivity/Atom"

/** The module the scoped constructor `make` is declared in. */
const scopedModule = "@effect/atom-react/ScopedAtom"

/** The modules the scoped constructor `make` comes from: its own, and the package's root, which re-exports it. */
const scopedModules: ReadonlyArray<string> = [scopedModule, "@effect/atom-react"]

/**
 * How an exported value of an atoms file is made, as the law reads it
 *
 * **Details**
 *
 * How a value is made, as far as this law reads it: by `perKey` or `Atom.family`, by the scoped constructor, or
 * otherwise.
 *
 * @category models
 */
export const Maker = LiteralKit(["Keyed", "Scoped", "Other"]).pipe(
  $I.annotate("Maker", { description: "How an exported value of an atoms file is made, as the law reads it" })
)

export type Maker = typeof Maker.Type

export declare namespace Maker {
  /**
   * The encoded value of `Maker`, written out.
   *
   * @category models
   */
  export type Encoded = "Keyed" | "Scoped" | "Other"
}

/** The local names a file's imports and own declarations give the three makers. */
interface Makers {
  /** Names called bare that are `perKey`: a named import of it, under any local name, or its own declaration. */
  readonly perKey: ReadonlyArray<string>
  /** Every namespace import's local name, whose `.perKey` is `perKey`. */
  readonly namespaces: ReadonlyArray<string>
  /** Namespace imports of `effect/reactivity/Atom`, whose `.family` keys an atom. */
  readonly atom: ReadonlyArray<string>
  /** Names called bare that are `Atom.family`: a named import of `family` from `effect/reactivity/Atom`. */
  readonly family: ReadonlyArray<string>
  /** Namespace imports of `@effect/atom-react/ScopedAtom` or the package's root, whose `.make` makes a scoped atom. */
  readonly scopedAtom: ReadonlyArray<string>
  /** Names called bare that are the scoped constructor: a named import of `make` from its module or the package root. */
  readonly scopedMake: ReadonlyArray<string>
  /** Names bound only as types: by `import type` or `import { type A }`. */
  readonly types: ReadonlyArray<string>
}

/** What one import declaration binds, as the makers read it. */
const importedBy = (statement: Node): Makers => {
  const from = sourceOf(statement)
  const typeOnly = statement["importKind"] === "type"
  const specifiers = nodes(statement["specifiers"])
  const localOf = (specifier: Node): string => specifierName(child(specifier, "local"))
  const named = (imported: string): ReadonlyArray<string> =>
    typeOnly
      ? []
      : A.flatMap(specifiers, (specifier) =>
          specifier.type === "ImportSpecifier" &&
          specifier["importKind"] !== "type" &&
          specifierName(child(specifier, "imported")) === imported
            ? [localOf(specifier)]
            : []
        )
  const namespaces = typeOnly
    ? []
    : A.flatMap(specifiers, (specifier) => (specifier.type === "ImportNamespaceSpecifier" ? [localOf(specifier)] : []))
  return {
    perKey: named("perKey"),
    namespaces,
    atom: from === atomModule ? namespaces : [],
    family: from === atomModule ? named("family") : [],
    scopedAtom: A.contains(scopedModules, from) ? namespaces : [],
    scopedMake: A.contains(scopedModules, from) ? named("make") : [],
    types: A.flatMap(specifiers, (specifier) =>
      typeOnly || specifier["importKind"] === "type" ? [localOf(specifier)] : []
    )
  }
}

/** The makers of several statements, one list of names each. */
const joinMakers = (all: ReadonlyArray<Makers>): Makers => ({
  perKey: A.flatMap(all, (one) => one.perKey),
  namespaces: A.flatMap(all, (one) => one.namespaces),
  atom: A.flatMap(all, (one) => one.atom),
  family: A.flatMap(all, (one) => one.family),
  scopedAtom: A.flatMap(all, (one) => one.scopedAtom),
  scopedMake: A.flatMap(all, (one) => one.scopedMake),
  types: A.flatMap(all, (one) => one.types)
})

/** The declaration a top-level statement holds: an export's declaration, or the statement itself. */
const heldBy = (statement: Node): O.Option<Node> =>
  statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration"
    ? child(statement, "declaration")
    : O.some(statement)

/**
 * The names a binding pattern binds: an identifier's, or each of a destructuring's, defaults and rests included. Also
 * read by block-files' rule `holds` (`uiHoldsCode.ts`), for the names a UI file exports.
 *
 * **Example** (Reading the binding names from nested destructuring)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { child, nodes } from "./tryCode.ts"
 * import * as O from "effect/Option"
 * import { parsedAs } from "./tryCode.ts"
 * import { boundBy } from "./atomNamesCode.ts"
 *
 * const file = "sample.ts"
 * const source = "const { a, b: [c] } = pair"
 * const parsed = parsedAs({ file, source })
 * const program = O.getOrThrow(parsed.program)
 * const declaration = O.getOrThrow(A.head(nodes(program["body"])))
 * const entry = O.getOrThrow(A.head(nodes(declaration["declarations"])))
 * const pattern = O.getOrThrow(child(entry, "id"))
 * A.map(boundBy(pattern), (node) => node["name"]) // => ["a", "c"]
 * ```
 *
 * @category getters
 */
export const boundBy = (pattern: Node): ReadonlyArray<Node> => {
  if (pattern.type === syntaxNodeTypes.Identifier) return [pattern]
  return Match.value(pattern.type).pipe(
    Match.when("ObjectPattern", () =>
      A.flatMap(nodes(pattern["properties"]), (property) =>
        O.match(child(property, property.type === "RestElement" ? "argument" : "value"), {
          onNone: () => [],
          onSome: boundBy
        })
      )
    ),
    Match.when("ArrayPattern", () => A.flatMap(nodes(pattern["elements"]), boundBy)),
    Match.when("AssignmentPattern", () => O.match(child(pattern, "left"), { onNone: () => [], onSome: boundBy })),
    Match.when("RestElement", () => O.match(child(pattern, "argument"), { onNone: () => [], onSome: boundBy })),
    Match.orElse(() => [])
  )
}

/** Whether a node is `object.property` with `object` one of `objects` by name and `property` named `property`. */
const isMemberOf = (input: {
  readonly node: unknown
  readonly objects: ReadonlyArray<string>
  readonly property: string
}): boolean => {
  const { node, objects, property } = input
  return (
    isNode(node) &&
    node.type === "MemberExpression" &&
    node["computed"] !== true &&
    O.exists(
      child(node, "object"),
      (object) => object.type === syntaxNodeTypes.Identifier && A.contains(objects, nameOf(object))
    ) &&
    O.exists(child(node, "property"), (name) => nameOf(name) === property)
  )
}

/** Whether a callee is an identifier named one of `names`. */
const calledAs =
  (names: ReadonlyArray<string>) =>
  (callee: unknown): boolean =>
    isNode(callee) && callee.type === syntaxNodeTypes.Identifier && A.contains(names, nameOf(callee))

/** Whether a callee is `<something>.pipe`. */
const isPipe = (callee: unknown): callee is Node =>
  isNode(callee) &&
  callee.type === "MemberExpression" &&
  callee["computed"] !== true &&
  O.exists(child(callee, "property"), (name) => nameOf(name) === "pipe")

/** Whether a callee makes an atom per key: `perKey`, `family`, or the member of a namespace or `Atom` by that name. */
const isKeyed = ({ makers, callee }: { readonly makers: Makers; readonly callee: unknown }): boolean =>
  calledAs(makers.perKey)(callee) ||
  calledAs(makers.family)(callee) ||
  isMemberOf({ node: callee, objects: makers.namespaces, property: "perKey" }) ||
  isMemberOf({ node: callee, objects: makers.atom, property: "family" })

/** Whether a callee makes a scoped atom. */
const isScoped = ({ makers, callee }: { readonly makers: Makers; readonly callee: unknown }): boolean =>
  calledAs(makers.scopedMake)(callee) || isMemberOf({ node: callee, objects: makers.scopedAtom, property: "make" })

/** How a value is made: read through `as`, `satisfies`, `!` and brackets, and a `.pipe(…)` through its receiver. */
const makerOf =
  (makers: Makers) =>
  (value: unknown): Maker => {
    const node = bare(value)
    if (!isNode(node) || node.type !== "CallExpression") return Maker.Enum.Other
    const callee = bare(node["callee"])
    if (isPipe(callee))
      return O.match(child(callee, "object"), { onNone: () => Maker.Enum.Other, onSome: makerOf(makers) })
    if (isKeyed({ makers, callee })) return Maker.Enum.Keyed
    if (isScoped({ makers, callee })) return Maker.Enum.Scoped
    return Maker.Enum.Other
  }

/** One name a module's own statements export: the name, where it is exported, and how its value is made. */
interface Exported {
  readonly name: string
  readonly start: number
  readonly maker: Maker
}

/** The kinds of declaration that declare a type only, which the law does not read. */
const typeDeclarations: ReadonlyArray<string> = [
  "TSTypeAliasDeclaration",
  "TSInterfaceDeclaration",
  "TSModuleDeclaration"
]

/**
 * The fault of one exported name made by `maker`, if it has one, with the name to write instead.
 *
 * **Example** (Suggesting a name for a keyed atom)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { faultOf } from "./atomNamesCode.ts"
 *
 * faultOf({ name: "rowsAtom", maker: "Keyed" }) // => O.some({ fault: "Keyed", instead: "rowsOf" })
 * ```
 *
 * @category getters
 */
export const faultOf = (input: {
  readonly name: string
  readonly maker: Maker
}): O.Option<{ readonly fault: AtomNameFault; readonly instead: string }> => {
  const { maker, name } = input
  // The bare name `Atom` (a namespace handed on) has no stem to keep, and is no misnamed atom.
  const suffixed = Str.endsWith("Atom")(name) && name !== "Atom"
  const stem = suffixed ? Str.slice(0, name.length - "Atom".length)(name) : name
  const bySuffix: O.Option<{ readonly fault: AtomNameFault; readonly instead: string }> = suffixed
    ? O.some({ fault: AtomNameFault.Enum.Suffix, instead: stem })
    : O.none()
  return Maker.match(maker, {
    Keyed: (): O.Option<{ readonly fault: AtomNameFault; readonly instead: string }> =>
      Str.endsWith("Of")(name)
        ? bySuffix
        : O.some({ fault: AtomNameFault.Enum.Keyed, instead: Str.endsWith("Of")(stem) ? stem : `${stem}Of` }),
    Scoped: (): O.Option<{ readonly fault: AtomNameFault; readonly instead: string }> =>
      Str.endsWith("Scope")(name)
        ? bySuffix
        : O.some({ fault: AtomNameFault.Enum.Scoped, instead: Str.endsWith("Scope")(stem) ? stem : `${stem}Scope` }),
    Other: () => bySuffix
  })
}

const byLine: Order.Order<AtomNameAt> = Order.mapInput(Order.Number, (found: AtomNameAt) => found.line)

/**
 * Every exported name of an atoms file's tree that breaks the rule, in the order of their lines.
 *
 * **Example** (Suggesting the unsuffixed name for an exported atom)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { parsedAs } from "./tryCode.ts"
 * import { atomNamesOf } from "./atomNamesCode.ts"
 *
 * const file = "sample.ts"
 * const source = "export const rowsAtom = Atom.make(1)"
 * const parsed = parsedAs({ file, source })
 * const program = O.getOrThrow(parsed.program)
 * const places = atomNamesOf({ program, source })
 * A.map(places, (p) => [p.name, p.instead]) // => [["rowsAtom", "rows"]]
 * ```
 *
 * @category getters
 */
export const atomNamesOf = ({
  program,
  source
}: {
  readonly program: Node
  readonly source: string
}): ReadonlyArray<AtomNameAt> => {
  const body = nodes(program["body"])
  const lineAt = linesOf(source)
  const declarations = A.filterMap(body, Filter.fromPredicateOption(heldBy))
  // The file that declares `perKey` (`@beep/browser`'s `PerKey.runtime.ts`) calls it by its own name.
  const ownPerKey = A.flatMap(declarations, (declaration) =>
    A.filter(
      declaration.type === "VariableDeclaration"
        ? A.map(nodes(declaration["declarations"]), idOf)
        : [idOf(declaration)],
      (name) => name === "perKey"
    )
  )
  const imported = A.map(
    A.filter(body, (statement) => statement.type === "ImportDeclaration"),
    importedBy
  )
  const makers = joinMakers(
    A.append(imported, {
      perKey: ownPerKey,
      namespaces: [],
      atom: [],
      family: [],
      scopedAtom: [],
      scopedMake: [],
      types: []
    })
  )
  const make = makerOf(makers)

  /** Each value a top-level declaration binds, by name, with how it is made; a type binds none. */
  const declared = (declaration: Node): ReadonlyArray<Exported> => {
    if (A.contains(typeDeclarations, declaration.type)) return []
    if (declaration.type === "VariableDeclaration")
      return A.flatMap(nodes(declaration["declarations"]), (declarator) => {
        const maker = make(declarator["init"])
        return O.match(child(declarator, "id"), {
          onNone: () => [],
          onSome: (id) =>
            A.map(boundBy(id), (bound) => ({
              name: nameOf(bound),
              start: bound.start,
              // A destructuring's names are parts of the value, not the value its maker made.
              maker: id.type === syntaxNodeTypes.Identifier ? maker : Maker.Enum.Other
            }))
        })
      })
    return O.match(child(declaration, "id"), {
      onNone: () => [],
      onSome: (id) => [{ name: nameOf(id), start: id.start, maker: Maker.Enum.Other }]
    })
  }

  const locals = A.flatMap(body, (statement) =>
    statement.type === "ImportDeclaration" || statement.type === "ExportAllDeclaration"
      ? []
      : O.match(heldBy(statement), { onNone: () => [], onSome: declared })
  )
  const typesOnly = (name: string): boolean =>
    !A.some(locals, (local) => local.name === name) &&
    (A.contains(makers.types, name) ||
      A.some(body, (statement) =>
        O.exists(
          heldBy(statement),
          (declaration) => A.contains(typeDeclarations, declaration.type) && idOf(declaration) === name
        )
      ))

  const exported = A.flatMap(body, (statement): ReadonlyArray<Exported> => {
    if (statement.type === "ExportAllDeclaration") {
      if (statement["exportKind"] === "type") return []
      return O.match(child(statement, "exported"), {
        onNone: () => [],
        onSome: (name) => [{ name: specifierName(O.some(name)), start: name.start, maker: Maker.Enum.Other }]
      })
    }
    if (statement.type !== "ExportNamedDeclaration" || statement["exportKind"] === "type") return []
    const inline = O.match(child(statement, "declaration"), { onNone: () => [], onSome: declared })
    const fromElsewhere = isNode(statement["source"])
    const specified = A.flatMap(nodes(statement["specifiers"]), (specifier): ReadonlyArray<Exported> => {
      if (specifier["exportKind"] === "type") return []
      const local = specifierName(child(specifier, "local"))
      const as = specifierName(child(specifier, "exported"))
      if (as === "default") return []
      if (fromElsewhere) return [{ name: as, start: specifier.start, maker: Maker.Enum.Other }]
      if (typesOnly(local)) return []
      const maker = O.match(
        A.findFirst(locals, (found) => found.name === local),
        { onNone: (): Maker => Maker.Enum.Other, onSome: (found) => found.maker }
      )
      return [{ name: as, start: specifier.start, maker }]
    })
    return A.appendAll(inline, specified)
  })

  return A.sort(
    A.flatMap(exported, (one): ReadonlyArray<AtomNameAt> =>
      O.match(faultOf({ name: one.name, maker: one.maker }), {
        onNone: () => [],
        onSome: ({ fault, instead }) => [AtomNameAt.make({ line: lineAt(one.start), name: one.name, fault, instead })]
      })
    ),
    byLine
  )
}

/** A declarator's or a declaration's name, or "" when it has none. */
const idOf = (node: Node): string => O.match(child(node, "id"), { onNone: () => "", onSome: nameOf })

/**
 * Every exported name of an atoms file that breaks the rule, or where and why it was not read.
 *
 * **Example** (Finding an Atom suffix even on an ordinary exported value)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { readAtomNames } from "./atomNamesCode.ts"
 *
 * const report = readAtomNames({ file: "sample.atoms.ts", source: "export const rowsAtom = 1" })
 * const places = report._tag === "Read" ? report.found : []
 * A.map(places, (p) => [p.line, p.name, p.fault]) // => [[1, "rowsAtom", "Suffix"]]
 * ```
 *
 * @category getters
 */
export const readAtomNames = (input: { readonly file: string; readonly source: string }): AtomNamesRead => {
  const { file, source } = input
  const lineAt = linesOf(source)
  const unreadAt = (stopped: Stopped): AtomNamesRead =>
    LawRead.Stopped({ line: lineAt(stopped.at), unread: stopped.unread })
  const whole = readProgram({ file, source })
  if (Result.isFailure(whole)) return unreadAt(whole.failure)
  return LawRead.Read({ found: atomNamesOf({ program: whole.success.program, source }) })
}
