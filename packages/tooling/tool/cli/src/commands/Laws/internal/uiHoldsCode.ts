/**
 * What `laws block-files`' rule `holds` reads in one UI file (goals/ui-grammar, step 6): the values its top level
 * exports, each told by its syntax alone, held to what its kind's row of the registry says the file holds
 * (`Kind.uiHolds`, `Kinds.schema.ts`). The one thing a reader must not break: only what the one file's syntax tree
 * says is read. No import is resolved and no type is asked for, so where the syntax cannot tell what an export is, the
 * export passes, never refused on a guess.
 *
 * **Details**
 *
 * Each exported value is one of these, the first that holds:
 *
 * - `Error`: a class whose superclass is made by a `TaggedError` (`S.TaggedError<X>()("X", {})`). It passes in every
 *   kind: a tagged error of a UI package sits beside the code that fails with it (Benjamin, 2026-11-30,
 *   explorations/module-taxonomy, "a UI tagged error sits beside the code that fails with it").
 * - `HandedOn`: a value re-exported from another module (`export { a } from`, `export * from`, `export * as n from`, or
 *   an imported name exported again), judged by the kind in the import specifier. A re-export passes if the
 *   specifier names the same kind or omits the kind. A different kind is refused. The `state` rule handles
 *   re-exports from web state files.
 * - `Component`: in a `.tsx`, a component the one finder finds at the top of the module (`uiComponentsCode.ts`).
 * - `Hook`: a name that starts `use` and a capital (`useContentWidth`), whatever makes it.
 * - `Context`: a React context, as far as the syntax tells one in a file that also exports a hook: a call of
 *   `createContext` (`React.createContext(…)` too), or a name that is no hook destructured from a call beside a hook
 *   (`const { fieldContext, useFieldContext } = createFormHookContexts()`). In a file that exports no hook it is a
 *   `Value`.
 * - `Function`: a function declaration, an arrow or a function expression, or a call of `dual`, `flow`, `Effect.fn` or
 *   `Effect.fnUntraced` (`Effect.fn("x")(…)` too). One whose body draws JSX is `Jsx`.
 * - `Schema`: a call or a member of a namespace imported from `effect/Schema` whose name is a schema's (a capital, or
 *   `suspend`: `S.Struct(…)`, `S.String`, and `.pipe(…)` or `.annotate(…)` on one), a named import of such a maker, or
 *   `LiteralKit(…)` of `@beep/schema/LiteralKit`; and a class whose superclass is one (`S.Class`, `S.Opaque`).
 * - `Jsx`: any other value with JSX in it.
 * - `Constant`: a literal, a template, an object or an array of them, or arithmetic over them (`5 * 60_000`), read
 *   through `as const` and `satisfies`. An object or an array holding a name, a call or a function is not one.
 * - `Value`: anything else (a name, another call, `new`, a destructured name): the syntax cannot tell what it is.
 *
 * A type is not read (`export type`, an interface, a type alias, a namespace, `export { type A }`, an ambient
 * `export declare`, a name bound only by `import type`): a type may be exported from any file. A name ending `Words` or
 * `Sentence` is the words law's (`wordsCode.ts`) and is not read here.
 *
 * What each row refuses (`refusedIn`), and what the syntax half cannot tell, which passes and is left to review or to
 * the typed half of a later pull request:
 *
 * - `Components` (`.screen.tsx`, `.component.tsx`): every export that is not a component. A capitalised `Value` or
 *   `Jsx` (an opaque call such as `memo`-like wrappers the finder does not know, an alias, a flat compound built with
 *   `Object.assign`) may be one and passes. A component or a hook is known by its local name, whatever name it is
 *   exported under. Which
 *   components a file declares and their names are component-names', and their props props-types'.
 * - `Atoms`: a component, a hook, a constant, a schema, JSX. Whether a function or a call answers an atom needs the type-checker.
 * - `Runtime`: a hook, JSX, a component (2026-11-30, "a module's runtime file holds free-named registry functions"),
 *   a literal constant and a schema (2026-11-30, "a runtime file refuses a literal constant and a schema").
 *   Whether a function works through the registry needs the type-checker. A slice's root runtime file
 *   (`src/<Context>.runtime.ts`) exports `<Context>Client` and `<context>Api` (`holdsIn`, `BlockFiles.check.ts`).
 * - `Shape` (a UI `.value.ts`): a hook, JSX, a component; and the file exports its stem (`Unexported`). Whether a
 *   second exported schema is "a shape another file imports" needs every other file, and passes.
 * - `Functions` (`.rules.ts`): a constant, a schema, a hook, JSX. Whether a function asks for no service, and whether a
 *   call makes a function, need the type-checker.
 * - `Constants` (`.data.ts`): a function, a schema, a hook, JSX (2026-11-30, "a table's cells are named components a
 *   data file names": a data file names a component and never draws one). A function inside a table (a column's
 *   accessor) is not read.
 * - `Browser`: a constant, a schema, a hook, JSX. Whether a function answers an Option or an Effect needs the
 *   type-checker.
 * - `Hooks` (`.hook.ts`): every export that is neither a hook (`use<X>` by its own name, a default export too) nor a
 *   React context its hooks read (explorations/module-taxonomy, 2026-11-30, "a hook file also holds the React contexts
 *   its hooks read"). What passes as a context is what the syntax tells (`Context` above): whether its hooks read it
 *   needs the type-checker, and passes. Every other row reads a `Context` as the `Value` it is to them.
 * - `Form`: a hook, JSX, a component. "One form" is decision 37's parity test's, not this rule's.
 * - `Entry` (`.main.ts`): every export.
 * - `Machine` (a web `.state.ts`): nothing here; rule `state` reads it.
 *
 * Every row refuses a value handed on from a file of another kind.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../../internal/identity.ts"
import { SpecifierKind, UiHolds } from "../Kinds.schema.ts"
import { boundBy } from "./atomNamesCode.ts"
import type { Stopped } from "./budget.ts"
import { unreadable } from "./budget.ts"
import { bare } from "./idiomsCode.ts"
import { linesOf } from "./lines.ts"
import { nodesOf } from "./shapesCode.ts"
import type { Node } from "./tryCode.ts"
import { child, isNode, nameOf, nodes, parsedAs, syntaxNodeTypes } from "./tryCode.ts"
import { CapitalName, ComponentExport, uiComponentsOf } from "./uiComponentsCode.ts"

/**
 * What one exported value of a UI file is, by its syntax
 *
 * **Details**
 *
 * What one exported value of a UI file is, as its syntax tells it: see the module's header.
 *
 * @category models
 */
export const ExportForm = LiteralKit([
  "Error",
  "HandedOn",
  "Component",
  "Hook",
  "Context",
  "Function",
  "Schema",
  "Jsx",
  "Constant",
  "Value"
]).pipe($I.annotate("ExportForm", { description: "What one exported value of a UI file is, by its syntax" }))

export type ExportForm = typeof ExportForm.Type

export declare namespace ExportForm {
  /**
   * The encoded value of `ExportForm`, written out.
   *
   * @category models
   */
  export type Encoded =
    | "Error"
    | "HandedOn"
    | "Component"
    | "Hook"
    | "Context"
    | "Function"
    | "Schema"
    | "Jsx"
    | "Constant"
    | "Value"
}

/**
 * What an exported value of a UI file is by its own syntax
 *
 * **Details**
 *
 * The forms an export has by its own syntax: every form but a hand-on, which is read where it is declared.
 *
 * @category models
 */
export const OwnForm = ExportForm.omit(["HandedOn"]).pipe(
  $I.annotate("OwnForm", { description: "What an exported value of a UI file is by its own syntax" }),
  withStatics((schema) => ({
    homesOf: schema.match({
      Function: () => ["rules"],
      Constant: () => ["data"],
      Schema: () => ["value", "schema"],
      Hook: () => ["hook"],
      Context: () => ["hook"],
      Jsx: () => ["component"],
      Component: () => ["component"],
      Error: () => [],
      Value: () => []
    })
  }))
)

export type OwnForm = typeof OwnForm.Type

export declare namespace OwnForm {
  /**
   * The encoded value of `OwnForm`, written out.
   *
   * @category models
   */
  export type Encoded = Exclude<ExportForm.Encoded, "HandedOn">
}

/** The forms a name cannot change: an error and a component the finder found are what they are. */
const SettledForm = OwnForm.pick(["Error", "Component"])

/** What a hook file exports: hooks, and the contexts they read. */
const HookForm = ExportForm.pick(["Hook", "Context"])

/** A value or JSX a screen or component file exports, which may be a component the syntax does not show. */
const UnseenComponentForm = ExportForm.pick(["Value", "Jsx"])

/**
 * One value a UI file exports, and what it is
 *
 * **Details**
 *
 * One value a UI file exports: the name it leaves under (`default` for the default export, `*` for `export * from`),
 * its line, and what it is: a value the file declares (`Own`, with what its syntax tells it is), or one it hands on
 * from another module (`HandedOn`, with the specifier it comes from, which only a hand-on has).
 *
 * @category models
 */
export const UiExport = S.TaggedUnion({
  Own: {
    name: S.String.pipe(S.annotateKey({ description: "The name it is exported under" })),
    line: S.Int.pipe(S.annotateKey({ description: "The line it is declared or exported on, from one" })),
    form: OwnForm.pipe(S.annotateKey({ description: "What it is, as its syntax tells it" }))
  },
  HandedOn: {
    name: S.String.pipe(S.annotateKey({ description: "The name it is exported under" })),
    line: S.Int.pipe(S.annotateKey({ description: "The line it is exported on, from one" })),
    from: S.String.pipe(S.annotateKey({ description: "The specifier it is handed on from, as written" }))
  }
}).pipe($I.annotate("UiExport", { description: "One value a UI file exports, and what it is" }))

export type UiExport = typeof UiExport.Type

export declare namespace UiExport {
  /**
   * Narrows `UiExport` to records whose `_tag` is `"Own"`.
   *
   * @category models
   */
  export type Own = Extract<UiExport, { readonly _tag: "Own" }>
  /**
   * The wire representation of the `Own` case of `UiExport` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Own {
    /**
     * The `Own` case of `UiExport` in its serialized form, with `name`, `line`, `form`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Own"
      readonly name: string
      readonly line: number
      readonly form: OwnForm.Encoded
    }
  }
  /**
   * Narrows `UiExport` to records whose `_tag` is `"HandedOn"`.
   *
   * @category models
   */
  export type HandedOn = Extract<UiExport, { readonly _tag: "HandedOn" }>
  /**
   * The wire representation of the `HandedOn` case of `UiExport` is available as `Encoded`.
   *
   * @category models
   */
  export namespace HandedOn {
    /**
     * The `HandedOn` case of `UiExport` in its serialized form, with `name`, `line`, `from`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "HandedOn"
      readonly name: string
      readonly line: number
      readonly from: string
    }
  }
  /**
   * The encoded form accepted by the `UiExport` schema.
   *
   * @category models
   */
  export type Encoded = Own.Encoded | HandedOn.Encoded
}

/**
 * Whether an export is handed on from another module.
 *
 * @category predicates
 */
export const isHandedOn = UiExport.guards.HandedOn

/** How a value is read: through `as`, `satisfies`, `!`, brackets and type arguments (`S.TaggedError<X>`). */
const unwrapped = (node: unknown): unknown => {
  const inner = bare(node)
  return isNode(inner) && inner.type === "TSInstantiationExpression" ? unwrapped(inner["expression"]) : inner
}

/** A node's own name when it is an identifier, or "" otherwise. */
const identifierOf = (node: unknown): string =>
  isNode(node) && node.type === syntaxNodeTypes.Identifier ? nameOf(node) : ""

/** A member's property name, when it is `object.property` written with a dot. */
const propertyOf = (node: unknown): O.Option<string> =>
  isNode(node) && node.type === "MemberExpression" && node["computed"] !== true
    ? O.map(child(node, "property"), nameOf)
    : O.none()

/** A module specifier's text, or "" when the statement names none. */
const sourceOf = (statement: Node): string =>
  O.match(child(statement, "source"), {
    onNone: () => "",
    onSome: (source) => (P.isString(source["value"]) ? source["value"] : "")
  })

/** A name a specifier gives or reads: an identifier's, or a string literal's (`export { a as "b" }`). */
const specifierName = (node: O.Option<Node>): string =>
  O.match(node, {
    onNone: () => "",
    onSome: (named) =>
      named.type === syntaxNodeTypes.Literal && P.isString(named["value"]) ? named["value"] : nameOf(named)
  })

/** The modules whose capitalised members make a schema, and the one maker of a literal list. */
const schemaModule = "effect/Schema"
const literalKitModule = "@beep/schema/LiteralKit"

/**
 * The names a file's imports give: each local with the module it comes from and whether it is a type's alone, as one
 * export picked by its name, the module's default, or the whole module under a name.
 */
type Imported = Data.TaggedEnum<{
  readonly Named: {
    readonly local: string
    readonly from: string
    readonly typeOnly: boolean
    readonly imported: string
  }
  readonly Default: { readonly local: string; readonly from: string; readonly typeOnly: boolean }
  readonly Namespace: { readonly local: string; readonly from: string; readonly typeOnly: boolean }
}>
const Imported = Data.taggedEnum<Imported>()

/** What one import declaration binds. */
const importsOf = (statement: Node): ReadonlyArray<Imported> => {
  const from = sourceOf(statement)
  return A.map(nodes(statement["specifiers"]), (specifier): Imported => {
    const bound = {
      local: specifierName(child(specifier, "local")),
      from,
      typeOnly: statement["importKind"] === "type" || specifier["importKind"] === "type"
    }
    if (specifier.type === "ImportSpecifier") {
      return Imported.Named({ ...bound, imported: specifierName(child(specifier, "imported")) })
    }
    return specifier.type === "ImportDefaultSpecifier" ? Imported.Default(bound) : Imported.Namespace(bound)
  })
}

/** Whether a member's name is a schema's: a capital (`Struct`, `String`, `Class`), or `suspend`. */
const isSchemaWord = (word: string): boolean => CapitalName.is(word) || word === "suspend"

/** A hook's name: `use` and a capital letter. */
const HookName = S.String.check(S.isPattern(/^use[A-Z]/)).pipe(
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** The names a file reads schemas through: its namespaces of `effect/Schema`, and its named makers. */
interface SchemaNames {
  readonly namespaces: ReadonlyArray<string>
  readonly makers: ReadonlyArray<string>
}

const schemaNamesOf = (imported: ReadonlyArray<Imported>): SchemaNames => {
  const values = A.filter(imported, (one) => !one.typeOnly)
  return {
    namespaces: A.map(
      A.filter(values, (one) => one.from === schemaModule && Imported.$is("Namespace")(one)),
      (one) => one.local
    ),
    makers: A.map(
      A.filter(
        values,
        (one) =>
          Imported.$is("Named")(one) &&
          ((one.from === schemaModule && isSchemaWord(one.imported)) ||
            (one.from === literalKitModule && one.imported === "LiteralKit"))
      ),
      (one) => one.local
    )
  }
}

/** The methods that keep a schema a schema: `.pipe(…)` and `.annotate(…)` on one. */
const schemaKeeping: ReadonlyArray<string> = ["pipe", "annotate", "annotations"]

/** Whether a value is a schema, as its syntax tells it (see the header). */
const isSchema: {
  (names: SchemaNames): (node: unknown) => boolean
  (node: unknown, names: SchemaNames): boolean
} = dual(2, (node: unknown, names: SchemaNames): boolean => {
  const value = unwrapped(node)
  if (!isNode(value)) return false
  if (value.type === "MemberExpression") return schemaMember({ member: value, names })
  if (value.type !== "CallExpression") return false
  return schemaCall({ callee: unwrapped(value["callee"]), names })
})

/** A schema word of a namespace the file imports a schema module under: `S.String`. */
const schemaMember = ({ member, names }: { readonly member: unknown; readonly names: SchemaNames }): boolean =>
  O.exists(propertyOf(member), isSchemaWord) &&
  isNode(member) &&
  A.contains(names.namespaces, identifierOf(unwrapped(member["object"])))

/** A call that makes a schema: a maker, a namespace's schema word, a method that keeps a schema, or a curried one. */
const schemaCall = ({ callee, names }: { readonly callee: unknown; readonly names: SchemaNames }): boolean => {
  if (A.contains(names.makers, identifierOf(callee))) return true
  if (schemaMember({ member: callee, names })) return true
  if (isNode(callee) && O.exists(propertyOf(callee), (word) => A.contains(schemaKeeping, word)))
    return isSchema(callee["object"], names)
  return isNode(callee) && callee.type === "CallExpression" && isSchema(callee, names)
}

/** Whether a class's superclass is made by a `TaggedError` (`S.TaggedError<X>()("X", {})`, `Data.TaggedError("X")`). */
const isTaggedError = (superClass: unknown): boolean => {
  const value = unwrapped(superClass)
  if (!isNode(value)) return false
  if (value.type === "CallExpression") return isTaggedError(value["callee"])
  return (
    identifierOf(value) === "TaggedError" || O.exists(propertyOf(value), (word) => Str.startsWith("TaggedError")(word))
  )
}

/** The makers of a function: `dual(…)`, `flow(…)`, `X.fn(…)`, `X.fnUntraced(…)`, and `X.fn("name")(…)`. */
const makesFunction = (call: Node): boolean => {
  const callee = unwrapped(call["callee"])
  if (A.contains(["dual", "flow"], identifierOf(callee))) return true
  if (O.exists(propertyOf(callee), (word) => word === "fn" || word === "fnUntraced")) return true
  return isNode(callee) && callee.type === "CallExpression" && makesFunction(callee)
}

/** Whether a call makes a React context: `createContext(…)`, or `React.createContext(…)`. */
const makesContext = (call: Node): boolean => {
  const callee = unwrapped(call["callee"])
  return identifierOf(callee) === "createContext" || O.contains(propertyOf(callee), "createContext")
}

/** Whether a node draws JSX anywhere in it. */
const drawsJsx = (node: Node): boolean =>
  A.some(nodesOf(node), (one) => one.type === "JSXElement" || one.type === "JSXFragment")

/** Whether a value is a literal constant: see the header. */
const isConstant = (node: unknown): boolean => {
  const value = unwrapped(node)
  if (!isNode(value)) return false
  if (value.type === syntaxNodeTypes.Literal) return true
  return Match.value(value.type).pipe(
    Match.when("TemplateLiteral", () => A.every(nodes(value["expressions"]), isConstant)),
    Match.when(
      "ArrayExpression",
      () =>
        A.every(nodes(value["elements"]), isConstant) &&
        nodes(value["elements"]).length === (A.isArray(value["elements"]) ? value["elements"].length : -1)
    ),
    Match.when("ObjectExpression", () =>
      A.every(
        nodes(value["properties"]),
        (property) =>
          property.type === syntaxNodeTypes.Property &&
          property["computed"] !== true &&
          property["method"] !== true &&
          property["kind"] === "init" &&
          isConstant(property["value"])
      )
    ),
    Match.when("UnaryExpression", () => isConstant(value["argument"])),
    Match.when("BinaryExpression", () => isConstant(value["left"]) && isConstant(value["right"])),
    Match.orElse(() => false)
  )
}

const isFunctionNode = (node: Node): boolean =>
  node.type === "ArrowFunctionExpression" || node.type === "FunctionExpression" || node.type === "FunctionDeclaration"

/** A value as the rules of its form read it, with the names the file gives schema modules. */
interface FormRead {
  readonly value: Node
  readonly names: SchemaNames
}

/** The form a rule finds, when it finds one. */
const formWhen = ({ found, form }: { readonly found: boolean; readonly form: OwnForm }): O.Option<OwnForm> =>
  found ? O.some(form) : O.none()

/** A class is an error, a schema or a value by what it extends. */
const classForm = ({ value, names }: FormRead): OwnForm =>
  isTaggedError(value["superClass"]) ? "Error" : isSchema(value["superClass"], names) ? "Schema" : "Value"

/** The forms a value is read as, in the order they are tried. */
const formRules: ReadonlyArray<(read: FormRead) => O.Option<OwnForm>> = [
  ({ value }) => (isFunctionNode(value) ? O.some<OwnForm>(drawsJsx(value) ? "Jsx" : "Function") : O.none()),
  (read) =>
    read.value.type === "ClassDeclaration" || read.value.type === "ClassExpression"
      ? O.some(classForm(read))
      : O.none(),
  ({ value }) => formWhen({ found: value.type === "CallExpression" && makesFunction(value), form: "Function" }),
  ({ value }) => formWhen({ found: value.type === "CallExpression" && makesContext(value), form: "Context" }),
  ({ value, names }) => formWhen({ found: isSchema(value, names), form: "Schema" }),
  ({ value }) => formWhen({ found: drawsJsx(value), form: "Jsx" })
]

/** What a value is, as its syntax tells it, when it is no component, hook, error or hand-on. */
const formOfValue: {
  (names: SchemaNames): (node: unknown) => OwnForm
  (node: unknown, names: SchemaNames): OwnForm
} = dual(2, (node: unknown, names: SchemaNames): OwnForm => {
  const value = unwrapped(node)
  if (!isNode(value)) return "Value"
  for (const rule of formRules) {
    const form = rule({ value, names })
    if (O.isSome(form)) return form.value
  }
  return isConstant(value) ? "Constant" : "Value"
})

/** One name a top-level statement declares: where, and what it is; `type` when it declares a type alone. */
interface Local {
  readonly name: string
  readonly start: number
  readonly form: OwnForm
  readonly type: boolean
}

/** The kinds of declaration that declare a type only, which are not read. */
const typeDeclarations: ReadonlyArray<string> = [
  "TSTypeAliasDeclaration",
  "TSInterfaceDeclaration",
  "TSModuleDeclaration"
]

/** The names one top-level declaration binds, each with what it is. */
const localsOf: {
  (names: SchemaNames): (declaration: Node) => ReadonlyArray<Local>
  (declaration: Node, names: SchemaNames): ReadonlyArray<Local>
} = dual(2, (declaration: Node, names: SchemaNames): ReadonlyArray<Local> => {
  const type = A.contains(typeDeclarations, declaration.type) || declaration["declare"] === true
  if (declaration.type === "VariableDeclaration")
    return A.flatMap(nodes(declaration["declarations"]), (declarator) =>
      O.match(child(declarator, "id"), {
        onNone: () => [],
        onSome: (id) => {
          const bound = boundBy(id)
          // A destructuring's names are parts of a value, which the syntax cannot tell; but one destructured from a
          // call beside a hook is a context those hooks read (`createFormHookContexts()`).
          const init = unwrapped(declarator["init"])
          const besideHook =
            id.type !== syntaxNodeTypes.Identifier &&
            isNode(init) &&
            init.type === "CallExpression" &&
            A.some(bound, (one) => HookName.is(nameOf(one)))
          return A.map(bound, (one) => ({
            name: nameOf(one),
            start: one.start,
            form:
              id.type === syntaxNodeTypes.Identifier
                ? formOfValue(declarator["init"], names)
                : besideHook
                  ? "Context"
                  : "Value",
            type
          }))
        }
      })
    )
  return O.match(child(declaration, "id"), {
    onNone: () => [],
    onSome: (id) => [{ name: nameOf(id), start: id.start, form: formOfValue(declaration, names), type }]
  })
})

/** The declaration a top-level statement holds: an export's declaration, or the statement itself. */
const declarationOf = (statement: Node): O.Option<Node> =>
  statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration"
    ? child(statement, "declaration")
    : O.some(statement)

const unknownValue: OwnForm = "Value"

const byLine: Order.Order<UiExport> = Order.mapInput(Order.Number, (found: UiExport) => found.line)

/**
 * Every value a UI file's tree exports, in the order of their lines, each with what its syntax tells it is. `file`
 * says whether components are read: only a `.tsx` declares one.
 *
 * **Example** (Locating an exported constant in a rules module)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { parsedAs } from "./tryCode.ts"
 * import { uiExportsOf } from "./uiHoldsCode.ts"
 *
 * const file = "sample.ts"
 * const source = "export const limit = 3"
 * const parsed = parsedAs({ file, source })
 * const program = O.getOrThrow(parsed.program)
 * A.map(uiExportsOf({ file, program, source }), (item) => [item.name, item.line]) // => [["limit", 1]]
 * ```
 *
 * @category getters
 */
export const uiExportsOf = ({
  file,
  program,
  source
}: {
  readonly file: string
  readonly program: Node
  readonly source: string
}): ReadonlyArray<UiExport> => {
  const body = nodes(program["body"])
  const lineAt = linesOf(source)
  const imported = A.flatMap(
    A.filter(body, (statement) => statement.type === "ImportDeclaration"),
    importsOf
  )
  const names = schemaNamesOf(imported)
  const locals = A.flatMap(body, (statement) =>
    statement.type === "ImportDeclaration" ||
    statement.type === "ExportAllDeclaration" ||
    (statement.type === "ExportNamedDeclaration" && isNode(statement["source"]))
      ? []
      : O.match(declarationOf(statement), { onNone: () => [], onSome: localsOf(names) })
  )
  const components = Str.endsWith(".tsx")(file) ? uiComponentsOf({ program, source }) : []
  const componentNames = A.map(components, (one) => one.name)
  const defaultIsComponent = A.some(components, (one) => A.some(one.exports, ComponentExport.guards.Default))

  /**
   * What a local is by its own name, whatever name it leaves under (`export { Row as RowLine }`, `export { useItems as
   * default }`, `export default function useItems`): a component the finder found, a hook by its name, or `form`.
   */
  const ownForm: {
    (form: OwnForm): (local: string) => OwnForm
    (local: string, form: OwnForm): OwnForm
  } = dual(2, (local: string, form: OwnForm): OwnForm =>
    SettledForm.is(form) ? form : A.contains(componentNames, local) ? "Component" : HookName.is(local) ? "Hook" : form
  )

  /** A value this module declares, exported under `name` at `start`, as `form` says. */
  const own = ({ name, start, form }: { readonly name: string; readonly start: number; readonly form: OwnForm }) =>
    UiExport.cases.Own.make({ name, line: lineAt(start), form })

  /** A value handed on from `from`, exported under `name` at `start`. */
  const handed = ({ name, start, from }: { readonly name: string; readonly start: number; readonly from: string }) =>
    UiExport.cases.HandedOn.make({ name, line: lineAt(start), from })

  /** What a name of this module is when it is exported: a hand-on of an import, a local, or a value it cannot tell. */
  const resolved: {
    (start: number, name: string): (local: string) => ReadonlyArray<UiExport>
    (local: string, start: number, name: string): ReadonlyArray<UiExport>
  } = dual(3, (local: string, start: number, name: string): ReadonlyArray<UiExport> =>
    O.match(
      A.findFirst(imported, (one) => one.local === local),
      {
        onSome: (one) => (one.typeOnly ? [] : [handed({ name, start, from: one.from })]),
        onNone: () =>
          O.match(
            A.findFirst(locals, (one) => one.name === local),
            {
              onSome: (one) => (one.type ? [] : [own({ name, start, form: ownForm(local, one.form) })]),
              onNone: () => [own({ name, start, form: ownForm(local, unknownValue) })]
            }
          )
      }
    )
  )

  const exportsOf = (statement: Node): ReadonlyArray<UiExport> => {
    const typeOnly = statement["exportKind"] === "type"
    if (statement.type === "ExportAllDeclaration")
      return typeOnly
        ? []
        : [
            handed({
              name: O.match(child(statement, "exported"), {
                onNone: () => "*",
                onSome: (named) => specifierName(O.some(named))
              }),
              start: statement.start,
              from: sourceOf(statement)
            })
          ]
    if (statement.type === "ExportDefaultDeclaration")
      return O.match(child(statement, "declaration"), {
        onNone: () => [],
        onSome: (declaration) => {
          const value = unwrapped(declaration)
          if (!isNode(value)) return []
          if (defaultIsComponent) return [own({ name: "default", start: value.start, form: "Component" })]
          if (value.type === syntaxNodeTypes.Identifier) return resolved(nameOf(value), value.start, "default")
          return [
            own({
              name: "default",
              start: value.start,
              form: child(value, "id").pipe(
                O.match({ onNone: () => "", onSome: nameOf }),
                ownForm(formOfValue(value, names))
              )
            })
          ]
        }
      })
    if (statement.type !== "ExportNamedDeclaration" || typeOnly) return []
    if (isNode(statement["source"]))
      return A.flatMap(nodes(statement["specifiers"]), (specifier) =>
        specifier["exportKind"] === "type"
          ? []
          : [
              handed({
                name: specifierName(child(specifier, "exported")),
                start: specifier.start,
                from: sourceOf(statement)
              })
            ]
      )
    return O.match(child(statement, "declaration"), {
      onSome: (declaration) =>
        A.flatMap(localsOf(declaration, names), (local) =>
          local.type ? [] : [own({ name: local.name, start: local.start, form: local.form })]
        ),
      onNone: () =>
        A.flatMap(nodes(statement["specifiers"]), (specifier) =>
          specifier["exportKind"] === "type"
            ? []
            : child(specifier, "local").pipe(
                specifierName,
                resolved(specifier.start, specifierName(child(specifier, "exported")))
              )
        )
    })
  }

  /** What an export is once its name is read: a component by the finder, a hook by its name. */
  const named = (found: UiExport): UiExport =>
    isHandedOn(found) ? found : UiExport.cases.Own.make({ ...found, form: ownForm(found.name, found.form) })

  const found = A.map(A.flatMap(body, exportsOf), named)
  // A context is one only beside the hooks that read it: in a file that exports no hook it is a value.
  const besideHooks = A.some(found, (one) => !isHandedOn(one) && OwnForm.is.Hook(one.form))
  return A.sort(
    A.map(found, (one) =>
      !isHandedOn(one) && OwnForm.is.Context(one.form) && !besideHooks
        ? UiExport.cases.Own.make({ ...one, form: unknownValue })
        : one
    ),
    byLine
  )
}

/**
 * The kind a specifier names by its ending, written with its extension, without one (`./Draft.atoms`) or with the
 * `.js` a compiled path takes (`./Draft.atoms.js`).
 */
const kindOfSpecifier = (written: string): O.Option<string> => O.flatten(SpecifierKind.decodeOption(written))

/** What each row refuses by form, beside a hand-on from another kind, which every row refuses. */
const refusedForms: (holds: UiHolds) => ReadonlyArray<ExportForm> = UiHolds.match({
  Components: (): ReadonlyArray<ExportForm> => ["Function", "Hook", "Schema", "Jsx", "Constant"],
  Atoms: (): ReadonlyArray<ExportForm> => ["Component", "Hook", "Schema", "Jsx", "Constant"],
  Runtime: (): ReadonlyArray<ExportForm> => ["Component", "Hook", "Schema", "Jsx", "Constant"],
  Machine: (): ReadonlyArray<ExportForm> => [],
  Shape: (): ReadonlyArray<ExportForm> => ["Component", "Hook", "Jsx"],
  Functions: (): ReadonlyArray<ExportForm> => ["Component", "Hook", "Schema", "Jsx", "Constant"],
  Constants: (): ReadonlyArray<ExportForm> => ["Component", "Hook", "Function", "Schema", "Jsx"],
  Browser: (): ReadonlyArray<ExportForm> => ["Component", "Hook", "Schema", "Jsx", "Constant"],
  Hooks: (): ReadonlyArray<ExportForm> => [],
  Form: (): ReadonlyArray<ExportForm> => ["Component", "Hook", "Jsx"],
  Entry: (): ReadonlyArray<ExportForm> => []
})

/** What no row of the holds table refuses: anything a machine holds, an error of its own, and the words law's names. */
const exempt = ({ exported, holds }: { readonly exported: UiExport; readonly holds: UiHolds }): boolean =>
  UiHolds.is.Machine(holds) ||
  (!isHandedOn(exported) && OwnForm.is.Error(exported.form)) ||
  // A name ending Words or Sentence is the words law's: where it sits and what it is.
  Str.endsWith("Words")(exported.name) ||
  Str.endsWith("Sentence")(exported.name)

/** Whether a row refuses a value of the file's own, by its form. */
const ownRefused = ({ exported, holds }: { readonly exported: UiExport.Own; readonly holds: UiHolds }): boolean => {
  if (UiHolds.is.Hooks(holds)) return !HookForm.is(exported.form)
  // Outside a hook file a context is the value the syntax cannot tell.
  const form = OwnForm.is.Context(exported.form) ? unknownValue : exported.form
  // A capitalised value a screen or a component file exports may be a component the syntax does not show: an opaque
  // call, or a value that draws JSX the finder does not name (a flat compound, `Object.assign(() => <tr />, { Cell })`).
  if (UiHolds.is.Components(holds) && UnseenComponentForm.is(form))
    return !CapitalName.is(exported.name) && exported.name !== "default"
  return A.contains(refusedForms(holds), form)
}

/**
 * Whether a file whose row says `holds`, and whose ending is `ending`, refuses one of its exports: see the header.
 *
 * @category predicates
 */
export const refusedIn: {
  /**
   * Data-last. Refusing a constant in a module reserved for functions.
   *
   * **Example** (Refusing a constant in a module reserved for functions)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as Result from "effect/Result"
   * import { refusedIn, uiExportsIn } from "./uiHoldsCode.ts"
   *
   * const items = Result.getOrThrow(uiExportsIn({ file: "a.rules.ts", source: "export const limit = 3" }))
   * A.map(items, refusedIn({ holds: "Functions", ending: "rules" })) // => [true]
   * ```
   */
  (row: { readonly holds: UiHolds; readonly ending: string }): (exported: UiExport) => boolean
  /**
   * Data-first. Refusing a constant in a module reserved for functions.
   *
   * **Example** (Refusing a constant in a module reserved for functions)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as Result from "effect/Result"
   * import { refusedIn, uiExportsIn } from "./uiHoldsCode.ts"
   *
   * const items = Result.getOrThrow(uiExportsIn({ file: "a.rules.ts", source: "export const limit = 3" }))
   * A.map(items, (item) => refusedIn(item, { holds: "Functions", ending: "rules" })) // => [true]
   * ```
   */
  (exported: UiExport, row: { readonly holds: UiHolds; readonly ending: string }): boolean
} = dual(2, (exported: UiExport, { holds, ending }: { readonly holds: UiHolds; readonly ending: string }): boolean => {
  if (exempt({ exported, holds })) return false
  if (UiHolds.is.Entry(holds)) return true
  if (isHandedOn(exported))
    return O.exists(kindOfSpecifier(exported.from), (kind) => kind !== ending && kind !== "state")
  return ownRefused({ exported, holds })
})

/**
 * Every value a UI file exports, or where and why it was not read: one the scan before parsing refuses or the parser
 * cannot read is never passed as a file that exports nothing.
 *
 * **Example** (Reading an exported constant from source text)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as A from "effect/Array"
 * import { uiExportsIn } from "./uiHoldsCode.ts"
 *
 * const items = Result.getOrThrow(uiExportsIn({ file: "a.rules.ts", source: "export const limit = 3" }))
 * A.map(items, (item) => item.name) // => ["limit"]
 * ```
 *
 * @category getters
 */
export const uiExportsIn = ({
  file,
  source
}: {
  readonly file: string
  readonly source: string
}): Result.Result<ReadonlyArray<UiExport>, Stopped> => {
  const deep = unreadable(source)
  if (P.isNotUndefined(deep)) return Result.fail(deep)
  const parsed = parsedAs({ file, source })
  if (O.isSome(parsed.failed)) return Result.fail(parsed.failed.value)
  return O.match(parsed.program, {
    onNone: () => Result.succeed(A.empty<UiExport>()),
    onSome: (program) => Result.succeed(uiExportsOf({ file, program, source }))
  })
}
