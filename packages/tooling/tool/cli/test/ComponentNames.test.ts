/**
 * The component-names law: a screen declares one component, named for its stem, and every component a component file
 * exports starts with its stem. Each refused form at its file and line with its sentence, the forms that pass (the
 * false positives the design and the critic name among them), what is not read, the pilot's real files, and the
 * ledger that only shrinks.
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
import { ComponentNamesFinding, componentNames, componentNamesRead } from "../src/commands/Laws/ComponentNames.check.ts"
import { foundIn } from "../src/commands/Laws/internal/budget.ts"
import type { NameFault } from "../src/commands/Laws/internal/componentNamesCode.ts"
import { ComponentNamesAt, namedFileOf, readComponentNames } from "../src/commands/Laws/internal/componentNamesCode.ts"
import { UiPackage } from "../src/commands/Laws/internal/uiPackages.ts"
import { keptNoticesSource, noticesFolder, pageHeaderSource, viewsSource } from "./support/rootSources.ts"
import { stoppedIn } from "./support/shapes.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

/** Each place one source holds, for a file of that name: its line, the name at fault and the fault. */
const placesOf = (file: string) => (source: string) =>
  A.map(
    foundIn(readComponentNames({ file, source })),
    ComponentNamesAt.$match({
      Missing: ({ line }) => `${line}  missing`,
      Named: ({ component, fault, line }) => `${line} ${component} ${fault}`
    })
  )

/** Each place a web package's screen holds. */
const inScreen = placesOf("packages/stock/web/src/Items/ItemsPage.screen.tsx")

/** Each place a web package's component file holds. */
const inComponent = placesOf("packages/stock/web/src/Items/ItemsTable.component.tsx")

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
const webLedger = "packages/stock/web/ledgers/component-names.json"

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
  const found = yield* componentNames()
  return render(ComponentNamesFinding.componentNamesSentence)(found)
})

const inRepository = inRepositoryAfter({})

/** Each printed line up to its place: the stream and the file, with its line where there is one. */
const places = (report: Report) =>
  A.map(printed(report), (line) => O.getOrElse(A.head(Str.split("  ")(line)), () => line))

const notRead =
  ".screen.tsx and .component.tsx files in UI package source and scratchpad experiment source are read but tests and the kit's vendored folders; the files in ledgers/component-names.json are listed"

const see = "see docs/standards/building-screens.md"

const secondWords = ({ name, stem }: { readonly name: string; readonly stem: string }) =>
  `${name} is a second component in the screen: a .screen.tsx declares one component, ${stem}, so move ${name} to a .component.tsx of its module and name it for that file's stem (a helper that is no component is named in lower case); ${see}`

/** Where a skeleton named for the screen it sits in goes. */
const screenHome = (name: string) =>
  `${name} stands in for the screen, and a screen's skeleton is a component file of its own in the screen's module, named for the screen: move it to ${name}.component.tsx there, exporting ${name}`

/** Where any other skeleton goes: both homes, for the person to choose. */
const bothHomes = (name: string) =>
  `a skeleton that stands in for a component is <Component>Skeleton in that component's file (PageHeaderSkeleton in PageHeader.component.tsx), and one that stands in for a screen is a component file of its own in the screen's module, named for the screen (ReviewStepSkeleton.component.tsx exports ReviewStepSkeleton): move ${name} to the one it stands in for`

/** A screen with its one component and a second beside it. */
const twoInScreen = "function Row() { return <tr /> }\nexport function ItemsPage() { return <table><Row /></table> }\n"

describe("laws component-names", () => {
  describe("a screen", () => {
    it("refuses a second component, exported or not, a capitalised function that returns text among them", () => {
      const source = `function Row() { return <tr /> }
export function Header() { return <thead /> }
function EventDate(props: { readonly at: number }) { return String(props.at) }
const NameCell = ({ name }: { readonly name: string }) => <td>{name}</td>
const Kept = memo(function Kept() { return <p /> })
export function ItemsPage() { return <table><Header /><Row /></table> }
const columns = [{ cell: NameCell }]
`
      expect(inScreen(source)).toEqual([
        "1 Row Second",
        "2 Header Second",
        "3 EventDate Second",
        "4 NameCell Second",
        "5 Kept Second"
      ])
    })

    it("refuses a module-level constant the screen draws as JSX, lazyScreen(…), React.lazy(…) or an alias, and passes one it never draws", () => {
      const source = `const MatchStep = lazyScreen(loadChunk(() => import("./MatchStep.screen.tsx")))
const Menu = React.lazy(() => import("./Menu.tsx"))
const Handed = lazyScreen(loadChunk(() => import("./Other.screen.tsx")))
const Title = CardTitle
export function ItemsPage() { return <><MatchStep /><Menu /><Title /></> }
export const later = Handed
`
      expect(inScreen(source)).toEqual(["1 MatchStep Constant", "2 Menu Constant", "4 Title Constant"])
    })

    it("refuses a screen whose one component is not named for its stem, or leaves under another name, and one with none", () => {
      expect(inScreen("function Helper() { return <b /> }\nexport function ItemsList() { return <ul /> }\n")).toEqual([
        "1 Helper Second",
        "2 ItemsList Unnamed"
      ])
      expect(inScreen("function ItemsPage() { return <main /> }\nexport { ItemsPage as Items }\n")).toEqual([
        "1 Items Unnamed"
      ])
      expect(inScreen("export const items = 3\n")).toEqual(["1  missing"])
      expect(inScreen("export default function () { return <main /> }\n")).toEqual(["1  Unnamed"])
    })

    it("passes its one component named for the stem: exported, default-exported, memo, or not exported at all", () => {
      expect(inScreen("export function ItemsPage() { return <main /> }\n")).toEqual([])
      expect(inScreen("export default function ItemsPage() { return <main /> }\n")).toEqual([])
      expect(
        inScreen("function ItemsPage() { return <main /> }\nexport { ItemsPage }\nexport default ItemsPage\n")
      ).toEqual([])
      expect(inScreen("export const ItemsPage = memo(() => <main />)\n")).toEqual([])
    })

    it("passes what is no component of the file: a lower-case helper, a value it never draws, a re-export, a component in a comment or a string", () => {
      const source = `export { Panel } from "./Panel.component.tsx"
import { Badge } from "@x/ui/Badge.component.tsx"
// function Commented() { return <b /> }
const words = "function Quoted() { return <b /> }"
const Limit = 3
const RowScope = ScopedAtom.make(() => Atom.make(0))
function renderRow(at: number) { return <tr key={at} /> }
export function ItemsPage() {
  return <table><Badge />{renderRow(Limit)}{words}</table>
}
`
      expect(inScreen(source)).toEqual([])
    })

    it("refuses a function component declared inside the screen's component, at any depth: a function, an arrow, memo and forwardRef", () => {
      const source = `export function ItemsPage() {
  function Inner() { return <i /> }
  const Cell = () => <td />
  const Kept = memo(function Kept() { return <p /> })
  const Field = forwardRef<HTMLInputElement, FieldProps>((props, ref) => <input ref={ref} />)
  function Deeper() {
    const Deepest = () => <b />
    return <Deepest />
  }
  return <table><Inner /><Cell /><Kept /><Field /><Deeper /></table>
}
`
      expect(inScreen(source)).toEqual([
        "2 Inner Nested",
        "3 Cell Nested",
        "4 Kept Nested",
        "5 Field Nested",
        "6 Deeper Nested",
        "7 Deepest Nested"
      ])
    })

    it("refuses memo or forwardRef around another component, made inside the screen's component and drawn", () => {
      const source = `export function ItemsPage() {
  const Kept = memo(Inner)
  const Field = React.forwardRef(Input)
  return <table><Kept /><Field /></table>
}
`
      expect(inScreen(source)).toEqual(["2 Kept Nested", "3 Field Nested"])
    })

    it("refuses a component declared inside any function of the screen, a lower-case helper at its top among them", () => {
      const source = `function columnsOf() {
  const Cell = () => <td />
  return [Cell]
}
export function ItemsPage() { return <table /> }
`
      expect(inScreen(source)).toEqual(["2 Cell Nested"])
    })

    it("passes what is no component inside the screen's component: a constant of another value drawn as JSX, a lower-case helper, a capitalised value never drawn", () => {
      const source = `export function ItemsPage({ open }: ItemsPageProps) {
  const Icon = open ? ChevronDown : ChevronRight
  const Lazy = lazyScreen(loadChunk(() => import("./Other.screen.tsx")))
  const renderRow = (at: number) => <tr key={at} />
  function cell() { return <td /> }
  const Limit = 3
  const Format = (at: number) => String(at)
  return <table><Icon /><Lazy />{renderRow(Limit)}{cell()}{Format(Limit)}</table>
}
`
      expect(inScreen(source)).toEqual([])
    })

    it("refuses a screen's skeleton beside it, and one inside its component: a screen declares nothing but its one component", () => {
      expect(
        inScreen(
          "export function ItemsPage() { return <main /> }\nexport function ItemsPageSkeleton() { return <div /> }\n"
        )
      ).toEqual(["2 ItemsPageSkeleton Second"])
      expect(
        inScreen(
          "export function ItemsPage() {\n  const ItemsPageSkeleton = () => <div />\n  return <ItemsPageSkeleton />\n}\n"
        )
      ).toEqual(["2 ItemsPageSkeleton Nested"])
    })
  })

  describe("a component file", () => {
    it("refuses an exported component that does not start with the stem, by its declared name or the name it leaves under", () => {
      const source = `export function ItemsTable() { return <table /> }
export function TableRow() { return <tr /> }
const ItemsTableCell = () => <td />
const Later = () => <tfoot />
export { ItemsTableCell as Cell, Later as ItemsTableFoot }
export const Field = forwardRef<HTMLInputElement, FieldProps>((props, ref) => <input ref={ref} />)
`
      expect(inComponent(source)).toEqual(["2 TableRow Prefix", "3 Cell Prefix", "4 Later Prefix", "6 Field Prefix"])
    })

    it("passes a component declared inside one of its functions: its rule binds the exports, which are at the top", () => {
      const source = `export function ItemsTable() {
  function Row() { return <tr /> }
  const Cell = memo(() => <td />)
  return <table><Row /><Cell /></table>
}
`
      expect(inComponent(source)).toEqual([])
    })

    it("passes the compound spelled flat, a skeleton named for the stem, a default export named for it, and components it does not export", () => {
      const source = `const MatchStep = lazyScreen(loadChunk(() => import("./MatchStep.screen.tsx")))
function Bar() { return <span /> }
function PageSkeleton() { return <div><Bar /></div> }
export function ItemsTable() { return <table><MatchStep /><PageSkeleton /></table> }
export function ItemsTableToolbar() { return <div /> }
export const ItemsTableFilters = memo(() => <div />)
export function ItemsTableSkeleton() { return <div /> }
export default ItemsTable
`
      expect(inComponent(source)).toEqual([])
    })

    it("refuses a skeleton that does not start with the stem, and a default export with no name", () => {
      expect(inComponent("export function TableSkeleton() { return <div /> }\n")).toEqual(["1 TableSkeleton Prefix"])
      expect(inComponent("export default () => <table />\n")).toEqual(["1  Prefix"])
    })

    it("takes the stem from the file's name, not its folder", () => {
      expect(namedFileOf("packages/catalog/web/src/Notices/KeptNotices.component.tsx")).toEqual(
        O.some({ kind: "component", stem: "KeptNotices" })
      )
      expect(namedFileOf("packages/catalog/web/src/ItemsPage.screen.tsx")).toEqual(
        O.some({ kind: "screen", stem: "ItemsPage" })
      )
      expect(
        placesOf("packages/stock/web/src/Notices/KeptNotices.component.tsx")(
          "export function Notices() { return <p /> }\n"
        )
      ).toEqual(["1 Notices Prefix"])
    })
  })

  it("reads named screens and components in UI package and experiment source", () => {
    const read = componentNamesRead([
      UiPackage.make({ dir: "packages/stock/web/", layer: "web", folder: "packages/stock/web/" }),
      UiPackage.make({
        dir: "packages/foundation/ui-system/ui/",
        layer: "library",
        folder: "packages/foundation/ui-system/ui/"
      }),
      UiPackage.make({ dir: "apps/shop/", layer: "app", folder: "apps/shop/src/web/" })
    ])
    expect(read("packages/stock/web/src/Items/ItemsPage.screen.tsx")).toBe(true)
    expect(read("packages/stock/web/src/internal/Row.component.tsx")).toBe(true)
    expect(read("apps/shop/src/web/pages/Shop.screen.tsx")).toBe(true)
    expect(read("scratchpad/experiments/probe/Probe.screen.tsx")).toBe(true)
    expect(read("scratchpad/experiments/probe/parts/Row.component.tsx")).toBe(true)
    expect(read("scratchpad/experiments/probe/parts.tsx")).toBe(false)
    expect(read("scratchpad/experiments/probe/test/Probe.screen.tsx")).toBe(false)
    expect(read("packages/stock/web/src/internal/parts.tsx")).toBe(false)
    expect(read("packages/foundation/ui-system/ui/src/Theme.tsx")).toBe(false)
    expect(read("apps/shop/src/web/main.tsx")).toBe(false)
    expect(read("packages/stock/web/test/Items.screen.tsx")).toBe(false)
    expect(read("packages/stock/web/src/Items.screen.test.tsx")).toBe(false)
    expect(read("packages/stock/web/src/__tests__/Items.screen.tsx")).toBe(false)
    expect(read("apps/shop/src/web/test/Shop.screen.tsx")).toBe(false)
    expect(read("packages/stock/host/src/Page.screen.tsx")).toBe(false)
    // A UI package's folder is the whole package (uiPackages.ts), but the law reads its src/ alone.
    expect(read("packages/stock/web/stories/Items.screen.tsx")).toBe(false)
    expect(read("packages/foundation/ui-system/ui/scripts/Badge.component.tsx")).toBe(false)
    expect(read("apps/shop/src/server/Page.screen.tsx")).toBe(false)
    expect(read("packages/foundation/ui-system/ui/src/components/button.component.tsx")).toBe(false)
    expect(read("packages/foundation/ui-system/ui/src/hooks/use-mobile.component.tsx")).toBe(false)
  })

  it.effect(
    "refuses a new second component at its file and line, and reads only the UI packages' screens and component files",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          ...packages,
          "packages/stock/web/src/Items/ItemsPage.screen.tsx": twoInScreen,
          "packages/stock/web/src/Items/parts.tsx": "export function Anything() { return <b /> }\n",
          "packages/stock/web/test/Items/ItemsPage.screen.tsx": twoInScreen,
          "packages/stock/host/src/ItemsPage.screen.tsx": twoInScreen,
          "packages/foundation/ui-system/ui/src/components/ItemsPage.screen.tsx": twoInScreen,
          "packages/foundation/ui-system/ui/src/Badge.component.tsx": "export function Pill() { return <b /> }\n",
          "apps/shop/src/web/ItemsPage.screen.tsx": twoInScreen,
          "apps/shop/src/server/ItemsPage.screen.tsx": twoInScreen
        },
        inRepository
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        `err: component-names:check FAIL  a screen declares a second component or one not named for its file, or a component file exports a component that does not start with its stem. Write what each line says (${notRead}):`,
        `err: apps/shop/src/web/ItemsPage.screen.tsx:1  ${secondWords({ name: "Row", stem: "ItemsPage" })}`,
        `err: packages/foundation/ui-system/ui/src/Badge.component.tsx:1  Pill is exported from Badge.component.tsx, whose exported components are a compound spelled flat, each Badge or starting with it: name it Badge<Part>, or move it to a .component.tsx named for it; ${see}`,
        `err: packages/stock/web/src/Items/ItemsPage.screen.tsx:1  ${secondWords({ name: "Row", stem: "ItemsPage" })}`
      ])
    })
  )

  it("says what to write for each fault", () => {
    const sentence: {
      (fault: NameFault, stem: string): (component: string) => ReadonlyArray<string>
      (component: string, fault: NameFault, stem: string): ReadonlyArray<string>
    } = dual(3, (component: string, fault: NameFault, stem: string) =>
      printed(
        render(ComponentNamesFinding.componentNamesSentence)([
          ComponentNamesFinding.cases.At.make({ place: "packages/stock/web/src/a.tsx:3", stem, component, fault })
        ])
      )
    )
    expect(sentence("MatchStep", "Constant", "ImportPage")).toEqual([
      `err: packages/stock/web/src/a.tsx:3  MatchStep is a constant the screen draws as JSX, so it is a second component: a .screen.tsx declares ImportPage alone, so draw a component by the name it is imported under, and one loaded lazily through a component that takes it as a prop (LazyScreen, goals/ui-grammar step 12), never through a constant of the screen's; ${see}`
    ])
    expect(sentence("PeoplePage", "Unnamed", "People")).toEqual([
      `err: packages/stock/web/src/a.tsx:3  PeoplePage is the screen's one component, but a screen's component is named for its file: name it People, and export it under that name alone, or name the file PeoplePage.screen.tsx; ${see}`
    ])
    expect(sentence("", "Unnamed", "People")).toEqual([
      `err: packages/stock/web/src/a.tsx:3  the screen's component is a default export with no name: name it People, for its file; ${see}`
    ])
    expect(sentence("", "Missing", "People")).toEqual([
      `err: packages/stock/web/src/a.tsx:3  the screen declares no component: a .screen.tsx declares one, named for its file, People; ${see}`
    ])
    expect(sentence("TableSkeleton", "Prefix", "Skeletons")).toEqual([
      `err: packages/stock/web/src/a.tsx:3  TableSkeleton is a skeleton exported from Skeletons.component.tsx, whose exported components each start with Skeletons: ${bothHomes("TableSkeleton")}; ${see}`
    ])
    expect(sentence("Row", "Second", "ItemsPage")).toEqual([
      `err: packages/stock/web/src/a.tsx:3  ${secondWords({ name: "Row", stem: "ItemsPage" })}`
    ])
    expect(sentence("ItemsPageSkeleton", "Second", "ItemsPage")).toEqual([
      `err: packages/stock/web/src/a.tsx:3  ItemsPageSkeleton is a skeleton, a second component in the screen: a .screen.tsx declares one component, ItemsPage. ${screenHome("ItemsPageSkeleton")}; ${see}`
    ])
    expect(sentence("TableSkeleton", "Second", "ItemsPage")).toEqual([
      `err: packages/stock/web/src/a.tsx:3  TableSkeleton is a skeleton, a second component in the screen: a .screen.tsx declares one component, ItemsPage. ${bothHomes("TableSkeleton")}; ${see}`
    ])
    expect(sentence("Cell", "Nested", "ItemsPage")).toEqual([
      `err: packages/stock/web/src/a.tsx:3  Cell is a component declared inside a function of the screen, so it is a second component, made anew on every draw, which loses its state: a .screen.tsx declares one component, ItemsPage, so move Cell to the top of Cell.component.tsx in the screen's module and import it from there (a helper that is no component is named in lower case); ${see}`
    ])
    expect(sentence("ItemsPageSkeleton", "Nested", "ItemsPage")).toEqual([
      `err: packages/stock/web/src/a.tsx:3  ItemsPageSkeleton is a skeleton declared inside a function of the screen, so it is a second component, made anew on every draw: a .screen.tsx declares one component, ItemsPage. ${screenHome("ItemsPageSkeleton")}; ${see}`
    ])
    expect(sentence("", "Prefix", "Panel")).toEqual([
      `err: packages/stock/web/src/a.tsx:3  the default export is a component with no name: name it Panel, or a name that starts with Panel; ${see}`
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
        "err: component-names:check FAIL",
        "err: packages/stock/web/src/Panel.component.tsx:1"
      ])
    })
  )

  describe("the ledger", () => {
    const threeInScreen = `function Head() { return <thead /> }\n${twoInScreen}`
    const held: Tree = {
      ...packages,
      [webLedger]: json({ "packages/stock/web/src/Items/ItemsPage.screen.tsx": 2 }),
      "packages/stock/web/src/Items/ItemsPage.screen.tsx": threeInScreen
    }

    it.effect(
      "passes a listed file at its number, and says how many files the ledger still lists",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(held, inRepository)
        expect(printed(report)).toEqual([
          `out: component-names:check OK  no new component is named against its file: ledgers/component-names.json still lists 1 file that holds one, each at its number (${notRead})`
        ])
      })
    )

    it.effect(
      "refuses a listed file that gains a place, and shows its places",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          held,
          inRepositoryAfter({
            "packages/stock/web/src/Items/ItemsPage.screen.tsx": `function Foot() { return <tfoot /> }\n${threeInScreen}`
          })
        )
        expect(report.failed).toBe(true)
        expect(places(report)).toEqual([
          "err: component-names:check FAIL",
          "err: packages/stock/web/src/Items/ItemsPage.screen.tsx",
          "err: packages/stock/web/src/Items/ItemsPage.screen.tsx:1",
          "err: packages/stock/web/src/Items/ItemsPage.screen.tsx:2",
          "err: packages/stock/web/src/Items/ItemsPage.screen.tsx:3"
        ])
      })
    )

    it.effect(
      "asks for the number lowered when a listed file moves one component out, and its line off at none",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const moved = yield* inTree(
          held,
          inRepositoryAfter({ "packages/stock/web/src/Items/ItemsPage.screen.tsx": twoInScreen })
        )
        expect(printed(moved)).toEqual([
          `err: component-names:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`,
          `err: packages/stock/web/src/Items/ItemsPage.screen.tsx  breaks the rule in 1 places, fewer than the 2 ledgers/component-names.json holds it to: lower its number to 1`
        ])
        const clean = yield* inTree(
          held,
          inRepositoryAfter({
            "packages/stock/web/src/Items/ItemsPage.screen.tsx": "export function ItemsPage() { return <main /> }\n"
          })
        )
        expect(A.drop(printed(clean), 1)).toEqual([
          `err: packages/stock/web/src/Items/ItemsPage.screen.tsx  is listed in ledgers/component-names.json but breaks the rule no more: take its line off`
        ])
      })
    )

    it.effect(
      "refuses an unlisted file, and a line added to the ledger or a number raised above main's",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const unlisted = yield* inTree(
          held,
          inRepositoryAfter({
            "packages/stock/web/src/Stock/StockPage.screen.tsx": "export function Other() { return <b /> }\n"
          })
        )
        expect(places(unlisted)).toEqual([
          "err: component-names:check FAIL",
          "err: packages/stock/web/src/Stock/StockPage.screen.tsx:1"
        ])
        const raised = yield* inTree(
          held,
          inRepositoryAfter({
            "packages/stock/web/src/Stock/StockPage.screen.tsx": "export function Other() { return <b /> }\n",
            "packages/stock/web/src/Items/ItemsPage.screen.tsx": `function Foot() { return <tfoot /> }\n${threeInScreen}`,
            [webLedger]: json({
              "packages/stock/web/src/Items/ItemsPage.screen.tsx": 3,
              "packages/stock/web/src/Stock/StockPage.screen.tsx": 1
            })
          })
        )
        expect(raised.failed).toBe(true)
        expect(A.drop(printed(raised), 1)).toEqual([
          `err: packages/stock/web/src/Items/ItemsPage.screen.tsx  is held at 3 in ${webLedger}, above the 2 main holds it to: a number only falls`,
          `err: packages/stock/web/src/Stock/StockPage.screen.tsx  is in ${webLedger} but not on main: a ledger only loses files. Fix the file instead, or, if its places came from files main lists (a split, or a move git does not see), write its line as { "places": 1, "from": [those files] }`
        ])
      })
    )
  })
})

layer(Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer)))(
  "the pilot's files",
  (it) => {
    it.effect(
      "PageHeader.component.tsx, Views.component.tsx and every screen and component file of Notices/ pass",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
        const repo = yield* Repo
        const inNotices = yield* repo.files(repo.join(repo.root, noticesFolder))
        const named = A.filter(
          A.map(inNotices, (file) => repo.relative(file, repo.root)),
          (file) => O.isSome(namedFileOf(file))
        )
        // The folder holds at least the pilot's KeptNotices, so the check below is never of nothing.
        expect(A.contains(named, keptNoticesSource)).toBe(true)
        const read = yield* Effect.forEach(
          A.dedupe([pageHeaderSource, viewsSource, ...named]),
          (file) =>
            Effect.map(repo.text(repo.join(repo.root, file)), (source) => {
              const found = readComponentNames({ file, source })
              return [file, A.length(foundIn(found)), O.isSome(stoppedIn(found))] as const
            }),
          { concurrency: 1 }
        )
        expect(A.filter(read, ([, found, unread]) => found > 0 || unread)).toEqual([])
      })
    )
  }
)
