/**
 * The props-types law: an exported component takes `<Component>Props` declared in its file. Each refused form at its
 * file and line with its sentence, the forms that pass (the false positives the design names among them), what is not
 * read, the pilot's real files, and the ledger that only shrinks.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { Report } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import { PropsTypesFinding, isPropsTypesFile, propsTypes } from "../src/commands/Laws/PropsTypes.check.ts"
import { foundIn } from "../src/commands/Laws/internal/budget.ts"
import { readPropsTypes } from "../src/commands/Laws/internal/propsTypesCode.ts"
import { keptNoticesSource, pageHeaderSource, viewsSource } from "./support/rootSources.ts"
import { stoppedIn } from "./support/shapes.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

/** Each place one source holds: its line, component and fault. */
const placesOf = (input: { readonly file: string; readonly source: string }) =>
  A.map(foundIn(readPropsTypes(input)), ({ component, fault, line }) => `${line} ${component} ${fault}`)

/** Each place a web package's component file holds. */
const at = (source: string) => placesOf({ file: "packages/stock/web/src/Panel.component.tsx", source })

/** The UI packages of the small repositories: a slice's web package, a host that is not UI, the kit, an app. */
const packages: Tree = {
  "packages/stock/web/package.json": json({ name: "@x/stock-web", beep: { family: "context", layer: "web" } }),
  "packages/stock/host/package.json": json({ name: "@x/stock-host", beep: { family: "context", layer: "host" } }),
  "packages/foundation/ui-system/ui/package.json": json({
    name: "@x/ui",
    beep: { family: "ui-system", layer: "library" }
  }),
  "apps/shop/package.json": json({ name: "@x/shop" }),
  "apps/shop/src/web/main.tsx": "export {}\n"
}

/** The web package's part of the ledger. */
const webLedger = "packages/stock/web/ledgers/props-types.json"

// git answers "every file git would commit", and the ledger is compared with main: main holds what `inTree` wrote, and
// `after` is the branch's change.
const inRepositoryAfter = Effect.fn("inRepositoryAfter")(function* (
  after: Tree
): Effect.fn.Return<Report, RepoError, Repo> {
  const repo = yield* Repo
  const here = (path: string) => repo.join(repo.root, path)
  yield* onMain()
  yield* Effect.forEach(R.toEntries(after), ([file, text]) => repo.write(here(file), text), {
    concurrency: 1,
    discard: true
  })
  const found = yield* propsTypes()
  return render(PropsTypesFinding.propsTypesSentence)(found)
})

const inRepository = inRepositoryAfter({})

/** Each printed line up to its place: the stream and the file, with its line where there is one. */
const places = (report: Report) =>
  A.map(printed(report), (line) => O.getOrElse(A.head(Str.split("  ")(line)), () => line))

const notRead =
  ".tsx files in UI package source and scratchpad experiment source are read but tests and the kit's vendored folders; the files in ledgers/props-types.json are listed"

const standard = "see docs/standards/building-screens.md"

const inlineWords = (name: string) =>
  `${name} takes its props as an inline type: declare type ${name}Props = { ... } (or interface ${name}Props) in this file, exported or not, and write ${name}Props on its first parameter; ${standard}`

/** A component file with one exported component of inline props. */
const inlinePanel = "export function Panel({ at }: { readonly at: number }) {\n  return <div>{at}</div>\n}\n"

describe("laws props-types", () => {
  describe("what one file breaks", () => {
    it("refuses an inline type, a type written in place, a type of another name and one another file declares", () => {
      const source = `import type { CellFormProps } from "./CellForms.props.ts"
import type { WhyProps } from "./Why.props.ts"
type GridProps = { readonly rows: number }
type ToolProps = { readonly label: string }
export function Inline({ at }: { readonly at: number }) { return <b>{at}</b> }
export function Joined(props: ToolProps & { readonly extra: string }) { return <b /> }
export function Narrowed(props: Omit<ToolProps, "label">) { return <b /> }
export function ReviewGrid(props: GridProps) { return <b /> }
export function Shared(props: CellFormProps) { return <b /> }
export function Div(props: React.ComponentProps<"div">) { return <div {...props} /> }
export function Why(props: WhyProps) { return <b /> }
`
      expect(at(source)).toEqual([
        "5 Inline Inline",
        "6 Joined Written",
        "7 Narrowed Misnamed",
        "8 ReviewGrid Misnamed",
        "9 Shared Misnamed",
        "10 Div Misnamed",
        "11 Why Elsewhere"
      ])
    })

    it("passes <Component>Props declared in the file, as an alias or an interface, exported or not, generic or not", () => {
      const source = `type PanelProps = { readonly at: number }
export interface ListProps<Row> { readonly rows: ReadonlyArray<Row> }
export type CellFormProps = { readonly onSave: () => void }
type VendorsFormProps = CellFormProps
export function Panel({ at }: PanelProps) { return <b>{at}</b> }
export function List<Row>({ rows }: ListProps<Row>) { return <ul>{rows.length}</ul> }
export const VendorsForm = (props: VendorsFormProps) => <form />
export function Empty() { return <hr /> }
`
      expect(at(source)).toEqual([])
    })

    it("reads memo and forwardRef, their props on the function or in forwardRef's second type argument", () => {
      const source = `type KeptProps = { readonly at: number }
type FieldProps = { readonly name: string }
type BoxProps = { readonly open: boolean }
export const Kept = React.memo(function Kept(props: KeptProps) { return <p /> })
export const Field = forwardRef<HTMLInputElement, FieldProps>((props, ref) => <input ref={ref} />)
export const Box = forwardRef((props: BoxProps, ref: React.Ref<HTMLDivElement>) => <div ref={ref} />)
export const Loose = memo(({ at }: { readonly at: number }) => <p />)
export const Wrong = forwardRef<HTMLDivElement, { readonly open: boolean }>((props, ref) => <div ref={ref} />)
`
      expect(at(source)).toEqual(["7 Loose Inline", "8 Wrong Inline"])
    })

    it("reads a default export and a component exported under another name, by the name it is declared under", () => {
      expect(at("export default function Main(props: { readonly at: number }) { return <main /> }\n")).toEqual([
        "1 Main Inline"
      ])
      expect(
        at(
          "type MainProps = { readonly at: number }\nexport default function Main(props: MainProps) { return <main /> }\n"
        )
      ).toEqual([])
      const renamed = `type LaterProps = { readonly at: number }
const Later = (props: LaterProps) => <div />
const Other = (props: { readonly at: number }) => <div />
export { Later as Shown, Other as default }
`
      expect(at(renamed)).toEqual(["3 Other Inline"])
    })

    it("refuses a default export with no name that takes props, and passes one that takes none", () => {
      expect(at("export default function (props: { readonly at: number }) { return <main /> }\n")).toEqual([
        "1  Anonymous"
      ])
      expect(at("type PanelProps = { readonly at: number }\nexport default (props: PanelProps) => <main />\n")).toEqual(
        ["2  Anonymous"]
      )
      expect(at("export default () => <main />\n")).toEqual([])
    })

    it("passes what is not its rule: a component not exported, a re-export, a value with no props, a capitalised non-component", () => {
      const source = `import { Atom } from "effect/unstable/reactivity"
export { Panel } from "./Panel.component.tsx"
const MatchStep = lazyScreen(loadChunk(() => import("./MatchStep.screen.tsx")))
export const PhoneDrawer = React.lazy(() => import("./PhoneDrawer.tsx"))
export const RowScope = ScopedAtom.make(() => Atom.make(0))
export class Item extends S.Class<Item>("Item")({ code: S.String }) {}
export const Limit = 3
function Cell({ at }: { readonly at: number }) { return <td>{at}</td> }
export function Screen() { return <><MatchStep /><Cell at={1} /><PhoneDrawer /></> }
`
      expect(at(source)).toEqual([])
    })

    it("counts an exported capitalised function that draws no JSX: ThemeProvider's inline props are refused", () => {
      const source = `export function ThemeProvider(props: { readonly children: React.ReactNode }) {
  useAtomMount(themeOnPage)
  return props.children
}
`
      expect(placesOf({ file: "packages/foundation/ui-system/ui/src/Theme.tsx", source })).toEqual([
        "1 ThemeProvider Inline"
      ])
    })

    it("reads .tsx in UI package and experiment source and skips tests and vendored files", () => {
      const read = isPropsTypesFile(["packages/stock/web/src/", "apps/shop/src/web/"])
      expect(read("packages/stock/web/src/Panel.component.tsx")).toBe(true)
      expect(read("packages/stock/web/src/internal/parts.tsx")).toBe(true)
      expect(read("apps/shop/src/web/pages/Items.screen.tsx")).toBe(true)
      expect(read("scratchpad/experiments/probe/Probe.tsx")).toBe(true)
      expect(read("scratchpad/experiments/probe/Probe.ts")).toBe(false)
      expect(read("scratchpad/experiments/probe/test/Probe.tsx")).toBe(false)
      expect(read("packages/stock/web/src/Panel.rules.ts")).toBe(false)
      expect(read("packages/stock/web/src/Panel.test.tsx")).toBe(false)
      expect(read("packages/stock/web/test/Panel.test.tsx")).toBe(false)
      expect(read("apps/shop/src/server/Page.tsx")).toBe(false)
      expect(
        isPropsTypesFile(["packages/foundation/ui-system/ui/src/"])(
          "packages/foundation/ui-system/ui/src/components/button.tsx"
        )
      ).toBe(false)
      expect(
        isPropsTypesFile(["packages/foundation/ui-system/ui/src/"])(
          "packages/foundation/ui-system/ui/src/hooks/use-mobile.tsx"
        )
      ).toBe(false)
    })
  })

  it.effect(
    "refuses a new exported component with inline props at its file and line, and reads only the UI packages' source",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...packages,
          "packages/stock/web/src/Panel.component.tsx": inlinePanel,
          "packages/stock/web/src/internal/Row.tsx": `type RowProps = { readonly at: number }\nexport function Row(props: RowProps) { return <tr /> }\n`,
          "packages/stock/web/test/Panel.test.tsx": inlinePanel,
          "packages/stock/host/src/Page.tsx": inlinePanel,
          "packages/foundation/ui-system/ui/src/components/button.tsx": inlinePanel,
          "packages/foundation/ui-system/ui/src/Badge.component.tsx": inlinePanel,
          "apps/shop/src/web/Shop.component.tsx": inlinePanel,
          "apps/shop/src/server/Page.tsx": inlinePanel
        },
        inRepository
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        `err: props-types:check FAIL  an exported component takes props that are not <Component>Props declared in its file. Write what each line says (${notRead}):`,
        `err: apps/shop/src/web/Shop.component.tsx:1  ${inlineWords("Panel")}`,
        `err: packages/foundation/ui-system/ui/src/Badge.component.tsx:1  ${inlineWords("Panel")}`,
        `err: packages/stock/web/src/Panel.component.tsx:1  ${inlineWords("Panel")}`
      ])
    })
  )

  it.effect(
    "says what to write for each fault",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...packages,
          "packages/stock/web/src/Grid.component.tsx": `import type { WhyProps } from "./Why.props.ts"
type GridProps = { readonly rows: number }
export function ReviewGrid(props: GridProps) { return <b /> }
export function Joined(props: GridProps &
  { readonly extra: string }) { return <b /> }
export function Why(props: WhyProps) { return <b /> }
`
        },
        inRepository
      )
      expect(A.drop(printed(report), 1)).toEqual([
        `err: packages/stock/web/src/Grid.component.tsx:3  ReviewGrid takes GridProps, a type of another name: its props type is named for it, ReviewGridProps, declared in this file (type ReviewGridProps = GridProps where a type is shared), and write ReviewGridProps on its first parameter; ${standard}`,
        `err: packages/stock/web/src/Grid.component.tsx:4  Joined takes its props as GridProps & { readonly extra: string }: declare type JoinedProps = GridProps & { readonly extra: string } in this file, exported or not, and write JoinedProps on its first parameter; ${standard}`,
        `err: packages/stock/web/src/Grid.component.tsx:6  Why takes WhyProps, which another file declares: declare WhyProps in this file, exported or not, and import nothing for it; ${standard}`
      ])
    })
  )

  it("never tells a type built on <Component>Props to be aliased as itself, and asks a nameless default export for a name", () => {
    const sentence: {
      (fault: "Written" | "Misnamed" | "Anonymous", written: string): (component: string) => ReadonlyArray<string>
      (component: string, fault: "Written" | "Misnamed" | "Anonymous", written: string): ReadonlyArray<string>
    } = dual(3, (component: string, fault: "Written" | "Misnamed" | "Anonymous", written: string) =>
      printed(
        render(PropsTypesFinding.propsTypesSentence)([
          PropsTypesFinding.cases.At.make({
            place: "packages/stock/web/src/Panel.component.tsx:3",
            component,
            fault,
            written
          })
        ])
      )
    )
    const folded = (written: string) => [
      `err: packages/stock/web/src/Panel.component.tsx:3  Panel takes ${written}, a type built on PanelProps: write what it adds in the declaration of PanelProps in this file (or give the base type another name), so its first parameter is PanelProps alone; ${standard}`
    ]
    expect(sentence("Panel", "Written", "PanelProps & { readonly extra: string }")).toEqual(
      folded("PanelProps & { readonly extra: string }")
    )
    expect(sentence("Panel", "Misnamed", "Readonly<PanelProps>")).toEqual(folded("Readonly<PanelProps>"))
    // A name that only contains <Component>Props is another type, aliased as usual.
    expect(sentence("Panel", "Misnamed", "SubPanelProps")).toEqual([
      `err: packages/stock/web/src/Panel.component.tsx:3  Panel takes SubPanelProps, a type of another name: its props type is named for it, PanelProps, declared in this file (type PanelProps = SubPanelProps where a type is shared), and write PanelProps on its first parameter; ${standard}`
    ])
    expect(sentence("", "Anonymous", "{ readonly at: number }")).toEqual([
      `err: packages/stock/web/src/Panel.component.tsx:3  the default export is a component with no name, so its props type { readonly at: number } has none to take: name it and its props (export default function Panel(props: PanelProps), with type PanelProps declared in this file); ${standard}`
    ])
  })

  it.effect(
    "refuses a file it cannot read at the place it stopped",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        { ...packages, "packages/stock/web/src/Panel.component.tsx": "export function Panel() { return <div> }\n" },
        inRepository
      )
      expect(report.failed).toBe(true)
      expect(places(report)).toEqual([
        "err: props-types:check FAIL",
        "err: packages/stock/web/src/Panel.component.tsx:1"
      ])
    })
  )

  describe("the ledger", () => {
    const twoInline = `${inlinePanel}export const Other = ({ open }: { readonly open: boolean }) => <div />\n`
    const held: Tree = {
      ...packages,
      [webLedger]: json({ "packages/stock/web/src/Panel.component.tsx": 2 }),
      "packages/stock/web/src/Panel.component.tsx": twoInline
    }

    it.effect(
      "passes a listed file at its number, and says how many files the ledger still lists",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(held, inRepository)
        expect(printed(report)).toEqual([
          `out: props-types:check OK  no new exported component takes props of another type: ledgers/props-types.json still lists 1 file that holds one, each at its number (${notRead})`
        ])
      })
    )

    it.effect(
      "refuses a listed file that gains a place, and shows its places",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          held,
          inRepositoryAfter({
            "packages/stock/web/src/Panel.component.tsx": `${twoInline}export const Third = (p: { readonly a: 1 }) => <i />\n`
          })
        )
        expect(report.failed).toBe(true)
        expect(places(report)).toEqual([
          "err: props-types:check FAIL",
          "err: packages/stock/web/src/Panel.component.tsx",
          "err: packages/stock/web/src/Panel.component.tsx:1",
          "err: packages/stock/web/src/Panel.component.tsx:4",
          "err: packages/stock/web/src/Panel.component.tsx:5"
        ])
      })
    )

    it.effect(
      "asks for the number lowered when a listed file names one component's props, and its line off at none",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const named = yield* inTree(
          held,
          inRepositoryAfter({
            "packages/stock/web/src/Panel.component.tsx": `type PanelProps = { readonly at: number }\nexport function Panel({ at }: PanelProps) { return <div>{at}</div> }\nexport const Other = ({ open }: { readonly open: boolean }) => <div />\n`
          })
        )
        expect(printed(named)).toEqual([
          `err: props-types:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`,
          `err: packages/stock/web/src/Panel.component.tsx  breaks the rule in 1 places, fewer than the 2 ledgers/props-types.json holds it to: lower its number to 1`
        ])
        const clean = yield* inTree(
          held,
          inRepositoryAfter({
            "packages/stock/web/src/Panel.component.tsx": "export function Panel() { return <div /> }\n"
          })
        )
        expect(A.drop(printed(clean), 1)).toEqual([
          `err: packages/stock/web/src/Panel.component.tsx  is listed in ledgers/props-types.json but breaks the rule no more: take its line off`
        ])
      })
    )

    it.effect(
      "refuses an unlisted file, and a line added to the ledger or a number raised above main's",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const unlisted = yield* inTree(
          held,
          inRepositoryAfter({ "packages/stock/web/src/New.component.tsx": inlinePanel })
        )
        expect(places(unlisted)).toEqual([
          "err: props-types:check FAIL",
          "err: packages/stock/web/src/New.component.tsx:1"
        ])
        const raised = yield* inTree(
          held,
          inRepositoryAfter({
            "packages/stock/web/src/New.component.tsx": inlinePanel,
            "packages/stock/web/src/Panel.component.tsx": `${twoInline}export const Third = (p: { readonly a: 1 }) => <i />\n`,
            [webLedger]: json({
              "packages/stock/web/src/New.component.tsx": 1,
              "packages/stock/web/src/Panel.component.tsx": 3
            })
          })
        )
        expect(raised.failed).toBe(true)
        expect(A.drop(printed(raised), 1)).toEqual([
          `err: packages/stock/web/src/New.component.tsx  is in ${webLedger} but not on main: a ledger only loses files. Fix the file instead, or, if its places came from files main lists (a split, or a move git does not see), write its line as { "places": 1, "from": [those files] }`,
          `err: packages/stock/web/src/Panel.component.tsx  is held at 3 in ${webLedger}, above the 2 main holds it to: a number only falls`
        ])
      })
    )
  })
})

layer(Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer)))(
  "the pilot's files",
  (it) => {
    it.effect(
      "PageHeader.component.tsx, Views.component.tsx and KeptNotices.component.tsx pass",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
        const repo = yield* Repo
        const read = yield* Effect.forEach(
          [pageHeaderSource, viewsSource, keptNoticesSource],
          (file) =>
            Effect.map(repo.text(repo.join(repo.root, file)), (source) => {
              const found = readPropsTypes({ file, source })
              return [file, A.length(foundIn(found)), O.isSome(stoppedIn(found))] as const
            }),
          { concurrency: 1 }
        )
        expect(read).toEqual([
          [pageHeaderSource, 0, false],
          [viewsSource, 0, false],
          [keptNoticesSource, 0, false]
        ])
      })
    )
  }
)
