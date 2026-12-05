/**
 * What the props-types law (`PropsTypes.check.ts`) reads in one `.tsx` file, from its syntax tree: each component the
 * file exports (`uiComponentsCode.ts`, the one finder) whose first parameter has a type, held to the rule that the type
 * is named `<Component>Props` and declared in the same file, as a type alias or an interface, exported or not
 * (explorations/module-taxonomy/decisions/2026-11-29-four-smaller-conventions-join-the-ui-grammar.md: "an exported
 * component's props are a named type `<Component>Props` in the same file").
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
import { LawRead, Unread, unreadable } from "./budget.ts"
import { linesOf } from "./lines.ts"
import type { Node } from "./tryCode.ts"
import { child, nameOf, nodes, parsedAs } from "./tryCode.ts"
import type { UiComponent } from "./uiComponentsCode.ts"
import { PropsType, uiComponentsOf } from "./uiComponentsCode.ts"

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

/**
 * The decoded value of `PropsFault`.
 *
 * @category models
 */
export type PropsFault = typeof PropsFault.Type

/**
 * `PropsFault` as it is written.
 *
 * @category models
 */
export declare namespace PropsFault {
  /**
   * The encoded form accepted by the `PropsFault` schema.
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

/** What reading one file gives: the places, by line, or where and why the law stopped (`budget.ts`). */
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
 */
export const propsNameOf = (component: string): string => `${component}Props`

/** The type a top-level statement declares, bare or exported: a type alias's or an interface's name. */
const typeDeclaredBy = (statement: Node): O.Option<string> => {
  const declaration =
    statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration"
      ? child(statement, "declaration")
      : O.some(statement)
  return O.flatMap(
    O.filter(
      declaration,
      (declared) => declared.type === "TSTypeAliasDeclaration" || declared.type === "TSInterfaceDeclaration"
    ),
    (declared) => O.map(child(declared, "id"), nameOf)
  )
}

/**
 * The names of the types a module declares at its top, exported or not: type aliases and interfaces.
 *
 * @example typesDeclaredIn(program) // ["PanelProps", "Row"]
 */
export const typesDeclaredIn = (program: Node): ReadonlyArray<string> =>
  A.filterMap(nodes(program["body"]), Filter.fromPredicateOption(typeDeclaredBy))

/**
 * What an exported component's props type breaks, given the types its file declares; none when it holds or the
 * component is not exported.
 *
 * @example faultOf({ component, declared: ["PanelProps"] }) // O.none() for Panel(props: PanelProps)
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
 * Every exported component in `source` whose props type breaks the rule, or where and why the file was not read.
 *
 * @example readPropsTypes({ file: "a.tsx", source: "export const A = (p: { a: number }) => <b />" }).found // [{ line: 1, component: "A", fault: "Inline", … }]
 */
export const readPropsTypes = (input: { readonly file: string; readonly source: string }): PropsTypesRead => {
  const { file, source } = input
  const lineAt = linesOf(source)
  const unreadAt = (stopped: Stopped): PropsTypesRead =>
    LawRead.Stopped({ line: lineAt(stopped.at), unread: stopped.unread })
  // The scan before parsing answers at its own edge: a place it stopped, or nothing.
  const refused = O.fromUndefinedOr(unreadable(source))
  if (O.isSome(refused)) return unreadAt(refused.value)
  const whole = parsedAs({ file, source })
  if (O.isSome(whole.failed)) return unreadAt(whole.failed.value)
  if (O.isNone(whole.program)) return unreadAt({ at: 0, unread: Unread.cases.Unparsed.make({ message: "no program" }) })
  const program = whole.program.value
  const declared = typesDeclaredIn(program)
  const found = A.filterMap(uiComponentsOf({ program, source }), (component) =>
    O.match(faultOf({ component, declared }), {
      onNone: () => Result.failVoid,
      onSome: ({ fault, written }): Result.Result<PropsTypesAt, void> =>
        Result.succeed({ line: component.line, component: component.name, fault, written })
    })
  )
  return LawRead.Read({ found })
}
