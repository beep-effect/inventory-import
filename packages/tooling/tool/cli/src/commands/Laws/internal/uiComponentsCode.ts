/**
 * The components a `.tsx` file declares, read from its syntax tree: the one finder the UI grammar's laws share
 * (props-types, event-props and component-names read it). The one thing a reader must not break: a component is found
 * by its shape and its name, never by what its file is called or exports, so every law that reads it counts the same
 * components.
 *
 * **Details**
 *
 * decision: 2026-11-30-every-capitalised-function-at-the-top-of-a-ui-tsx-is-a-component
 * decision: 2026-11-30-a-lazy-screen-constant-is-a-second-component
 *
 * A component is declared at the top of the module, exported or not, or, when the caller asks for every depth
 * (`depth: "Any"`), inside a function too (`function Outer() { function Inner() { return <b /> } … }`), where it is
 * never exported. A function is a declaration, or a `const` bound to an arrow or a function expression, and its name
 * is capitalised:
 *
 * - a function at the top of the module, whatever its body draws (a helper that is no component is named in lower
 *   case). `ThemeProvider` returns its children and the screens' `EventDate`, `ConfirmedDate`, `DecisionDate`,
 *   `ActiveCell` and `LotTrackedCell` return text, and each is one: when the rule came in it added those six and
 *   nothing more;
 * - a function inside another, with JSX in its body or drawn as JSX in the file (`<Inner />`);
 * - a `const` bound to `memo(…)` or `forwardRef(…)` (`React.memo`, `React.forwardRef` too) around a function;
 * - a `const` bound to any other value that the file draws as JSX: `const MatchStep = lazyScreen(…)` with
 *   `<MatchStep … />` below it;
 * - a default export with no name (`export default function (…)`, `export default (…) => …`) that draws JSX, found
 *   under the empty name `""`, so a law that needs the name can refuse it instead of passing it unread.
 *
 * For each it gives its name, how it is declared, how it is exported (named, under which name, or as the default: a
 * component may be both, or neither), its line, and its first parameter's type as written: a named type
 * (`PageHeaderProps`, `ListTableProps<Row>`, `React.ComponentProps<"div">`), an inline type literal, another type (an
 * intersection, a union), or none (a value the file draws has none). A `forwardRef` whose function's first parameter
 * has no type takes its second type argument (`forwardRef<HTMLDivElement, PanelProps>`), where the props are written.
 * Nothing else counts: a lower-case render helper, a capitalised value the file never draws (`lazyScreen(…)` handed
 * on, an atom, a schema, a number), a class, a type and, at the default depth (`"Top"`), a function declared inside
 * another.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../../internal/identity.ts"
import type { Stopped } from "./budget.ts"
import { bare, isNamed } from "./idiomsCode.ts"
import { linesOf } from "./lines.ts"
import { nodesOf } from "./shapesCode.ts"
import type { Node } from "./tryCode.ts"
import { child, declarationOf, isNode, nameOf, nodes, readParsed, specifierName } from "./tryCode.ts"

/**
 * How deep a module is read for components
 *
 * **Details**
 *
 * How deep a module is read for components: its top-level statements only, or every function's body too.
 *
 * @see {@link ComponentDepth.Encoded} for the input alternatives `"Top"` and `"Any"`
 * @category models
 */
export const ComponentDepth = LiteralKit(["Top", "Any"]).pipe(
  $I.annotate("ComponentDepth", { description: "How deep a module is read for components" })
)

export type ComponentDepth = typeof ComponentDepth.Type

export declare namespace ComponentDepth {
  /**
   * The encoded value of `ComponentDepth`, written out.
   *
   * @see {@link ComponentDepth} for the schema that distinguishes the cases `"Top"` and `"Any"`
   * @category models
   */
  export type Encoded = "Top" | "Any"
}

/** The functions of React that make a component of the function they are given, each by its exported name. */
// literal-case: React's own exports, matched against the name a call is made by (`memo(…)`, `React.forwardRef(…)`)
const Wrapper = LiteralKit(["memo", "forwardRef"])
type Wrapper = typeof Wrapper.Type

/**
 * How a component is declared
 *
 * **Details**
 *
 * How a component is declared: a function declaration, a `const` bound to a function, a `const` bound to `memo(…)`
 * or `forwardRef(…)` around one, or a `const` bound to another value the file draws as JSX (`lazyScreen(…)`).
 *
 * @see {@link ComponentDeclared.Encoded} for the input alternatives including `"memo"` and `"forwardRef"`
 * @category models
 */
export const ComponentDeclared = LiteralKit([...Wrapper.literals, "Function", "Const", "Value"]).pipe(
  $I.annotate("ComponentDeclared", { description: "How a component is declared" })
)

export type ComponentDeclared = typeof ComponentDeclared.Type

export declare namespace ComponentDeclared {
  /**
   * The encoded value of `ComponentDeclared`, written out.
   *
   * @see {@link ComponentDeclared} for the schema that distinguishes the cases including `"memo"` and `"forwardRef"`
   * @category models
   */
  export type Encoded = "memo" | "forwardRef" | "Function" | "Const" | "Value"
}

/**
 * One way a component is exported
 *
 * **Details**
 *
 * One way a component leaves its file: as a named export, under the name it is exported as, or as the default.
 *
 * @see {@link ComponentExport.Encoded} for the input alternatives `Named.Encoded` and `Default.Encoded`
 * @category models
 */
export const ComponentExport = S.TaggedUnion({
  Named: { as: S.String.pipe(S.annotateKey({ description: "The name it is exported under" })) },
  Default: {}
}).pipe($I.annotate("ComponentExport", { description: "One way a component is exported" }))

export type ComponentExport = typeof ComponentExport.Type

export declare namespace ComponentExport {
  /**
   * A named export, under the name it is exported as.
   *
   * @category models
   */
  export type Named = Extract<ComponentExport, { readonly _tag: "Named" }>
  /**
   * The wire representation of the `Named` case of `ComponentExport` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Named {
    /**
     * The `Named` case of `ComponentExport` in its serialized form, with `as`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Named"
      readonly as: string
    }
  }
  /**
   * The default export.
   *
   * @category models
   */
  export type Default = Extract<ComponentExport, { readonly _tag: "Default" }>
  /**
   * The wire representation of the `Default` case of `ComponentExport` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Default {
    /**
     * The `Default` case of `ComponentExport` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Default"
    }
  }
  /**
   * The encoded form accepted by the `ComponentExport` schema.
   *
   * @see {@link ComponentExport} for the schema that distinguishes the cases `Named.Encoded` and `Default.Encoded`
   * @category models
   */
  export type Encoded = Named.Encoded | Default.Encoded
}

/**
 * The type a component's props are given, as written
 *
 * **Details**
 *
 * A component's first parameter's type, as written.
 *
 * @see {@link PropsType.Encoded} for the input alternatives including `Named.Encoded` and `Inline.Encoded`
 * @category models
 */
export const PropsType = S.TaggedUnion({
  Named: {
    name: S.String.pipe(
      S.annotateKey({ description: "The type's name, a qualified one with its dots, without its type arguments" })
    ),
    written: S.String.pipe(S.annotateKey({ description: "The type as written, its type arguments included" }))
  },
  Inline: { written: S.String.pipe(S.annotateKey({ description: "The type literal as written" })) },
  Other: {
    written: S.String.pipe(S.annotateKey({ description: "The type as written: an intersection, a union, ..." }))
  },
  None: {}
}).pipe($I.annotate("PropsType", { description: "The type a component's props are given, as written" }))

export type PropsType = typeof PropsType.Type

export declare namespace PropsType {
  /**
   * A named type, a qualified one with its dots.
   *
   * @category models
   */
  export type Named = Extract<PropsType, { readonly _tag: "Named" }>
  /**
   * The wire representation of the `Named` case of `PropsType` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Named {
    /**
     * The `Named` case of `PropsType` in its serialized form, with `name`, `written`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Named"
      readonly name: string
      readonly written: string
    }
  }
  /**
   * An inline type literal.
   *
   * @category models
   */
  export type Inline = Extract<PropsType, { readonly _tag: "Inline" }>
  /**
   * The wire representation of the `Inline` case of `PropsType` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Inline {
    /**
     * The `Inline` case of `PropsType` in its serialized form, with `written`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Inline"
      readonly written: string
    }
  }
  /**
   * Another type: an intersection, a union, ...
   *
   * @category models
   */
  export type Other = Extract<PropsType, { readonly _tag: "Other" }>
  /**
   * The wire representation of the `Other` case of `PropsType` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Other {
    /**
     * The `Other` case of `PropsType` in its serialized form, with `written`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Other"
      readonly written: string
    }
  }
  /**
   * No type on the first parameter.
   *
   * @category models
   */
  export type None = Extract<PropsType, { readonly _tag: "None" }>
  /**
   * The wire representation of the `None` case of `PropsType` is available as `Encoded`.
   *
   * @category models
   */
  export namespace None {
    /**
     * The `None` case of `PropsType` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "None"
    }
  }
  /**
   * The encoded form accepted by the `PropsType` schema.
   *
   * @see {@link PropsType} for the schema that distinguishes the cases including `Named.Encoded` and `Inline.Encoded`
   * @category models
   */
  export type Encoded = Named.Encoded | Inline.Encoded | Other.Encoded | None.Encoded
}

/**
 * One component a .tsx file declares
 *
 * **Details**
 *
 * One component a `.tsx` file declares.
 *
 * @see {@link UiComponent.Encoded} for fields such as `name` and `declared`
 * @see {@link PropsType} for the component's props type
 * @see {@link ComponentExport} for how the file exports the component
 * @see {@link ComponentDeclared} for how the component is declared
 * @category models
 */
export class UiComponent extends S.Opaque<UiComponent, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The name it is declared under" })),
    declared: ComponentDeclared.pipe(S.annotateKey({ description: "How it is declared" })),
    exports: S.Array(ComponentExport).pipe(
      S.annotateKey({ description: "How it leaves its file: none when it is not exported" })
    ),
    line: S.Int.pipe(S.annotateKey({ description: "The line its declaration starts on, from one" })),
    props: PropsType.pipe(S.annotateKey({ description: "Its first parameter's type, as written" }))
  }).pipe($I.annotate("UiComponent", { description: "One component a .tsx file declares" }))
) {}

export declare namespace UiComponent {
  /**
   * The encoded value of `UiComponent`, written out.
   *
   * @see {@link UiComponent} for the schema that checks fields such as `name` and `declared`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly declared: ComponentDeclared.Encoded
    readonly exports: ReadonlyArray<ComponentExport.Encoded>
    readonly line: number
    readonly props: PropsType.Encoded
  }
}

/** The functions that make a component of the function they are given. */
const wrappers = Wrapper.literals

/**
 * A name that starts with a capital letter
 *
 * **Details**
 *
 * A name that starts with a capital letter: a component's, or a schema's member (`Struct`, `String`, `Class`).
 *
 * @see {@link CapitalName.Encoded} for the capital name supplied as a string
 * @category models
 */
export const CapitalName = S.String.check(S.isPattern(/^[A-Z]/)).pipe(
  $I.annotate("CapitalName", { description: "A name that starts with a capital letter" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type CapitalName = typeof CapitalName.Type
export declare namespace CapitalName {
  /**
   * The encoded form accepted by the `CapitalName` schema.
   *
   * @see {@link CapitalName} for the schema that checks the capital name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/** Whether a name is a component's: it starts with a capital letter. */

/** Whether a node is a function: an arrow, a function expression or a declaration. */
const isFunction = (node: Node): boolean =>
  node.type === "ArrowFunctionExpression" || node.type === "FunctionExpression" || node.type === "FunctionDeclaration"

/** Whether a function's body writes JSX: an element or a fragment anywhere in it. */
const drawsJsx = (fn: Node): boolean =>
  O.exists(child(fn, "body"), (body) =>
    A.some(nodesOf(body), (node) => node.type === "JSXElement" || node.type === "JSXFragment")
  )

/**
 * The names a module draws as JSX elements, `<Name … />` and `<Name>`, each once: a member (`<Menu.Item>`) or a
 * namespaced name (`<svg:path>`) is no name of the module's.
 */
const drawnIn = (program: Node): ReadonlyArray<string> =>
  A.dedupe(
    A.filterMap(nodesOf(program), (node) =>
      node.type === "JSXOpeningElement"
        ? child(node, "name").pipe(
            O.filter((name) => name.type === "JSXIdentifier"),
            O.match({ onNone: () => Result.failVoid, onSome: (name) => Result.succeed(nameOf(name)) })
          )
        : Result.failVoid
    )
  )

/** Which wrapper a call is, `memo(…)` or `React.memo(…)` and the same for `forwardRef`, if it is one. */
const wrapperOf = (call: Node): O.Option<Wrapper> => {
  const callee = bare(call["callee"])
  const name =
    isNode(callee) && callee.type === "MemberExpression" && callee["computed"] !== true ? callee["property"] : callee
  return A.findFirst(wrappers, (wrapper) => isNamed(name, [wrapper]))
}

/** A type's name: an identifier's, or a qualified one joined with its dots. */
const typeNameOf = (node: Node): string =>
  node.type === "TSQualifiedName"
    ? `${O.match(child(node, "left"), { onNone: () => "", onSome: typeNameOf })}.${O.match(child(node, "right"), { onNone: () => "", onSome: nameOf })}`
    : nameOf(node)

/** The type a parameter is annotated with, a parameter with a default (`{ a }: Props = {}`) included. */
const annotationOf = (param: Node): O.Option<Node> => {
  const annotated = param.type === "AssignmentPattern" ? O.getOrElse(child(param, "left"), () => param) : param
  return O.flatMap(child(annotated, "typeAnnotation"), (annotation) => child(annotation, "typeAnnotation"))
}

/** A declarator's or a function's name, or "" when it has none. */
const idOf = (node: Node): string => O.match(child(node, "id"), { onNone: () => "", onSome: nameOf })

/** A component found before its exports are known: its name, how it is declared, where, and its props. */
interface Declared {
  readonly name: string
  readonly declared: ComponentDeclared
  readonly start: number
  readonly props: PropsType
  /** Its first parameter's type node, which `props` is written from: none when it has no type. */
  readonly propsNode: O.Option<Node>
  /** The function it is, the one `memo` or `forwardRef` wraps included: none for a value the file draws. */
  readonly fn: O.Option<Node>
  /** How the declaration itself exports it: none when it is not an export. */
  readonly inline: ReadonlyArray<ComponentExport>
}

/**
 * The exports a module's own statements give to a name declared in it: `export { A }`, `export { A as B }`,
 * `export default A`. A re-export from another module (`export { A } from` a sibling) is not this module's component.
 */
const exportsIn =
  (body: ReadonlyArray<Node>) =>
  (name: string): ReadonlyArray<ComponentExport> =>
    A.flatMap(body, (statement): ReadonlyArray<ComponentExport> => {
      if (statement.type === "ExportDefaultDeclaration")
        return O.exists(child(statement, "declaration"), (declaration) => isNamed(bare(declaration), [name]))
          ? [ComponentExport.cases.Default.make({})]
          : []
      if (statement.type !== "ExportNamedDeclaration" || isNode(statement["source"])) return []
      return A.flatMap(nodes(statement["specifiers"]), (specifier): ReadonlyArray<ComponentExport> => {
        if (specifierName(child(specifier, "local")) !== name) return []
        const as = specifierName(child(specifier, "exported"))
        return [as === "default" ? ComponentExport.cases.Default.make({}) : ComponentExport.cases.Named.make({ as })]
      })
    })

/**
 * What one module declares, read against its source, which a type's written text is cut from, and the names it draws
 * as JSX (`drawnIn`).
 */
const declarationsOf = ({ source, drawn }: { readonly source: string; readonly drawn: ReadonlyArray<string> }) => {
  /** Whether a capitalised function is a component: at the top of the module, drawing JSX, or drawn in the file. */
  const isComponent = ({ fn, name, top }: { readonly fn: Node; readonly name: string; readonly top: boolean }) =>
    top || drawsJsx(fn) || A.contains(drawn, name)

  /** What a type node is, as a component's props. */
  const propsOfType = (type: Node): PropsType => {
    const written = Str.slice(type.start, type.end)(source)
    return type.type === "TSTypeReference"
      ? PropsType.cases.Named.make({
          name: O.match(child(type, "typeName"), { onNone: () => "", onSome: typeNameOf }),
          written
        })
      : type.type === "TSTypeLiteral"
        ? PropsType.cases.Inline.make({ written })
        : PropsType.cases.Other.make({ written })
  }

  /** A function's first parameter's type node, or, for `forwardRef<Ref, Props>`, its second type argument when it has none. */
  const propsNodeOf = ({ fn, call }: { readonly fn: Node; readonly call: O.Option<Node> }): O.Option<Node> => {
    const written = O.flatMap(A.head(nodes(fn["params"])), annotationOf)
    const fromRef = call.pipe(
      O.filter((made) => O.contains(wrapperOf(made), "forwardRef")),
      O.flatMap((made) => O.flatMap(child(made, "typeArguments"), (args) => A.get(nodes(args["params"]), 1)))
    )
    return O.orElse(written, () => fromRef)
  }

  /** A function's first parameter's type, as written (`propsNodeOf`). */
  const propsOf = (input: { readonly fn: Node; readonly call: O.Option<Node> }): PropsType =>
    O.match(propsNodeOf(input), {
      onNone: () => PropsType.cases.None.make({}),
      onSome: propsOfType
    })

  /** The component a `const`'s declarator binds, if it binds one. */
  const fromDeclarator = ({
    declarator,
    inline,
    top
  }: {
    readonly declarator: Node
    readonly inline: ReadonlyArray<ComponentExport>
    readonly top: boolean
  }): O.Option<Declared> => {
    const name = idOf(declarator)
    const init = O.flatMap(child(declarator, "init"), (value) => O.liftPredicate(bare(value), isNode))
    if (!CapitalName.is(name) || O.isNone(init)) return O.none()
    const value = init.value
    if (isFunction(value))
      return isComponent({ fn: value, name, top })
        ? O.some({
            name,
            declared: ComponentDeclared.Enum.Const,
            start: declarator.start,
            props: propsOf({ fn: value, call: O.none() }),
            propsNode: propsNodeOf({ fn: value, call: O.none() }),
            fn: O.some(value),
            inline
          })
        : O.none()
    const wrapped =
      value.type === "CallExpression"
        ? O.flatMap(wrapperOf(value), (wrapper) =>
            A.head(nodes(value["arguments"])).pipe(
              O.filter((fn) => isFunction(fn) && isComponent({ fn, name, top })),
              O.map((fn): Declared => ({
                name,
                declared: wrapper,
                start: declarator.start,
                props: propsOf({ fn, call: O.some(value) }),
                propsNode: propsNodeOf({ fn, call: O.some(value) }),
                fn: O.some(fn),
                inline
              }))
            )
          )
        : O.none()
    // Any other value is a component only where the file draws it: `lazyScreen(…)`, `React.lazy(…)`, an alias.
    return O.orElse(wrapped, () =>
      A.contains(drawn, name)
        ? O.some<Declared>({
            name,
            declared: ComponentDeclared.Enum.Value,
            start: declarator.start,
            props: PropsType.cases.None.make({}),
            propsNode: O.none(),
            fn: O.none(),
            inline
          })
        : O.none()
    )
  }

  /**
   * The components one statement declares, with how the statement exports them: `top` when it is a statement of the
   * module's body, where every capitalised function is one.
   */
  return (top: boolean) =>
    (statement: Node): ReadonlyArray<Declared> => {
      const declared = declarationOf(statement)
      if (O.isNone(declared)) return []
      const declaration = declared.value
      const inline = (name: string): ReadonlyArray<ComponentExport> =>
        statement.type === "ExportNamedDeclaration"
          ? [ComponentExport.cases.Named.make({ as: name })]
          : statement.type === "ExportDefaultDeclaration"
            ? [ComponentExport.cases.Default.make({})]
            : []
      const unnamed = unnamedComponent({ statement, declaration })
      if (O.isSome(unnamed))
        return [
          {
            name: "",
            declared: ComponentDeclared.Enum.Function,
            start: unnamed.value.start,
            props: propsOf({ fn: unnamed.value, call: O.none() }),
            propsNode: propsNodeOf({ fn: unnamed.value, call: O.none() }),
            fn: O.some(unnamed.value),
            inline: [ComponentExport.cases.Default.make({})]
          }
        ]
      if (declaration.type === "FunctionDeclaration") {
        const name = idOf(declaration)
        return CapitalName.is(name) && isComponent({ fn: declaration, name, top })
          ? [
              {
                name,
                declared: ComponentDeclared.Enum.Function,
                start: declaration.start,
                props: propsOf({ fn: declaration, call: O.none() }),
                propsNode: propsNodeOf({ fn: declaration, call: O.none() }),
                fn: O.some(declaration),
                inline: inline(name)
              }
            ]
          : []
      }
      if (isConstDeclaration(declaration))
        return A.filterMap(
          nodes(declaration["declarations"]),
          Filter.fromPredicateOption((declarator) =>
            fromDeclarator({ declarator, inline: inline(idOf(declarator)), top })
          )
        )
      return []
    }
}

/**
 * A default export with no name (`export default function (…)`, `export default (…) => …`) that draws JSX: a component
 * found under the empty name, so a law can ask for one rather than pass it unread.
 */
const unnamedComponent = ({
  statement,
  declaration
}: {
  readonly statement: Node
  readonly declaration: Node
}): O.Option<Node> => {
  const unnamed = bare(declaration)
  return statement.type === "ExportDefaultDeclaration" &&
    isNode(unnamed) &&
    isFunction(unnamed) &&
    Str.isEmpty(idOf(unnamed)) &&
    drawsJsx(unnamed)
    ? O.some(unnamed)
    : O.none()
}

/** Whether a declaration is a `const` one. */
const isConstDeclaration = (declaration: Node): boolean =>
  declaration.type === "VariableDeclaration" && declaration["kind"] === "const"

/** Found components in the order they are declared. */
const byStart: Order.Order<Declared> = Order.mapInput(Order.Number, (found: Declared) => found.start)

/**
 * A component, with what the tree it was read in holds of it: its first parameter's type node (none when it has no
 * type), the function it is (none for a value the file draws), and the statement that declares it (at the top of the
 * module, the module's own statement, an export included).
 *
 * @category models
 */
export interface UiComponentWithProps {
  readonly component: UiComponent
  readonly propsNode: O.Option<Node>
  readonly fn: O.Option<Node>
  readonly statement: Node
}

/** The components one statement declares, each with that statement. */
const withStatement =
  (declare: (statement: Node) => ReadonlyArray<Declared>) =>
  (statement: Node): ReadonlyArray<Declared & { readonly statement: Node }> =>
    A.map(declare(statement), (found) => ({ ...found, statement }))

/**
 * Every component a module's tree declares, as `uiComponentsOf` gives them, each with its first parameter's type node,
 * for a law that reads the members of that type (event-props).
 *
 * **Example** (Keeping the type node for inline props)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { parsedAs } from "./tryCode.ts"
 * import { uiComponentsWithPropsOf } from "./uiComponentsCode.ts"
 *
 * const file = "sample.tsx"
 * const source = "function Panel(props: { a: string }) { return <div /> }"
 * const parsed = parsedAs({ file, source })
 * const program = O.getOrThrow(parsed.program)
 * const items = uiComponentsWithPropsOf({ program, source })
 * A.map(items, (item) => [item.component.name, O.map(item.propsNode, (node) => node.type)]) // => [["Panel", O.some("TSTypeLiteral")]]
 * ```
 *
 * @category getters
 */
export const uiComponentsWithPropsOf = ({
  program,
  source,
  depth = ComponentDepth.Enum.Top
}: {
  readonly program: Node
  readonly source: string
  readonly depth?: ComponentDepth
}): ReadonlyArray<UiComponentWithProps> => {
  const body = nodes(program["body"])
  const lineAt = linesOf(source)
  const exportsOf = exportsIn(body)
  const declared = declarationsOf({ source, drawn: drawnIn(program) })
  const top = A.map(A.flatMap(body, withStatement(declared(true))), (found) => ({
    ...found,
    inline: A.appendAll(found.inline, exportsOf(found.name))
  }))
  const topStarts = A.map(
    A.filterMap(body, Filter.fromPredicateOption(declarationOf)),
    (declaration) => declaration.start
  )
  const inner = ComponentDepth.is.Any(depth)
    ? A.flatMap(
        A.filter(
          nodesOf(program),
          (node) =>
            (node.type === "FunctionDeclaration" || node.type === "VariableDeclaration") &&
            !A.contains(topStarts, node.start)
        ),
        withStatement(declared(false))
      )
    : A.empty<Declared & { readonly statement: Node }>()
  return A.map(A.sort(A.appendAll(top, inner), byStart), (found) => ({
    component: UiComponent.make({
      name: found.name,
      declared: found.declared,
      exports: found.inline,
      line: lineAt(found.start),
      props: found.props
    }),
    propsNode: found.propsNode,
    fn: found.fn,
    statement: found.statement
  }))
}

/**
 * Every component a module's tree declares, in the order they are declared: at the top of the module (`depth: "Top"`,
 * the default), or at any depth (`"Any"`), a component declared inside a function then included, with no export.
 *
 * **Example** (Reading the name and line of an exported component)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { parsedAs } from "./tryCode.ts"
 * import { uiComponentsOf } from "./uiComponentsCode.ts"
 *
 * const file = "sample.tsx"
 * const source = "export function Panel(props: PanelProps) { return <div /> }"
 * const parsed = parsedAs({ file, source })
 * const program = O.getOrThrow(parsed.program)
 * A.map(uiComponentsOf({ program, source }), (item) => [item.name, item.line]) // => [["Panel", 1]]
 * ```
 *
 * @category getters
 */
export const uiComponentsOf = (input: {
  readonly program: Node
  readonly source: string
  readonly depth?: ComponentDepth
}): ReadonlyArray<UiComponent> => A.map(uiComponentsWithPropsOf(input), (found) => found.component)

/**
 * Every component a `.tsx` file declares, or where and why it was not read: one the scan before parsing refuses or
 * the parser cannot read is never passed as a file with no component.
 *
 * **Example** (Listing the main component and its loading skeleton)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as A from "effect/Array"
 * import { uiComponentsIn } from "./uiComponentsCode.ts"
 *
 * const source = "export function Panel() { return <p /> }\nexport function PanelSkeleton() { return <i /> }"
 * const items = Result.getOrThrow(uiComponentsIn({ file: "Panel.component.tsx", source }))
 * A.map(items, (item) => item.name) // => ["Panel", "PanelSkeleton"]
 * ```
 *
 * @category getters
 */
export const uiComponentsIn = ({
  file,
  source,
  depth = ComponentDepth.Enum.Top
}: {
  readonly file: string
  readonly source: string
  readonly depth?: ComponentDepth
}): Result.Result<ReadonlyArray<UiComponent>, Stopped> =>
  Result.map(readParsed({ file, source }), (parsed) =>
    O.match(parsed.program, {
      onNone: () => A.empty<UiComponent>(),
      onSome: (program) => uiComponentsOf({ program, source, depth })
    })
  )
