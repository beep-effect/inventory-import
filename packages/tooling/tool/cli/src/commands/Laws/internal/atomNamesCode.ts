/**
 * What the law of atom names (`AtomNames.check.ts`) reads in one `.atoms.ts` file, from its syntax tree alone: no
 * other file is opened and no type is asked for. The one thing a reader must not break: only the names the file
 * exports are read (explorations/module-taxonomy/decisions/2026-11-29-how-an-atom-is-named.md, "The law reads the
 * exported names of a `.atoms.ts` file"), and what makes an export keyed or scoped is read from the call that makes it.
 *
 * An exported name is any value the file exports: a `const` (each name of a destructuring too), a function, a class,
 * an enum, a name given in `export { … }` (a local one, an import handed on, or a re-export from another module), and
 * `export * as name`. A type is not read (`export type`, an interface, a type alias, a namespace, `export { type A }`,
 * and a name bound only by `import type`): a type may be named for an atom it describes.
 *
 * Each exported name gives one place at most, its fault the first that holds:
 *
 * - `keyed`: its value is made by `perKey(…)` or `Atom.family(…)` and its name does not end in `Of`. `perKey` is the
 *   local name a named import of `perKey` binds, whatever module it comes from (today `@inventory/client/Api`, and
 *   `./Api.atoms.ts` inside the client), a namespace import's `.perKey`, or the file's own top-level `perKey`, where it
 *   is declared. `Atom.family` is `.family` of a namespace import of `effect/reactivity/Atom`, or a named import of
 *   `family` from it.
 * - `scoped`: its value is made by `ScopedAtom.make(…)` and its name does not end in `Scope`. The scoped constructor is
 *   `make` of `@effect/atom-react/ScopedAtom` (the package's root re-exports it by the same name), read through a
 *   namespace import of either module or a named import of `make` from either.
 * - `suffix`: its name ends in `Atom` (`regionAtom`; `makeApiAtoms` ends in `Atoms` and passes, and so does the bare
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
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { endingOf } from "../Kinds.schema.ts"
import type { Stopped } from "./budget.ts"
import { Unread, unreadable } from "./budget.ts"
import { bare } from "./idiomsCode.ts"
import { linesOf } from "./lines.ts"
import type { Node } from "./tryCode.ts"
import { child, isNode, nameOf, nodes, parsedAs } from "./tryCode.ts"

const $I = $RepoCliId.create("commands/Laws/internal/atomNamesCode")

/**
 * What is wrong with an exported name: a keyed atom that does not end in `Of`, a scoped one that does not end in
 * `Scope`, or a name that ends in `Atom`.
 *
 * @category schemas
 */
export const AtomNameFault = LiteralKit(["keyed", "scoped", "suffix"]).pipe(
  $I.annoteSchema("AtomNameFault", { description: "What is wrong with an exported name of an atoms file" })
)

/**
 * The decoded value of `AtomNameFault`.
 *
 * @category models
 */
export type AtomNameFault = typeof AtomNameFault.Type

/** The encoded value of `AtomNameFault`, written out. */
export declare namespace AtomNameFault {
  export type Encoded = "keyed" | "scoped" | "suffix"
}

/**
 * One exported name that breaks the rule: where, what it is called, what is wrong, and the name to write instead.
 *
 * @category schemas
 */
export class AtomNameAt extends S.Opaque<AtomNameAt, { readonly brand: unique symbol }>()(
  S.Struct({
    line: S.Int.pipe(S.annotateKey({ description: "The line the name is declared or exported on, from one" })),
    name: S.String.pipe(S.annotateKey({ description: "The name as the file exports it" })),
    fault: AtomNameFault.pipe(S.annotateKey({ description: "What is wrong with it" })),
    instead: S.String.pipe(S.annotateKey({ description: "The name to write instead" }))
  }).pipe($I.annoteSchema("AtomNameAt", { description: "One exported name of an atoms file that breaks the rule" }))
) {}

/** The encoded value of `AtomNameAt`, written out. */
export declare namespace AtomNameAt {
  export interface Encoded {
    readonly line: number
    readonly name: string
    readonly fault: AtomNameFault.Encoded
    readonly instead: string
  }
}

/** What reading one file gives: the places, or where and why the law stopped. */
export interface AtomNamesRead {
  /** The places, by line; none when the law stopped. */
  readonly found: ReadonlyArray<AtomNameAt>
  /** Where the law stopped reading and why (`budget.ts`): then nothing else of the file is said. */
  readonly unread: O.Option<{ readonly line: number; readonly unread: Unread }>
}

/**
 * Whether a file, by its name, is an atoms file: its ending is `atoms` (`X.atoms.ts`, `X.atoms.tsx`).
 *
 * @example isAtomsFile("packages/catalog/web/src/Notices/Notices.atoms.ts") // true
 */
export const isAtomsFile = (file: string): boolean => O.contains(endingOf(file), "atoms")

/** The module `Atom.family` comes from. */
const atomModule = "effect/reactivity/Atom"

/** The module the scoped constructor `make` is declared in. */
const scopedModule = "@effect/atom-react/ScopedAtom"

/** The modules the scoped constructor `make` comes from: its own, and the package's root, which re-exports it. */
const scopedModules: ReadonlyArray<string> = [scopedModule, "@effect/atom-react"]

/**
 * How a value is made, as far as this law reads it: by `perKey` or `Atom.family`, by the scoped constructor, or
 * otherwise.
 *
 * @category schemas
 */
export const Maker = LiteralKit(["keyed", "scoped", "other"]).pipe(
  $I.annoteSchema("Maker", { description: "How an exported value of an atoms file is made, as the law reads it" })
)

/**
 * The decoded value of `Maker`.
 *
 * @category models
 */
export type Maker = typeof Maker.Type

/** The encoded value of `Maker`, written out. */
export declare namespace Maker {
  export type Encoded = "keyed" | "scoped" | "other"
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

/** A module specifier's text, or "" when the node holds none. */
const sourceOf = (statement: Node): string =>
  O.match(child(statement, "source"), {
    onNone: () => "",
    onSome: (source) => (P.isString(source["value"]) ? source["value"] : "")
  })

/** A name a specifier gives or reads: an identifier's, or a string literal's (`export { a as "b" }`). */
const specifierName = (node: O.Option<Node>): string =>
  O.match(node, {
    onNone: () => "",
    onSome: (named) => (named.type === "Literal" && P.isString(named["value"]) ? named["value"] : nameOf(named))
  })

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
 * @example boundBy(pattern of "{ a, b: [c] }") // [a, c]
 */
export const boundBy = (pattern: Node): ReadonlyArray<Node> => {
  switch (pattern.type) {
    case "Identifier":
      return [pattern]
    case "ObjectPattern":
      return A.flatMap(nodes(pattern["properties"]), (property) =>
        O.match(child(property, property.type === "RestElement" ? "argument" : "value"), {
          onNone: () => [],
          onSome: boundBy
        })
      )
    case "ArrayPattern":
      return A.flatMap(nodes(pattern["elements"]), boundBy)
    case "AssignmentPattern":
      return O.match(child(pattern, "left"), { onNone: () => [], onSome: boundBy })
    case "RestElement":
      return O.match(child(pattern, "argument"), { onNone: () => [], onSome: boundBy })
    default:
      return []
  }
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
    O.exists(child(node, "object"), (object) => object.type === "Identifier" && A.contains(objects, nameOf(object))) &&
    O.exists(child(node, "property"), (name) => nameOf(name) === property)
  )
}

/** Whether a callee is an identifier named one of `names`. */
const calledAs =
  (names: ReadonlyArray<string>) =>
  (callee: unknown): boolean =>
    isNode(callee) && callee.type === "Identifier" && A.contains(names, nameOf(callee))

/** Whether a callee is `<something>.pipe`. */
const isPipe = (callee: unknown): callee is Node =>
  isNode(callee) &&
  callee.type === "MemberExpression" &&
  callee["computed"] !== true &&
  O.exists(child(callee, "property"), (name) => nameOf(name) === "pipe")

/** How a value is made: read through `as`, `satisfies`, `!` and brackets, and a `.pipe(…)` through its receiver. */
const makerOf =
  (makers: Makers) =>
  (value: unknown): Maker => {
    const node = bare(value)
    if (!isNode(node) || node.type !== "CallExpression") return "other"
    const callee = bare(node["callee"])
    if (isPipe(callee)) return O.match(child(callee, "object"), { onNone: () => "other", onSome: makerOf(makers) })
    if (
      calledAs(makers.perKey)(callee) ||
      calledAs(makers.family)(callee) ||
      isMemberOf({ node: callee, objects: makers.namespaces, property: "perKey" }) ||
      isMemberOf({ node: callee, objects: makers.atom, property: "family" })
    )
      return "keyed"
    if (
      calledAs(makers.scopedMake)(callee) ||
      isMemberOf({ node: callee, objects: makers.scopedAtom, property: "make" })
    )
      return "scoped"
    return "other"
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
 * @example faultOf({ name: "rowsAtom", maker: "keyed" }) // O.some({ fault: "keyed", instead: "rowsOf" })
 */
export const faultOf = (input: {
  readonly name: string
  readonly maker: Maker
}): O.Option<{ readonly fault: AtomNameFault; readonly instead: string }> => {
  const { maker, name } = input
  // The bare name `Atom` (a namespace handed on) has no stem to keep, and is no misnamed atom.
  const suffixed = Str.endsWith("Atom")(name) && name !== "Atom"
  const stem = suffixed ? Str.slice(0, name.length - "Atom".length)(name) : name
  if (maker === "keyed" && !Str.endsWith("Of")(name))
    return O.some({ fault: "keyed", instead: Str.endsWith("Of")(stem) ? stem : `${stem}Of` })
  if (maker === "scoped" && !Str.endsWith("Scope")(name))
    return O.some({ fault: "scoped", instead: Str.endsWith("Scope")(stem) ? stem : `${stem}Scope` })
  return suffixed ? O.some({ fault: "suffix", instead: stem }) : O.none()
}

const byLine: Order.Order<AtomNameAt> = Order.mapInput(Order.Number, (found: AtomNameAt) => found.line)

/**
 * Every exported name of an atoms file's tree that breaks the rule, in the order of their lines.
 *
 * @example atomNamesOf({ program, source: "export const rowsAtom = Atom.make(1)" }) // [rowsAtom, suffix, line 1, rows]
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
  const declarations = A.getSomes(A.map(body, heldBy))
  // The file that declares `perKey` (the client's `Api.atoms.ts`) calls it by its own name.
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
              maker: id.type === "Identifier" ? maker : "other"
            }))
        })
      })
    return O.match(child(declaration, "id"), {
      onNone: () => [],
      onSome: (id) => [{ name: nameOf(id), start: id.start, maker: "other" }]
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
        onSome: (name) => [{ name: specifierName(O.some(name)), start: name.start, maker: "other" }]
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
      if (fromElsewhere) return [{ name: as, start: specifier.start, maker: "other" }]
      if (typesOnly(local)) return []
      const maker = O.match(
        A.findFirst(locals, (found) => found.name === local),
        { onNone: (): Maker => "other", onSome: (found) => found.maker }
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
 * @example readAtomNames({ file: "a.atoms.ts", source: "export const rowsAtom = 1" }).found // [rowsAtom, suffix]
 */
export const readAtomNames = (input: { readonly file: string; readonly source: string }): AtomNamesRead => {
  const { file, source } = input
  const lineAt = linesOf(source)
  const unreadAt = (stopped: Stopped): AtomNamesRead => ({
    found: [],
    unread: O.some({ line: lineAt(stopped.at), unread: stopped.unread })
  })
  // The scan before parsing answers at its own edge: a place it stopped, or nothing.
  const refused = O.fromUndefinedOr(unreadable(source))
  if (O.isSome(refused)) return unreadAt(refused.value)
  const whole = parsedAs({ file, source })
  if (O.isSome(whole.failed)) return unreadAt(whole.failed.value)
  if (O.isNone(whole.program)) return unreadAt({ at: 0, unread: Unread.Unparsed({ message: "no program" }) })
  return { found: atomNamesOf({ program: whole.program.value, source }), unread: O.none() }
}
