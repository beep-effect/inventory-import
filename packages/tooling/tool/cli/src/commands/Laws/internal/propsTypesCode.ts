/**
 * What the props-types law (`PropsTypes.check.ts`) reads in one `.tsx` file, from its syntax tree: each component the
 * file exports (`uiComponentsCode.ts`, the one finder) whose first parameter has a type, held to the rule that the type
 * is named `<Component>Props` and declared in the same file, as a type alias or an interface, exported or not
 * (explorations/module-taxonomy/decisions/2026-11-29-four-smaller-conventions-join-the-ui-grammar.md: "an exported
 * component's props are a named type `<Component>Props` in the same file").
 *
 * **Details**
 *
 * - The component's name is the one it is declared under, whatever it is exported as (`export { Later as Shown }`
 *   takes `LaterProps`); a default export is read as a named one is.
 * - A component with no parameter, or one the file draws but does not declare as a function (`lazyScreen(…)`), has no
 *   props type and passes.
 * - Type arguments are not read: `ListTableProps<Row>` is `ListTableProps`. `forwardRef<Ref, PanelProps>` gives its
 *   second type argument when the function's parameter has no type (the finder's reading).
 * - A component the file does not export is not read: the decision is about an exported component's props, and the
 *   names of the components a file declares are `component-names`' rule, not this one's.
 * - A re-export (`export { Panel } from "./Panel.component.tsx"`) is the other file's component, read there.
 *
 * Five faults: an inline type literal (`{ readonly at: number }`), another type written in place (an intersection or a
 * union, `XProps & { … }`), a type of another name (`GridProps`, `Omit<…>`, `React.ComponentProps<"div">`, an imported
 * `CellFormProps`), `<Component>Props` itself that the file does not declare (imported from another file), and a
 * default export with no name (`export default function (props: …)`), whose props type has no name to take.
 *
 * The file is read the way the `try` law reads one (`tryCode.ts`): refused at the place being read when the scan before
 * parsing or the parser cannot read it, never passed in silence.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../internal/identity.ts"
import type { Stopped } from "./budget.ts"
import { LawRead } from "./budget.ts"
import { linesOf } from "./lines.ts"
import type { Node } from "./tryCode.ts"
import { child, nameOf, nodes, readProgram } from "./tryCode.ts"
import type { UiComponent, UiComponentWithProps } from "./uiComponentsCode.ts"
import { PropsType, uiComponentsWithPropsOf } from "./uiComponentsCode.ts"

/**
 * What is wrong with an exported component's props type
 *
 * **Details**
 *
 * What is wrong with an exported component's props type: an inline type literal, another type written in place, a
 * type of another name, `<Component>Props` declared in another file, or a component with no name to give its type.
 *
 * @category models
 */
export const PropsFault = LiteralKit(["Inline", "Written", "Misnamed", "Elsewhere", "Anonymous"]).pipe(
  $I.annotate("PropsFault", { description: "What is wrong with an exported component's props type" })
)

export type PropsFault = typeof PropsFault.Type

export declare namespace PropsFault {
  /**
   * `PropsFault` encodes as `"Inline"`, `"Written"`, `"Misnamed"`, `"Elsewhere"`, or `"Anonymous"`.
   *
   * @category models
   */
  export type Encoded = "Inline" | "Written" | "Misnamed" | "Elsewhere" | "Anonymous"
}

/**
 * One exported component whose props type breaks the rule: its line, from 1, its name, the fault, the type as written.
 *
 * @category models
 */
export interface PropsTypesAt {
  readonly line: number
  readonly component: string
  readonly fault: PropsFault
  readonly written: string
}

/**
 * What reading one file gives: the places, by line, or where and why the law stopped (`budget.ts`).
 *
 * @category models
 */
export type PropsTypesRead = LawRead<PropsTypesAt>

/**
 * The name a component's props type must have.
 *
 * **Example** (The name a component's props type must have)
 *
 * ```ts
 * import { propsNameOf } from "./propsTypesCode.ts"
 *
 * propsNameOf("PageHeader") // => "PageHeaderProps"
 * ```
 *
 * @category getters
 */
export const propsNameOf = (component: string): string => `${component}Props`

/** The type a top-level statement declares, bare or exported: a type alias's or an interface's name. */
const typeDeclaredBy = (statement: Node): O.Option<string> => {
  const declaration =
    statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration"
      ? child(statement, "declaration")
      : O.some(statement)
  return declaration.pipe(
    O.filter((declared) => declared.type === "TSTypeAliasDeclaration" || declared.type === "TSInterfaceDeclaration"),
    O.flatMap((declared) => O.map(child(declared, "id"), nameOf))
  )
}

/**
 * The names of the types a module declares at its top, exported or not: type aliases and interfaces.
 *
 * **Example** (Listing a local interface and a type alias)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { parsedAs } from "./tryCode.ts"
 * import { typesDeclaredIn } from "./propsTypesCode.ts"
 *
 * const file = "sample.ts"
 * const source = "interface PanelProps {}\ntype Row = string"
 * const parsed = parsedAs({ file, source })
 * const program = O.getOrThrow(parsed.program)
 * typesDeclaredIn(program) // => ["PanelProps", "Row"]
 * ```
 *
 * @category getters
 */
export const typesDeclaredIn = (program: Node): ReadonlyArray<string> =>
  A.filterMap(nodes(program["body"]), Filter.fromPredicateOption(typeDeclaredBy))

/**
 * What an exported component's props type breaks, given the types its file declares; none when it holds or the
 * component is not exported.
 *
 * **Example** (Accepting a component with its own named props type)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 * import { uiComponentsIn } from "./uiComponentsCode.ts"
 * import { faultOf } from "./propsTypesCode.ts"
 *
 * const items = Result.getOrThrow(uiComponentsIn({ file: "Panel.tsx", source: "export function Panel(props: PanelProps) { return <p /> }" }))
 * A.map(items, (component) => faultOf({ component, declared: ["PanelProps"] })) // => [O.none()]
 * ```
 *
 * @category getters
 */
export const faultOf = ({
  component,
  declared
}: {
  readonly component: UiComponent
  readonly declared: ReadonlyArray<string>
}): O.Option<{ readonly fault: PropsFault; readonly written: string }> => {
  if (A.isReadonlyArrayEmpty(component.exports)) return O.none()
  const wanted = propsNameOf(component.name)
  const broken: {
    (written: string): (fault: PropsFault) => O.Option<{ readonly fault: PropsFault; readonly written: string }>
    (fault: PropsFault, written: string): O.Option<{ readonly fault: PropsFault; readonly written: string }>
  } = dual(2, (fault: PropsFault, written: string) => O.some({ fault, written }))
  // A default export with no name (the finder's empty name) has no <Component>Props to take: it is asked for a name.
  if (Str.isEmpty(component.name))
    return PropsType.match(component.props, {
      None: () => O.none(),
      Inline: ({ written }) => broken(PropsFault.Enum.Anonymous, written),
      Other: ({ written }) => broken(PropsFault.Enum.Anonymous, written),
      Named: ({ written }) => broken(PropsFault.Enum.Anonymous, written)
    })
  return PropsType.match(component.props, {
    None: () => O.none(),
    Inline: ({ written }) => broken(PropsFault.Enum.Inline, written),
    Other: ({ written }) => broken(PropsFault.Enum.Written, written),
    Named: ({ name, written }) =>
      name !== wanted
        ? broken(PropsFault.Enum.Misnamed, written)
        : A.contains(declared, wanted)
          ? O.none()
          : broken(PropsFault.Enum.Elsewhere, written)
  })
}

/**
 * One exported component whose props type breaks the rule: the place, and what the finder read of the component in
 * the tree (`UiComponentWithProps`), which a fix rewrites from.
 *
 * @category models
 */
export interface PropsTypesFound {
  readonly at: PropsTypesAt
  readonly read: UiComponentWithProps
}

/**
 * Every exported component of a parsed module whose props type breaks the rule, in the order they are declared: the
 * one reading the law's run and its fix share.
 *
 * **Example** (Reading the place and the type node of inline props)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { propsTypesIn } from "./propsTypesCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "export const A = (p: { a: number }) => <b />"
 * const program = O.getOrThrow(parsedAs({ file: "sample.tsx", source }).program)
 * A.map(propsTypesIn({ program, source }), (found) => [found.at.component, found.at.fault]) // => [["A", "Inline"]]
 * ```
 *
 * @category getters
 */
export const propsTypesIn = ({
  program,
  source
}: {
  readonly program: Node
  readonly source: string
}): ReadonlyArray<PropsTypesFound> => {
  const declared = typesDeclaredIn(program)
  return A.filterMap(uiComponentsWithPropsOf({ program, source }), (read) =>
    O.match(faultOf({ component: read.component, declared }), {
      onNone: () => Result.failVoid,
      onSome: ({ fault, written }): Result.Result<PropsTypesFound, void> =>
        Result.succeed({
          at: { line: read.component.line, component: read.component.name, fault, written },
          read
        })
    })
  )
}

/**
 * Every exported component in `source` whose props type breaks the rule, or where and why the file was not read.
 *
 * **Example** (Finding an anonymous props type on a named component)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { readPropsTypes } from "./propsTypesCode.ts"
 *
 * const report = readPropsTypes({ file: "sample.tsx", source: "export const A = (p: { a: number }) => <b />" })
 * const places = report._tag === "Read" ? report.found : []
 * A.map(places, (p) => [p.line, p.component, p.fault]) // => [[1, "A", "Inline"]]
 * ```
 *
 * @category getters
 */
export const readPropsTypes = (input: { readonly file: string; readonly source: string }): PropsTypesRead => {
  const { file, source } = input
  const lineAt = linesOf(source)
  const unreadAt = (stopped: Stopped): PropsTypesRead =>
    LawRead.Stopped({ line: lineAt(stopped.at), unread: stopped.unread })
  const whole = readProgram({ file, source })
  if (Result.isFailure(whole)) return unreadAt(whole.failure)
  const found = A.map(propsTypesIn({ program: whole.success.program, source }), (one) => one.at)
  return LawRead.Read({ found })
}
