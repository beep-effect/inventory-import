/**
 * The finder of the components a `.tsx` file declares (`internal/uiComponentsCode.ts`, goals/ui-grammar step 6), which
 * the props-types, event-props and component-names laws read: what counts as a component, how it is exported, its line
 * and its props' type as written, on small sources and on two real files of the repository.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Result from "effect/Result"
import * as Digest from "effect/crypto/Digest"

import { expectTypeOf } from "vitest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { UiComponent } from "../src/commands/Laws/internal/uiComponentsCode.ts"
import { ComponentExport, PropsType, uiComponentsIn } from "../src/commands/Laws/internal/uiComponentsCode.ts"
import { pageHeaderSource, peopleScreenSource } from "./support/rootSources.ts"

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

/** A component with no type on its first parameter. */
const none = PropsType.cases.None.make({})

/** The components of a source, encoded as plain data, or the reason it was not read. */
const found = (source: string) =>
  Result.map(
    uiComponentsIn({ file: "Panel.component.tsx", source }),
    A.map((one: UiComponent) => ({ ...one }))
  )

/** Only the names of the components a source declares. */
const names = (source: string) =>
  Result.map(
    uiComponentsIn({ file: "a.tsx", source }),
    A.map((one) => one.name)
  )

describe("the components a .tsx file declares", () => {
  it("finds a function, a const arrow, a const function expression, memo and forwardRef, each with JSX", () => {
    const source = `import * as React from "react"
function Plain() { return <div /> }
const Arrow = () => <span />
const Expression = function () { return <>text</> }
const Kept = React.memo(function Kept() { return <p /> })
const Bare = memo(() => <i />)
const Ref = forwardRef<HTMLDivElement, RefProps>((props, ref) => <div ref={ref} />)
`
    expect(found(source)).toEqual(
      Result.succeed([
        { name: "Plain", declared: "function", exports: [], line: 2, props: none },
        { name: "Arrow", declared: "const", exports: [], line: 3, props: none },
        { name: "Expression", declared: "const", exports: [], line: 4, props: none },
        { name: "Kept", declared: "memo", exports: [], line: 5, props: none },
        { name: "Bare", declared: "memo", exports: [], line: 6, props: none },
        {
          name: "Ref",
          declared: "forwardRef",
          exports: [],
          line: 7,
          props: PropsType.cases.Named.make({ name: "RefProps", written: "RefProps" })
        }
      ])
    )
  })

  it("passes over what is not a component: lower-case helpers, values with no JSX, nested functions", () => {
    const source = `export function renderCell() { return <td /> }
export const Items = lazyScreen(() => import("./Items.screen.tsx"))
export const Limit = 3
export const Format = (n: number) => String(n)
export class Store {}
let Loose = () => <div />
export function Outer() {
  function Inner() { return <b /> }
  return <Inner />
}
`
    expect(names(source)).toEqual(Result.succeed(["Outer"]))
  })

  it("says how each is exported: named under its name or another, the default, both, or not at all", () => {
    const source = `export function Named() { return <div /> }
export function Main() { return <div /> }
const Later = () => <div />
const Twice = () => <div />
const Hidden = () => <div />
export { Later as Shown, Twice, Twice as default }
export { Hidden as Other } from "./other.tsx"
`
    const exports = Result.map(
      uiComponentsIn({ file: "a.tsx", source }),
      A.map((one) => [one.name, one.exports] as const)
    )
    expect(exports).toEqual(
      Result.succeed([
        ["Named", [ComponentExport.cases.Named.make({ as: "Named" })]],
        ["Main", [ComponentExport.cases.Named.make({ as: "Main" })]],
        ["Later", [ComponentExport.cases.Named.make({ as: "Shown" })]],
        ["Twice", [ComponentExport.cases.Named.make({ as: "Twice" }), ComponentExport.cases.Default.make({})]],
        ["Hidden", []]
      ])
    )
  })

  it("reads a default export written on the declaration and one written by the component's name", () => {
    expect(
      Result.map(
        uiComponentsIn({ file: "a.tsx", source: "export default function Main() { return <main /> }\n" }),
        A.map((one) => one.exports)
      )
    ).toEqual(Result.succeed([[ComponentExport.cases.Default.make({})]]))
    const source = "const Page = () => <main />\nexport default Page\n"
    expect(
      Result.map(
        uiComponentsIn({ file: "a.tsx", source }),
        A.map((one) => one.exports)
      )
    ).toEqual(Result.succeed([[ComponentExport.cases.Default.make({})]]))
  })

  it("gives the first parameter's type as written: named, qualified with arguments, inline, other, none", () => {
    const source = `export function A(props: AProps) { return <div /> }
export function B({ rows }: ListTableProps<Row>) { return <div /> }
export function C(props: React.ComponentProps<"div">) { return <div /> }
export function D({ at }: { readonly at: number }) { return <div /> }
export function E(props: AProps & { readonly extra: string }) { return <div /> }
export function F({ open }: FProps = { open: false }) { return <div /> }
export function G() { return <div /> }
`
    const props = Result.map(
      uiComponentsIn({ file: "a.tsx", source }),
      A.map((one) => one.props)
    )
    expect(props).toEqual(
      Result.succeed([
        PropsType.cases.Named.make({ name: "AProps", written: "AProps" }),
        PropsType.cases.Named.make({ name: "ListTableProps", written: "ListTableProps<Row>" }),
        PropsType.cases.Named.make({ name: "React.ComponentProps", written: 'React.ComponentProps<"div">' }),
        PropsType.cases.Inline.make({ written: "{ readonly at: number }" }),
        PropsType.cases.Other.make({ written: "AProps & { readonly extra: string }" }),
        PropsType.cases.Named.make({ name: "FProps", written: "FProps" }),
        none
      ])
    )
  })

  it("reads every depth when asked: a component declared inside a function, in the order declared, never exported", () => {
    const source = `export function Outer() {
  function Inner() { return <b /> }
  const Row = () => <tr />
  const label = () => <i />
  return <Inner />
}
const Later = () => {
  const Cell = memo(() => <td />)
  return <Cell />
}
`
    const atAnyDepth = Result.map(
      uiComponentsIn({ file: "a.tsx", source, depth: "any" }),
      A.map((one) => [one.name, one.line, one.exports.length] as const)
    )
    expect(atAnyDepth).toEqual(
      Result.succeed([
        ["Outer", 1, 1],
        ["Inner", 2, 0],
        ["Row", 3, 0],
        ["Later", 7, 0],
        ["Cell", 8, 0]
      ])
    )
    expect(names(source)).toEqual(Result.succeed(["Outer", "Later"]))
  })

  it("names each case of its unions in their namespaces", () => {
    const named = PropsType.cases.Named.make({ name: "AProps", written: "AProps" })
    expectTypeOf(named).toEqualTypeOf<PropsType.Named>()
    expectTypeOf(ComponentExport.cases.Default.make({})).toEqualTypeOf<ComponentExport.Default>()
    expectTypeOf<PropsType.Encoded>().toEqualTypeOf<
      PropsType.Named.Encoded | PropsType.Inline.Encoded | PropsType.Other.Encoded | PropsType.None.Encoded
    >()
    expectTypeOf<ComponentExport.Encoded>().toEqualTypeOf<
      ComponentExport.Named.Encoded | ComponentExport.Default.Encoded
    >()
    expect(named.name).toBe("AProps")
  })

  it("refuses to read a file that does not parse, never passing it as one with no component", () => {
    expect(Result.isFailure(uiComponentsIn({ file: "a.tsx", source: "export function A() { return <div> }\n" }))).toBe(
      true
    )
  })
})

layer(here)("the components of real files", (it) => {
  /** The components a file of the repository declares: name, export, props' name. */
  const read = Effect.fn("read")(function* (
    path: string
  ): Effect.fn.Return<ReadonlyArray<readonly [string, string, string]>, RepoError, Repo> {
    const repo = yield* Repo
    const source = yield* repo.text(repo.join(repo.root, path))
    const components = Result.getOrElse(uiComponentsIn({ file: path, source }), () => A.empty<UiComponent>())
    return A.map(components, (one) => [
      one.name,
      A.join(
        A.map(one.exports, ComponentExport.match({ Named: ({ as }) => `named ${as}`, Default: () => "default" })),
        ", "
      ),
      PropsType.match(one.props, {
        Named: ({ name }) => name,
        Inline: () => "Inline",
        Other: () => "Other",
        None: () => "None"
      })
    ])
  })

  it.effect(
    "PageHeader.component.tsx gives its six parts, each exported under its name and taking its own props type",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const parts = yield* read(pageHeaderSource)
      expect(parts).toEqual([
        ["PageHeader", "named PageHeader", "PageHeaderProps"],
        ["PageHeaderContent", "named PageHeaderContent", "PageHeaderContentProps"],
        ["PageHeaderTitle", "named PageHeaderTitle", "PageHeaderTitleProps"],
        ["PageHeaderLine", "named PageHeaderLine", "PageHeaderLineProps"],
        ["PageHeaderActions", "named PageHeaderActions", "PageHeaderActionsProps"],
        ["PageHeaderSkeleton", "named PageHeaderSkeleton", "PageHeaderSkeletonProps"]
      ])
    })
  )

  it.effect(
    "People.screen.tsx gives its screen and each helper component it declares",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const components = yield* read(peopleScreenSource)
      expect(components).toEqual([
        ["AddPersonDialog", "", "None"],
        ["AddPersonFields", "", "None"],
        ["PeoplePage", "named PeoplePage", "None"]
      ])
    })
  )
})
