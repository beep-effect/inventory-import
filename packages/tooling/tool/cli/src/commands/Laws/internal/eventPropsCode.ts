/**
 * What the law of event props (`EventProps.check.ts`) reads in one file, from its syntax tree: each prop named `on`
 * and a capital letter (`onSave`, `onState`; never `onboarding` or `online`) whose declared type is not a function
 * (a prop named `on<X>` is always a function; a prop that takes an atom is named for the atom). The one thing a reader must
 * not break: only what the file itself writes is read, with no type checker, so the answer never depends on another
 * file.
 *
 * **Details**
 *
 * decision: 2026-11-29-four-smaller-conventions-join-the-ui-grammar
 *
 * A prop is a member (a property signature) of one of these, declared in the file:
 *
 * - a type alias or an interface at the top of the module whose name ends `Props`, exported or not, in a `.ts` file
 *   too (the review region's props were declared in a `.ts` of their own before they moved into the component's
 *   file);
 * - a component's first parameter's type, as the components' finder gives it (`uiComponentsCode.ts`, at any depth):
 *   an inline type literal, the literals of an intersection or a union, and a type the file itself declares under any
 *   name, followed through its aliases;
 * - in either, the first type argument of `Readonly<…>`, `Partial<…>`, `Required<…>` and `PropsWithChildren<…>`
 *   (`React.PropsWithChildren<…>` too), the usual ways to write a readonly or children-carrying props literal.
 *
 * A member's type passes when it is a function type, a type literal or an interface with a call signature, or a union
 * of functions with `undefined` or `null` (an optional prop's `?` is no part of its type). A type the file declares is
 * followed, as is `Props["onSave"]` into a type the file declares, up to 8 steps. It is refused when it is an atom:
 * `Atom.Atom`, `Atom.Writable`, `Atom.AtomRuntime` and `Atom.AtomResultFn` of `effect/reactivity/Atom`, `AtomRef`,
 * `ReadonlyRef` and `Collection` of `effect/reactivity/AtomRef`, and `ScopedAtom` of `@effect/atom-react/ScopedAtom`,
 * through the namespace the file imports the module as or a name it picks out of it; and when it is something else that
 * is not a function: a keyword (`boolean`, `string`, `unknown`), a literal, an array (`T[]`, `ReadonlyArray<T>`,
 * `Array<T>`), a tuple, a type literal or an interface with no call signature, and a global generic that is never
 * called (`Record`, `Promise`, `ReadonlySet`, `ReadonlyMap` and the rest of `neverCallable`). `Readonly<T>`,
 * `NonNullable<T>`, `Partial<T>` and `Required<T>` are judged by their `T`. A name the file declares itself is its own
 * type, never the global one.
 *
 * What it does not see, each passed: a name the file does not declare (a type imported from another file, such as
 * `React.MouseEventHandler`, or a global one outside the two lists above), a type parameter, `typeof x`, a mapped or conditional type, and a chain
 * longer than 8 steps. Not one prop named `on<X>` in the UI packages' source had such a type when the law was written, so passing
 * them lets nothing through today; refusing them would ask for a function type written out where an imported handler
 * type says the same. Not read either: an object type that is not a props type (a state's fields, `Draft.onScreen`; an
 * atom family's input, `RegionInput`; TanStack Form's `errorMap`), an object literal (`O.match(x, { onNone, onSome })`),
 * a method signature (`onSave(): void`, a function by its form), and the props of a type another file declares, which
 * that file is read for when its name ends `Props`.
 *
 * The file is read the way the `try` law reads one (`tryCode.ts`): refused at the place being read when the scan before
 * parsing or the parser cannot read it, never passed in silence.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { collapsedLine } from "../../../Text.schema.ts"
import { $I } from "../../../internal/identity.ts"
import { LawRead } from "./budget.ts"
import type { Node } from "./tryCode.ts"
import { child, childString, lawReadOf, nameOf, nodes, syntaxNodeTypes } from "./tryCode.ts"
import { uiComponentsWithPropsOf } from "./uiComponentsCode.ts"

/**
 * What a prop named on<X> is, when it is not a function
 *
 * **Details**
 *
 * What a prop named `on<X>` is when the law refuses it: an atom, or another type that is not a function.
 *
 * @see {@link EventPropKind.Encoded} for the input alternatives `"Atom"` and `"NotFunction"`
 * @category models
 */
export const EventPropKind = LiteralKit(["Atom", "NotFunction"]).pipe(
  $I.annotate("EventPropKind", { description: "What a prop named on<X> is, when it is not a function" })
)

export type EventPropKind = typeof EventPropKind.Type

export declare namespace EventPropKind {
  /**
   * The encoded value of `EventPropKind`, written out.
   *
   * @see {@link EventPropKind} for the schema that distinguishes the cases `"Atom"` and `"NotFunction"`
   * @category models
   */
  export type Encoded = "Atom" | "NotFunction"
}

/**
 * The fields of a prop named `on<X>` that is not a function: its name, what it is, and its type as written.
 *
 * @category constructors
 */
export const eventPropFields = () => ({
  prop: S.String.pipe(S.annotateKey({ description: "The prop's name, as written" })),
  kind: EventPropKind.pipe(S.annotateKey({ description: "What it is: an atom, or another type" })),
  written: S.String.pipe(S.annotateKey({ description: "Its declared type, as written, on one line" }))
})

/**
 * One prop named on<X> that is not a function
 *
 * **Details**
 *
 * One prop named `on<X>` that is not a function: its line, its name, what it is, and its type as written.
 *
 * @see {@link EventPropAt.Encoded} for fields such as `line` and `prop`
 * @category models
 */
export class EventPropAt extends S.Opaque<EventPropAt, { readonly brand: unique symbol }>()(
  S.Struct({
    line: S.Int.pipe(S.annotateKey({ description: "The line the prop is declared on, from one" })),
    ...eventPropFields()
  }).pipe($I.annotate("EventPropAt", { description: "One prop named on<X> that is not a function" }))
) {}

export declare namespace EventPropAt {
  /**
   * The encoded value of `EventPropAt`, written out.
   *
   * @see {@link EventPropAt} for the schema that checks fields such as `line` and `prop`
   * @category models
   */
  export interface Encoded {
    readonly line: number
    readonly prop: string
    readonly kind: EventPropKind.Encoded
    readonly written: string
  }
}

/**
 * What reading one file gives: the places, by line, or where and why the law stopped (`budget.ts`).
 *
 * @category models
 */
export type EventPropsRead = LawRead<EventPropAt>

/** The atom types of each module, by the name the module exports them under. */
const atomTypes: ReadonlyArray<{ readonly module: string; readonly names: ReadonlyArray<string> }> = [
  { module: "effect/reactivity/Atom", names: ["Atom", "Writable", "AtomRuntime", "AtomResultFn"] },
  { module: "effect/reactivity/AtomRef", names: ["AtomRef", "ReadonlyRef", "Collection"] },
  { module: "@effect/atom-react/ScopedAtom", names: ["ScopedAtom"] }
]

/** How many aliases the law follows from one prop's type before it passes it unread. */
const followSteps = 8

/**
 * An event prop's name, beginning with on and a capital letter
 *
 * @see {@link EventPropName.Encoded} for the event prop name supplied as a string
 * @category models
 */
export const EventPropName = S.String.check(S.isPattern(/^on[A-Z]/)).pipe(
  $I.annotate("EventPropName", { description: "An event prop's name, beginning with on and a capital letter" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type EventPropName = typeof EventPropName.Type

export declare namespace EventPropName {
  /**
   * The text of the prop's name.
   *
   * @see {@link EventPropName} for the schema that checks the event prop name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/** Whether a name is a props type's: it ends `Props`. */
const isPropsName = (name: string): boolean => Str.endsWith("Props")(name)

/** What a type is, for the rule: a function, an atom, something else, or a type the law cannot read. */
const Verdict = LiteralKit(["Function", "Atom", "NotFunction", "Unread"]).pipe(
  $I.annotate("Verdict", { description: "What a prop's type is: a function, an atom, another type, or unread" })
)

/** The decoded value of `Verdict`. */
type Verdict = typeof Verdict.Type

/**
 * The global generics that are never a function, whatever they hold: a prop of one of these is refused when the file
 * does not declare a type of that name itself.
 */
const neverCallable: ReadonlyArray<string> = [
  "Array",
  "ReadonlyArray",
  "Record",
  "Promise",
  "PromiseLike",
  "Set",
  "ReadonlySet",
  "Map",
  "ReadonlyMap",
  "WeakSet",
  "WeakMap"
]

/** The global generics a type is judged through: what their first type argument is, they are. */
const typeWrappers: ReadonlyArray<string> = ["Readonly", "NonNullable", "Partial", "Required"]

/** The global generics a props shape is read through: the members of their first type argument are the props. */
const propsWrappers: ReadonlyArray<string> = ["Readonly", "Partial", "Required", "PropsWithChildren"]

/** A reference's own name: `Readonly` for `Readonly<…>`, `""` for a qualified one (`React.Foo`). */
const bareName = (reference: Node): string =>
  O.match(child(reference, "typeName"), {
    onNone: () => "",
    onSome: (typeName) => (typeName.type === syntaxNodeTypes.Identifier ? nameOf(typeName) : "")
  })

/** Whether a reference is `React.PropsWithChildren<…>`, a namespace's `PropsWithChildren` written qualified. */
const isQualifiedChildren = (reference: Node): boolean =>
  O.exists(
    child(reference, "typeName"),
    (typeName) =>
      typeName.type === "TSQualifiedName" &&
      O.exists(child(typeName, "right"), (right) => nameOf(right) === "PropsWithChildren")
  )

/** A reference's first type argument (`T` of `Readonly<T>`). */
const firstArgument = (reference: Node): O.Option<Node> =>
  O.flatMap(child(reference, "typeArguments"), (args) => A.head(nodes(args["params"])))

/** The names an import binds to an atom type: a namespace (`Atom`) by its module, and a name picked out of one. */
interface AtomNames {
  /** Each namespace the file imports an atom module as, with the atom types it holds. */
  readonly namespaces: ReadonlyArray<{ readonly local: string; readonly names: ReadonlyArray<string> }>
  /** Each atom type the file picks out of its module by name, under its local name. */
  readonly picked: ReadonlyArray<string>
}

/** The atom types the file's imports bind. */
const atomNamesOf = (body: ReadonlyArray<Node>): AtomNames => {
  const imports = A.filter(body, (statement) => statement.type === "ImportDeclaration")
  const of = (statement: Node) =>
    O.flatMap(child(statement, "source"), (source) =>
      A.findFirst(atomTypes, (types) => P.isString(source["value"]) && source["value"] === types.module)
    )
  const typed = A.flatMap(imports, (statement) =>
    O.toArray(of(statement).pipe(O.map((types) => ({ types, specifiers: nodes(statement["specifiers"]) }))))
  )
  return {
    namespaces: A.flatMap(typed, ({ specifiers, types }) =>
      A.flatMap(
        A.filter(specifiers, (specifier: Node) => specifier.type === "ImportNamespaceSpecifier"),
        (specifier: Node) =>
          O.toArray(childString(specifier, "local", "name").pipe(O.map((local) => ({ local, names: types.names }))))
      )
    ),
    picked: A.flatMap(typed, ({ specifiers, types }) =>
      A.flatMap(
        A.filter(
          specifiers,
          (specifier: Node) =>
            specifier.type === "ImportSpecifier" &&
            O.exists(child(specifier, "imported"), (imported) => A.contains(types.names, nameOf(imported)))
        ),
        (specifier: Node) => O.toArray(childString(specifier, "local", "name"))
      )
    )
  }
}

/** A type alias or an interface the file declares at its top, by name. */
interface Declared {
  readonly name: string
  readonly node: Node
}

/** The type aliases and interfaces at the top of the module, exported or not. */
const declaredTypesOf = (body: ReadonlyArray<Node>): ReadonlyArray<Declared> =>
  A.flatMap(body, (statement) => {
    const held =
      statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration"
        ? child(statement, "declaration")
        : O.some(statement)
    return held.pipe(
      O.filter((node) => node.type === "TSTypeAliasDeclaration" || node.type === "TSInterfaceDeclaration"),
      O.match({
        onNone: () => [],
        onSome: (node) => O.match(child(node, "id"), { onNone: () => [], onSome: (id) => [{ name: nameOf(id), node }] })
      })
    )
  })

const hasMembers = (node: Node): boolean => node.type === "TSInterfaceDeclaration" || node.type === "TSTypeLiteral"
const hasInnerType = (node: Node): boolean =>
  node.type === "TSTypeAliasDeclaration" || node.type === "TSParenthesizedType"

/** An interface's members, or a type literal's. */
const membersOf = (node: Node): ReadonlyArray<Node> =>
  node.type === "TSInterfaceDeclaration"
    ? O.match(child(node, "body"), { onNone: () => [], onSome: (body) => nodes(body["body"]) })
    : node.type === "TSTypeLiteral"
      ? nodes(node["members"])
      : []

/** Whether an interface or a type literal can be called: it has a call signature. */
const isCallable = (node: Node): boolean =>
  A.some(membersOf(node), (member) => member.type === "TSCallSignatureDeclaration")

/** A member's name: an identifier, or a string in quotes; "" for a computed key. */
const memberName = (member: Node): string =>
  member["computed"] === true
    ? ""
    : O.match(child(member, "key"), {
        onNone: () => "",
        onSome: (key) => (key.type === syntaxNodeTypes.Literal && P.isString(key["value"]) ? key["value"] : nameOf(key))
      })

/** A member's declared type node, if it declares one. */
const memberType = (member: Node): O.Option<Node> =>
  O.flatMap(child(member, "typeAnnotation"), (annotation) => child(annotation, "typeAnnotation"))

/** The keywords a union may hold beside its functions: an optional prop's absence. */
const absent: ReadonlyArray<string> = ["TSUndefinedKeyword", "TSNullKeyword", "TSVoidKeyword"]

/** The types that are plainly not a function, whatever they hold. */
const plainly: ReadonlyArray<string> = [
  "TSStringKeyword",
  "TSNumberKeyword",
  "TSBooleanKeyword",
  "TSBigIntKeyword",
  "TSSymbolKeyword",
  "TSObjectKeyword",
  "TSAnyKeyword",
  "TSUnknownKeyword",
  "TSNeverKeyword",
  "TSUndefinedKeyword",
  "TSNullKeyword",
  "TSVoidKeyword",
  "TSLiteralType",
  "TSTemplateLiteralType",
  "TSArrayType",
  "TSTupleType",
  "TSConstructorType",
  "TSTypeOperator"
]

/** What one module's types are, read against its own declarations and imports. */
const judgeIn = (input: { readonly declared: ReadonlyArray<Declared>; readonly atoms: AtomNames }) => {
  const { atoms, declared } = input
  const declaredAs = (name: string): O.Option<Node> =>
    O.map(
      A.findFirst(declared, (one) => one.name === name),
      (one) => one.node
    )

  /** The alias or interface a plain reference (`ItemProps`, never `React.ComponentProps`) names in this file. */
  const declaredBy = (reference: Node): O.Option<Node> =>
    O.flatMap(child(reference, "typeName"), (typeName) =>
      typeName.type === syntaxNodeTypes.Identifier ? declaredAs(nameOf(typeName)) : O.none()
    )

  /** Whether a reference names an atom type: `Atom.Writable` through a namespace, or a name picked out of a module. */
  const isAtom = (typeName: Node): boolean => {
    if (typeName.type === syntaxNodeTypes.Identifier) return A.contains(atoms.picked, nameOf(typeName))
    if (typeName.type !== "TSQualifiedName") return false
    const left = child(typeName, "left")
    const right = O.match(child(typeName, "right"), { onNone: () => "", onSome: nameOf })
    return O.exists(left, (namespace) =>
      A.some(atoms.namespaces, (bound) => bound.local === nameOf(namespace) && A.contains(bound.names, right))
    )
  }

  /** What a declared alias or interface is, as a type. */
  const ofDeclared: {
    (steps: number): (node: Node) => Verdict
    (node: Node, steps: number): Verdict
  } = dual(2, (node: Node, steps: number): Verdict =>
    node.type === "TSInterfaceDeclaration"
      ? isCallable(node)
        ? "Function"
        : "NotFunction"
      : O.match(child(node, "typeAnnotation"), { onNone: () => "Unread", onSome: (type) => judge(type, steps) })
  )

  /** The member a declared type holds under a name: in its own literal, or in the literals it is made of. */
  const memberIn: {
    (name: string, steps: number): (node: Node) => O.Option<Node>
    (node: Node, name: string, steps: number): O.Option<Node>
  } = dual(3, (node: Node, name: string, steps: number): O.Option<Node> => {
    if (steps <= 0) return O.none()
    if (hasMembers(node)) return A.findFirst(membersOf(node), (member) => memberName(member) === name)
    if (hasInnerType(node)) return O.flatMap(child(node, "typeAnnotation"), (type) => memberIn(type, name, steps - 1))
    if (node.type === "TSIntersectionType")
      return A.findFirst(nodes(node["types"]), (part) => memberIn(part, name, steps - 1))
    if (node.type === "TSTypeReference") return O.flatMap(declaredBy(node), (next) => memberIn(next, name, steps - 1))
    return O.none()
  })

  type ReadType = (input: { readonly type: Node; readonly steps: number }) => Verdict

  // Each reader follows the node's own syntax. Only an alias, wrapper or member lookup consumes a step.
  const typeReaders: R.ReadonlyRecord<string, ReadType> = {
    TSFunctionType: () => "Function",
    TSParenthesizedType: ({ type, steps }) =>
      O.match(child(type, "typeAnnotation"), { onNone: () => "Unread", onSome: (inner) => judge(inner, steps) }),
    TSTypeLiteral: ({ type }) => (isCallable(type) ? "Function" : "NotFunction"),
    TSUnionType: ({ type, steps }) => {
      const parts = A.map(
        A.filter(nodes(type["types"]), (part) => !A.contains(absent, part.type)),
        (part) => judge(part, steps)
      )
      if (A.contains(parts, "Atom")) return "Atom"
      if (A.contains(parts, "NotFunction")) return "NotFunction"
      if (A.contains(parts, "Unread")) return "Unread"
      return A.isReadonlyArrayNonEmpty(parts) ? "Function" : "NotFunction"
    },
    TSIntersectionType: ({ type, steps }) => {
      const parts = A.map(nodes(type["types"]), (part) => judge(part, steps))
      if (A.contains(parts, "Atom")) return "Atom"
      if (A.contains(parts, "Function")) return "Function"
      return A.contains(parts, "Unread") ? "Unread" : "NotFunction"
    },
    TSTypeReference: ({ type, steps }) => {
      if (O.exists(child(type, "typeName"), isAtom)) return "Atom"
      const own = declaredBy(type)
      if (O.isSome(own)) return ofDeclared(own.value, steps - 1)
      const name = bareName(type)
      if (A.contains(typeWrappers, name))
        return O.match(firstArgument(type), { onNone: () => "Unread", onSome: (inner) => judge(inner, steps - 1) })
      return A.contains(neverCallable, name) ? "NotFunction" : "Unread"
    },
    TSIndexedAccessType: ({ type, steps }) => {
      const object = O.flatMap(child(type, "objectType"), (objectType) =>
        objectType.type === "TSTypeReference" ? declaredBy(objectType) : O.none()
      )
      const key = O.flatMap(child(type, "indexType"), (index) =>
        index.type === "TSLiteralType"
          ? O.flatMap(child(index, "literal"), (literal) => O.liftPredicate(literal["value"], P.isString))
          : O.none()
      )
      const member = O.flatMap(object, (node) => O.flatMap(key, (name) => memberIn(node, name, steps - 1)))
      return member.pipe(
        O.flatMap(memberType),
        O.match({
          onNone: () => "Unread",
          onSome: (memberTypeNode) => judge(memberTypeNode, steps - 1)
        })
      )
    }
  }

  /** What a type node is, following the file's own aliases for at most `steps` more. */
  const judge: {
    (steps: number): (type: Node) => Verdict
    (type: Node, steps: number): Verdict
  } = dual(2, (type: Node, steps: number): Verdict => {
    if (steps <= 0) return "Unread"
    return O.match(R.get(typeReaders, type.type), {
      onNone: () => (A.contains(plainly, type.type) ? "NotFunction" : "Unread"),
      onSome: (read) => read({ type, steps })
    })
  })

  /** Follow a local declaration before treating a reference as a built-in props wrapper. */
  const referencedProps = (reference: Node): O.Option<Node> =>
    O.orElse(declaredBy(reference), () =>
      A.contains(propsWrappers, bareName(reference)) || isQualifiedChildren(reference)
        ? firstArgument(reference)
        : O.none()
    )

  /**
   * The members of a props shape: a type literal's, an interface's, and the literals an intersection or a union is
   * made of, following the file's own aliases.
   */
  const propsMembers: {
    (steps: number): (node: Node) => ReadonlyArray<Node>
    (node: Node, steps: number): ReadonlyArray<Node>
  } = dual(2, (node: Node, steps: number): ReadonlyArray<Node> => {
    if (steps <= 0) return []
    if (hasMembers(node)) return membersOf(node)
    if (node.type === "TSIntersectionType" || node.type === "TSUnionType")
      return A.flatMap(nodes(node["types"]), (part) => propsMembers(part, steps - 1))
    const inner = hasInnerType(node)
      ? child(node, "typeAnnotation")
      : node.type === "TSTypeReference"
        ? referencedProps(node)
        : O.none()
    return O.match(inner, { onNone: () => [], onSome: propsMembers(steps - 1) })
  })

  return { judge, propsMembers }
}

/** A type as written, on one line, cut at 120 characters. */
const writtenOf = ({ source, type }: { readonly source: string; readonly type: Node }): string => {
  const flat = collapsedLine(Str.slice(type.start, type.end)(source))
  return flat.length > 120 ? `${Str.slice(0, 119)(flat)}…` : flat
}

const byLine: Order.Order<EventPropAt> = Order.mapInput(Order.Number, (found: EventPropAt) => found.line)

/**
 * Every prop named `on<X>` in `source` whose declared type is not a function, or where and why it was not read.
 *
 * **Example** (Finding an event prop whose value is not a function)
 *
 * ```ts
 * import { LawRead } from "./budget.ts"
 * import { EventPropAt, readEventProps } from "./eventPropsCode.ts"
 *
 * const report = readEventProps({ file: "a.ts", source: "type AProps = { onX: boolean }" })
 * const findings = LawRead.$is("Read")(report) ? report.found : []
 * findings // => [EventPropAt.make({ line: 1, prop: "onX", kind: "NotFunction", written: "boolean" })]
 * ```
 *
 * @category converting
 */
export const readEventProps = (input: { readonly file: string; readonly source: string }): EventPropsRead => {
  const { file, source } = input
  return lawReadOf({
    file,
    source,
    stopped: (at): EventPropsRead => LawRead.Stopped(at),
    read: ({ program, lineAt }): EventPropsRead => {
      const body = nodes(program["body"])
      const declared = declaredTypesOf(body)
      const { judge, propsMembers } = judgeIn({ declared, atoms: atomNamesOf(body) })
      const propsTypes: ReadonlyArray<Declared> = A.filter(declared, (one: Declared) => isPropsName(one.name))
      const named: ReadonlyArray<Node> = A.flatMap(propsTypes, (one: Declared) => propsMembers(one.node, followSteps))
      const taken: ReadonlyArray<Node> = A.flatMap(
        uiComponentsWithPropsOf({ program, source, depth: "Any" }),
        (found) => O.match(found.propsNode, { onNone: () => [], onSome: (node) => propsMembers(node, followSteps) })
      )
      const members = A.dedupeWith(
        A.filter(
          A.appendAll(named, taken),
          (member) => member.type === "TSPropertySignature" && EventPropName.is(memberName(member))
        ),
        (one: Node, other: Node) => one.start === other.start
      )
      const found = A.flatMap(members, (member): ReadonlyArray<EventPropAt> => {
        const type = memberType(member)
        const verdict: Verdict = O.match(type, {
          onNone: () => "NotFunction",
          onSome: (node) => judge(node, followSteps)
        })
        return verdict === "Atom" || verdict === "NotFunction"
          ? [
              EventPropAt.make({
                line: lineAt(member.start),
                prop: memberName(member),
                kind: verdict,
                written: O.match(type, { onNone: () => "no type", onSome: (node) => writtenOf({ source, type: node }) })
              })
            ]
          : []
      })
      return LawRead.Read({ found: A.sort(found, byLine) })
    }
  })
}
