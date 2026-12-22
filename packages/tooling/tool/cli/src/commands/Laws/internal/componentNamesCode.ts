/**
 * What the component-names law (`ComponentNames.check.ts`) reads in one `.screen.tsx` or `.component.tsx` file, from
 * its syntax tree: the components the one finder gives (`uiComponentsCode.ts`), held to the names a file of that ending
 * gives them:
 *
 * **Details**
 *
 * - a `.screen.tsx` declares one component, named for its stem (`ItemsPage.screen.tsx` declares `ItemsPage`). Every other component it declares, exported or not, is a second
 *   one: a capitalised function whatever its body draws, and a constant the file draws as JSX, `React.lazy(…)`, a factory's result or an alias of
 *   another component (no unread way around the rule). A
 *   screen whose one component is named otherwise, or leaves the file under another name, is refused, and so is a
 *   screen that declares none. A screen is read at every depth: a function component declared inside a function of the screen, as the finder
 *   finds one at depth `Any` (a declaration, an arrow or function expression bound to a capitalised name, `memo(…)`,
 *   `forwardRef(…)`, around a function written in place or around another component the screen draws, `memo(Inner)`),
 *   is a second one too (`Nested`), made anew on every draw. A skeleton declared in a screen is a
 *   second component like any other: a screen's skeleton is its own `<Screen>Skeleton.component.tsx` in the screen's
 *   module;
 * - every component a `.component.tsx` exports, by the name it is declared under and each name it is exported under,
 *   is its stem or starts with it (a house compound component is spelled flat: `PageHeader`,
 *   `PageHeaderContent`, `PageHeaderSkeleton`). A skeleton is held by that name alone: no `data-slot` is read. A component the file does not export is its own business and
 *   passes.
 *
 * decision: 2026-11-29-a-screen-file-holds-one-component
 * decision: 2026-11-30-every-capitalised-function-at-the-top-of-a-ui-tsx-is-a-component
 * decision: 2026-11-30-a-lazy-screen-constant-is-a-second-component
 * decision: 2026-11-30-a-component-declared-inside-a-screens-component-is-a-second-component
 * decision: 2026-11-30-a-screens-skeleton-is-a-component-file-named-for-the-screen
 * decision: 2026-11-29-a-house-compound-component-is-spelled-flat
 * decision: 2026-11-30-a-skeleton-is-held-by-its-name-not-a-slot
 *
 * The stem is the file's name before its ending, whatever folder it sits in (`KeptNotices.component.tsx` in a `Notices` folder
 * is `KeptNotices`). "Starts with" is read as written: `Codex` starts with `Code`. A default export with no name has no
 * name to give and is refused in both kinds. Not read: a constant of another value declared inside a function of a
 * screen and drawn as JSX (a local alias, `const Icon = open ? A : B`: the lazy-constant ruling speaks of a constant
 * at the top of the module only, so at depth only a declared function component counts), a component bound with `let`
 * or `var` (the finder reads `const` only, at every depth), a `memo(Inner)` the screen does not draw (passed on as a
 * value: the finder sees no component), anything declared inside a
 * function of a component file (its rule binds the exports, which are at the top), a re-export of another file's
 * component, a constant drawn only through a member (`<Gallery.value />` of an `O.some(Component)`: the finder sees
 * no name drawn), a class component (the finder counts none), and whether a component file has a root named for its stem
 * at all.
 *
 * The file is read the way the `try` law reads one (`tryCode.ts`): refused at the place being read when the scan before
 * parsing or the parser cannot read it, never passed in silence.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../../internal/identity.ts"
import type { Stopped } from "./budget.ts"
import { LawRead } from "./budget.ts"
import { bare, isNamed } from "./idiomsCode.ts"
import { linesOf } from "./lines.ts"
import { nodesOf } from "./shapesCode.ts"
import type { Node } from "./tryCode.ts"
import { child, isNode, nameOf, readProgram } from "./tryCode.ts"
import type { UiComponent } from "./uiComponentsCode.ts"
import { ComponentDeclared, ComponentExport, uiComponentsOf } from "./uiComponentsCode.ts"

/**
 * The ending of a file the component-names law reads
 *
 * **Details**
 *
 * The two endings the law reads: a screen, which declares one component, and a component file, whose exports start
 * with its stem.
 *
 * @see {@link NamedFileKind.Encoded} for the input alternatives `"screen"` and `"component"`
 * @category models
 */
// literal-case: the file ending it names (`X.screen.tsx`, `X.component.tsx`), cut off a file name as written
export const NamedFileKind = LiteralKit(["screen", "component"]).pipe(
  $I.annotate("NamedFileKind", { description: "The ending of a file the component-names law reads" })
)

export type NamedFileKind = typeof NamedFileKind.Type

export declare namespace NamedFileKind {
  /**
   * `NamedFileKind` encodes as `"screen"` or `"component"`.
   *
   * @see {@link NamedFileKind} for the schema that distinguishes the cases `"screen"` and `"component"`
   * @category models
   */
  export type Encoded = "screen" | "component"
}

/**
 * What is wrong with a component's name, for its file
 *
 * **Details**
 *
 * What is wrong with a component's name: a second component in a screen (a function at its top, `Second`, a constant the
 * screen draws, `Constant`, or a function component declared inside a function of the screen, `Nested`), the screen's
 * one component named otherwise (`Unnamed`), a screen with no component (`Missing`), and a component a component file
 * exports whose name does not start with the file's stem (`Prefix`).
 *
 * @see {@link NameFault.Encoded} for the input alternatives including `"Second"` and `"Constant"`
 * @category models
 */
export const NameFault = LiteralKit(["Second", "Constant", "Nested", "Unnamed", "Missing", "Prefix"]).pipe(
  $I.annotate("NameFault", { description: "What is wrong with a component's name, for its file" })
)

export type NameFault = typeof NameFault.Type

export declare namespace NameFault {
  /**
   * The encoded value of `NameFault`, written out.
   *
   * @see {@link NameFault} for the schema that distinguishes the cases including `"Second"` and `"Constant"`
   * @category models
   */
  export type Encoded = "Second" | "Constant" | "Nested" | "Unnamed" | "Missing" | "Prefix"
}

/**
 * A file the component-names law reads: its kind and stem
 *
 * **Details**
 *
 * A file the law reads: its ending's kind and its stem.
 *
 * @see {@link NamedFile.Encoded} for the `kind` and `stem` fields
 * @category models
 */
export class NamedFile extends S.Opaque<NamedFile, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: NamedFileKind.pipe(S.annotateKey({ description: "The file's ending: screen or component" })),
    stem: S.String.pipe(
      S.annotateKey({ description: "The file's name before its ending, the name its components hold" })
    )
  }).pipe($I.annotate("NamedFile", { description: "A file the component-names law reads: its kind and stem" }))
) {}

export declare namespace NamedFile {
  /**
   * The encoded value of `NamedFile`, written out.
   *
   * @see {@link NamedFile} for the schema that checks the `kind` and `stem` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: NamedFileKind.Encoded
    readonly stem: string
  }
}

/** A path's base name taken apart, once its form is checked: a `.screen.tsx` or a `.component.tsx` file. */
const namedPartsOf = (file: string): NamedFile.Encoded => {
  const base = A.lastNonEmpty(Str.split("/")(file))
  const kind: NamedFileKind = Str.endsWith(".screen.tsx")(base) ? "screen" : "component"
  return { kind, stem: Str.slice(0, Str.length(base) - Str.length(`.${kind}.tsx`))(base) }
}

/**
 * A screen or component file, read for its kind and stem
 *
 * **Details**
 *
 * A path the component-names law reads, by its ending (`.screen.tsx` or `.component.tsx`, after a name of its own),
 * decoded into its kind and stem. Read one way: a file is not written back from its stem.
 *
 * **Example** (Reading a screen stem from its source path)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { NamedFilePath } from "./componentNamesCode.ts"
 *
 * const file = Result.getOrThrow(S.decodeResult(NamedFilePath)("packages/catalog/web/src/ItemsPage.screen.tsx"))
 * file.kind // => "screen"
 * file.stem // => "ItemsPage"
 * ```
 *
 * @see {@link NamedFilePath.Encoded} for the named file path supplied as a string
 * @see {@link NamedFile} for the record decoded from the path
 * @category models
 */
export const NamedFilePath = S.String.check(
  S.isPattern(/(?:^|\/)[^/]+\.(?:screen|component)\.tsx$/, { expected: "a .screen.tsx or .component.tsx file" })
).pipe(
  S.decodeTo(NamedFile, {
    decode: SchemaGetter.transform(namedPartsOf),
    encode: SchemaGetter.forbidden(() => "a file is not written back from its stem")
  }),
  $I.annotate("NamedFilePath", { description: "A screen or component file, read for its kind and stem" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type NamedFilePath = typeof NamedFilePath.Type

export declare namespace NamedFilePath {
  /**
   * The encoded value of `NamedFilePath`, written out.
   *
   * @see {@link NamedFilePath} for the schema that checks the named file path supplied as a string
   * @category models
   */
  export type Encoded = string
}

export type ComponentNamesAt = Data.TaggedEnum<{
  readonly Missing: { readonly line: number }
  readonly Named: { readonly line: number; readonly component: string; readonly fault: Exclude<NameFault, "Missing"> }
}>

/**
 * The constructors, guards and match of `ComponentNamesAt`.
 *
 * **Details**
 *
 * One place that breaks the rule, its line from 1: a screen that declares no component at all, or a component whose
 * name is at fault, with that name ("" for a default export with none) and the fault.
 *
 * @category models
 */
export const ComponentNamesAt = Data.taggedEnum<ComponentNamesAt>()

/**
 * What reading one file gives: the places, by line, or where and why the law stopped (`budget.ts`).
 *
 * @category models
 */
export type ComponentNamesRead = LawRead<ComponentNamesAt>

/**
 * The kind and stem of a file the law reads, from its path: none for any other file.
 *
 * **Example** (Reading the kind and stem of a component file)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { namedFileOf } from "./componentNamesCode.ts"
 *
 * namedFileOf("packages/catalog/web/src/Notices/KeptNotices.component.tsx") // => O.some({ kind: "component", stem: "KeptNotices" })
 * ```
 *
 * @category getters
 */
export const namedFileOf = (file: string): O.Option<NamedFile> => NamedFilePath.decodeOption(file)

/** The names a component leaves its file under: the names it is exported as, its default export none. */
const exportedNames = (component: UiComponent): ReadonlyArray<string> =>
  A.filterMap(
    component.exports,
    Filter.fromPredicateOption((exported) => (ComponentExport.guards.Named(exported) ? O.some(exported.as) : O.none()))
  )

/** Whether a name is the stem, or starts with it. */
const startsWithStem =
  (stem: string) =>
  (name: string): boolean =>
    !Str.isEmpty(name) && Str.startsWith(stem)(name)

const byLine: Order.Order<ComponentNamesAt> = Order.mapInput(Order.Number, (at: ComponentNamesAt) => at.line)

/** A second component in a screen: a constant the file draws is `constant`, any other `second`. */
const secondOf = (component: UiComponent): ComponentNamesAt =>
  ComponentNamesAt.Named({
    line: component.line,
    component: component.name,
    fault: ComponentDeclared.is.Value(component.declared) ? NameFault.Enum.Constant : NameFault.Enum.Second
  })

/** What a screen's components break: one named for the stem and nothing else. */
const screenFaults = ({
  stem,
  components
}: {
  readonly stem: string
  readonly components: ReadonlyArray<UiComponent>
}): ReadonlyArray<ComponentNamesAt> => {
  if (A.isReadonlyArrayEmpty(components)) return [ComponentNamesAt.Missing({ line: 1 })]
  // The screen's one component is the one named for the stem; failing that the first it exports, failing that its first.
  const one = A.findFirst(components, (component) => component.name === stem).pipe(
    O.orElse(() => A.findFirst(components, (component) => A.isReadonlyArrayNonEmpty(component.exports))),
    O.orElse(() => A.head(components))
  )
  return A.flatMap(components, (component): ReadonlyArray<ComponentNamesAt> => {
    if (!O.exists(one, (chosen) => chosen === component)) return [secondOf(component)]
    if (component.name !== stem) {
      return [
        ComponentNamesAt.Named({ line: component.line, component: component.name, fault: NameFault.Enum.Unnamed })
      ]
    }
    // Named for the stem, it still leaves the file under that name alone.
    return O.match(
      A.findFirst(exportedNames(component), (as) => as !== stem),
      {
        onNone: () => [],
        onSome: (as) => [ComponentNamesAt.Named({ line: component.line, component: as, fault: NameFault.Enum.Unnamed })]
      }
    )
  })
}

/** What a component file's exported components break: each is its stem or starts with it. */
const componentFaults = ({
  stem,
  components
}: {
  readonly stem: string
  readonly components: ReadonlyArray<UiComponent>
}): ReadonlyArray<ComponentNamesAt> =>
  A.filterMap(
    A.filter(components, (component) => A.isReadonlyArrayNonEmpty(component.exports)),
    Filter.fromPredicateOption((component) =>
      O.map(
        A.findFirst(A.prepend(exportedNames(component), component.name), (name) => !startsWithStem(stem)(name)),
        (name): ComponentNamesAt =>
          ComponentNamesAt.Named({ line: component.line, component: name, fault: NameFault.Enum.Prefix })
      )
    )
  )

/** Whether a value is a call that makes a component of what it is given: `memo(…)`, `forwardRef(…)`, or either read from `React`. */
const isWrapperCall = (value: unknown): boolean => {
  const call = bare(value)
  if (!isNode(call) || call.type !== "CallExpression") return false
  const callee = bare(call["callee"])
  const name =
    isNode(callee) && callee.type === "MemberExpression" && callee["computed"] !== true ? callee["property"] : callee
  return isNamed(name, ["memo", "forwardRef"])
}

/**
 * A constant bound to `memo(…)` or `forwardRef(…)`: its line, from 1, and its name.
 *
 * @category models
 */
export interface WrappedAt {
  readonly line: number
  readonly name: string
}

/**
 * Every constant a tree binds to `memo(…)` or `forwardRef(…)`, whatever it wraps, by line and name: the finder gives
 * one around a component declared elsewhere (`memo(Inner)`) as a drawn `Value`, and this tells it from an alias.
 *
 * **Example** (Locating a component wrapped inside another function)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { parsedAs } from "./tryCode.ts"
 * import { wrappedIn } from "./componentNamesCode.ts"
 *
 * const file = "sample.tsx"
 * const source = "function A() { const Kept = memo(Inner); return <Kept /> }"
 * const parsed = parsedAs({ file, source })
 * const program = O.getOrThrow(parsed.program)
 * wrappedIn({ program, source }) // => [{ line: 1, name: "Kept" }]
 * ```
 *
 * @category getters
 */
export const wrappedIn = ({
  program,
  source
}: {
  readonly program: Node
  readonly source: string
}): ReadonlyArray<WrappedAt> => {
  const lineAt = linesOf(source)
  return A.filterMap(nodesOf(program), (node) =>
    node.type === "VariableDeclarator" && isWrapperCall(node["init"])
      ? Result.succeed({
          line: lineAt(node.start),
          name: O.match(child(node, "id"), { onNone: () => "", onSome: nameOf })
        })
      : Result.failVoid
  )
}

/**
 * The function components a screen declares inside its functions: those the finder gives at depth `Any` and not at the
 * top. A constant of another value is left out (`const Icon = open ? A : B`, a local alias: only a constant at the top
 * of the module is ruled a component), except one bound to
 * `memo(…)` or `forwardRef(…)` (`wrapped`): `memo(Inner)` made inside a draw is a new component on every draw.
 *
 * **Example** (Distinguishing a nested component from the component that draws it)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { uiComponentsOf } from "./uiComponentsCode.ts"
 * import * as O from "effect/Option"
 * import { parsedAs } from "./tryCode.ts"
 * import { nestedIn } from "./componentNamesCode.ts"
 *
 * const file = "sample.tsx"
 * const source = "function Items() { function Row() { return <p /> } return <Row /> }"
 * const parsed = parsedAs({ file, source })
 * const program = O.getOrThrow(parsed.program)
 * const top = uiComponentsOf({ program, source })
 * const all = uiComponentsOf({ program, source, depth: "Any" })
 * A.map(nestedIn({ top, all, wrapped: [] }), (item) => item.name) // => ["Row"]
 * ```
 *
 * @category getters
 */
export const nestedIn = ({
  top,
  all,
  wrapped
}: {
  readonly top: ReadonlyArray<UiComponent>
  readonly all: ReadonlyArray<UiComponent>
  readonly wrapped: ReadonlyArray<WrappedAt>
}): ReadonlyArray<UiComponent> =>
  A.filter(
    all,
    (component) =>
      (!ComponentDeclared.is.Value(component.declared) ||
        A.some(wrapped, (at) => at.line === component.line && at.name === component.name)) &&
      !A.some(top, (atTop) => atTop.line === component.line && atTop.name === component.name)
  )

/**
 * What the components of one file break, given its kind and stem, by line: `nested` holds the function components a
 * screen declares inside its functions (`nestedIn`), each a second component; a component file's are not read.
 *
 * **Example** (Finding a second exported component in a screen)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { uiComponentsOf } from "./uiComponentsCode.ts"
 * import * as O from "effect/Option"
 * import { parsedAs } from "./tryCode.ts"
 * import { namesFaultsOf } from "./componentNamesCode.ts"
 *
 * const file = "sample.tsx"
 * const source = "export function Items() { return <p /> }\nexport function Row() { return <i /> }"
 * const parsed = parsedAs({ file, source })
 * const program = O.getOrThrow(parsed.program)
 * const components = uiComponentsOf({ program, source })
 * const faults = namesFaultsOf({ kind: "screen", stem: "Items", components, nested: [] })
 * A.map(faults, (item) => item._tag === "Named" ? item.component : "") // => ["Row"]
 * ```
 *
 * @category getters
 */
export const namesFaultsOf = (input: {
  readonly kind: NamedFileKind
  readonly stem: string
  readonly components: ReadonlyArray<UiComponent>
  readonly nested: ReadonlyArray<UiComponent>
}): ReadonlyArray<ComponentNamesAt> =>
  A.sort(
    NamedFileKind.is.screen(input.kind)
      ? A.appendAll(
          screenFaults(input),
          A.map(input.nested, (component): ComponentNamesAt =>
            ComponentNamesAt.Named({ line: component.line, component: component.name, fault: NameFault.Enum.Nested })
          )
        )
      : componentFaults(input),
    byLine
  )

/**
 * Every component of a `.screen.tsx` or `.component.tsx` whose name breaks the rule, or where and why the file was not
 * read; a file of any other ending holds none.
 *
 * **Example** (Reporting a `Prefix` fault for a component in a `.component.tsx` file)
 *
 * ```ts
 * import { LawRead } from "./budget.ts"
 * import { readComponentNames } from "./componentNamesCode.ts"
 *
 * const report = readComponentNames({ file: "a/Panel.component.tsx", source: "export function Row() { return <b /> }" })
 * const findings = LawRead.$is("Read")(report) ? report.found : []
 * findings // => [{ _tag: "Named", line: 1, component: "Row", fault: "Prefix" }]
 * ```
 *
 * @category converting
 */
export const readComponentNames = (input: { readonly file: string; readonly source: string }): ComponentNamesRead => {
  const { file, source } = input
  const named = namedFileOf(file)
  if (O.isNone(named)) return LawRead.Read({ found: [] })
  const { kind, stem } = named.value
  const lineAt = linesOf(source)
  const unreadAt = (stopped: Stopped): ComponentNamesRead =>
    LawRead.Stopped({ line: lineAt(stopped.at), unread: stopped.unread })
  const whole = readProgram({ file, source })
  if (Result.isFailure(whole)) return unreadAt(whole.failure)
  const components = uiComponentsOf({ program: whole.success.program, source, depth: "Top" })
  // A screen is read at every depth; a component file's rule binds its exports, which are at the top.
  const nested =
    kind === "screen"
      ? nestedIn({
          top: components,
          all: uiComponentsOf({ program: whole.success.program, source, depth: "Any" }),
          wrapped: wrappedIn({ program: whole.success.program, source })
        })
      : A.empty<UiComponent>()
  return LawRead.Read({ found: namesFaultsOf({ kind, stem, components, nested }) })
}
