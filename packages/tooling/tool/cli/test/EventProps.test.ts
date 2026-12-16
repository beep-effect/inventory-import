/**
 * The law of event props: which props it reads (a `...Props` type, in a `.ts` file too, and a component's first
 * parameter's type), which types pass (a function, an optional one, one the file declares under another name, an
 * indexed access into a type the file declares, an imported name it cannot follow) and which are refused (an atom, with
 * the words that say to name the prop for it; any other type that is not a function), what is not a prop (a state's
 * fields, an atom family's input, an option bag, `onboarding`), which files it reads, the real files it is held to,
 * and the ledger that only shrinks.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { Report } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import { EventPropsFinding, eventProps, eventPropsLedger } from "../src/commands/Laws/EventProps.check.ts"
import { foundIn } from "../src/commands/Laws/internal/budget.ts"
import { EventPropName, readEventProps } from "../src/commands/Laws/internal/eventPropsCode.ts"
import { parsedAs } from "../src/commands/Laws/internal/tryCode.ts"
import { uiComponentsOf, uiComponentsWithPropsOf } from "../src/commands/Laws/internal/uiComponentsCode.ts"
import { noticesFolder, pageHeaderSource, reviewPropsSource, viewsSource } from "./support/rootSources.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

/** Each refused prop of a source, as `line prop kind`. */
const atIn = (input: { readonly file: string; readonly source: string }) =>
  A.map(foundIn(readEventProps(input)), ({ kind, line, prop }) => `${line} ${prop} ${kind}`)

/** Each refused prop of a source in a `.tsx` file. */
const at = (source: string) => atIn({ file: "packages/x/src/a.tsx", source })

/** The workspaces of a small repository: a slice's web package, a domain, the kit and an app. */
const workspaces: Tree = {
  "package.json": json({ name: "root", workspaces: ["apps/*", "packages/*", "packages/foundation/*/*"] }),
  "packages/web/package.json": json({ name: "@x/web", beep: { family: "context", layer: "web" } }),
  "packages/domain/package.json": json({ name: "@x/domain", beep: { family: "context", layer: "domain" } }),
  "packages/foundation/ui-system/ui/package.json": json({
    name: "@x/ui",
    beep: { family: "ui-system", layer: "library" }
  }),
  "apps/shop/package.json": json({ name: "@x/shop" })
}

// git answers "every file git would commit", and the ledger is compared with main: main holds what `inTree` wrote
// (an empty ledger unless the tree has one), and `after` is the branch's change.
const inRepositoryAfter = Effect.fn("inRepositoryAfter")(function* (
  after: Tree
): Effect.fn.Return<Report, RepoError, Repo> {
  const repo = yield* Repo
  const here = (path: string) => repo.join(repo.root, path)
  if (!(yield* repo.exists(here(eventPropsLedger)))) yield* repo.write(here(eventPropsLedger), json({}))
  yield* onMain()
  yield* Effect.forEach(R.toEntries(after), ([file, text]) => repo.write(here(file), text), {
    concurrency: 1,
    discard: true
  })
  const found = yield* eventProps()
  return render(EventPropsFinding.eventPropsSentence)(found)
})

const inRepository = inRepositoryAfter({})

/** Each printed line up to its place: the stream and the file, with its line where there is one. */
const places = (report: Report) =>
  A.map(printed(report), (line) => O.getOrElse(A.head(Str.split("  ")(line)), () => line))

const notRead =
  "UI package source (a package's src/, an app's src/web/) and scratchpad experiment source are read, with tests and the kit's vendored folders left out; the files in ledgers/event-props.json are listed"

const clean = `out: event-props:check OK  every prop named on<X> is a function (${notRead})`

const refused = "err: event-props:check FAIL"

const atomWords = ({ prop, written }: { readonly prop: string; readonly written: string }) =>
  `the prop ${prop} takes an atom (${written}), and a prop named on<X> is a function the component calls when something happens: name the prop for the atom it takes, or give it a function type; see docs/standards/building-screens.md`

const notFunctionWords = ({ prop, written }: { readonly prop: string; readonly written: string }) =>
  `the prop ${prop} is not a function (${written}), and a prop named on<X> is a function the component calls when something happens: give it a function type ((…) => void), or name it for the value it holds; see docs/standards/building-screens.md`

/** A props type in a `.ts` file, as the review region's are declared: two atoms named on<X>, and one named for its atom. */
const atomProps = `import type * as Atom from "effect/reactivity/Atom"
export type RegionProps = {
  readonly rows: Atom.Atom<ReadonlyArray<string>>
  readonly onState: Atom.Writable<unknown, number>
  readonly onAct?: Atom.Writable<unknown, string>
  readonly onImport: (rows: ReadonlyArray<string>) => void
}
`

describe("laws event-props", () => {
  it("names an event prop by on and a capital letter, never onboarding or online", () => {
    expect(
      A.filter(["onSave", "onX", "on", "onboarding", "online", "once", "Onward", "son"], EventPropName.is)
    ).toEqual(["onSave", "onX"])
  })

  it("refuses an atom named on<X> in a props type of a .ts file, and passes one named for its atom", () => {
    expect(atIn({ file: "packages/x/src/internal/props.ts", source: atomProps })).toEqual([
      "4 onState Atom",
      "5 onAct Atom"
    ])
  })

  it("refuses each atom type of the three atom modules, through a namespace or a name picked out of one", () => {
    const source = `import * as Atom from "effect/reactivity/Atom"
import * as AtomRef from "effect/reactivity/AtomRef"
import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import type { Writable } from "effect/reactivity/Atom"
interface ListProps {
  onA: Atom.Atom<number>
  onB: Atom.Writable<number>
  onC: Atom.AtomRuntime<never>
  onD: Atom.AtomResultFn<void, number>
  onE: AtomRef.AtomRef<number>
  onF: AtomRef.ReadonlyRef<number>
  onG: AtomRef.Collection<number>
  onH: ScopedAtom.ScopedAtom<Atom.Atom<number>>
  onI: Writable<number>
  onJ: Atom.Writable<number> | undefined
  onK: (() => void) | Atom.Atom<number>
}
`
    expect(at(source)).toEqual([
      "6 onA Atom",
      "7 onB Atom",
      "8 onC Atom",
      "9 onD Atom",
      "10 onE Atom",
      "11 onF Atom",
      "12 onG Atom",
      "13 onH Atom",
      "14 onI Atom",
      "15 onJ Atom",
      "16 onK Atom"
    ])
  })

  it("gives atoms precedence in compound types and distinguishes a callable union from a callable intersection", () => {
    const source = `import * as Atom from "effect/reactivity/Atom"
type Callback = () => void
type ItemProps = {
  onUnion: Callback | string
  onIntersection: Callback & { readonly label: string }
  onOptional: Callback | null | undefined
  onEmpty: null | undefined
  onAtomUnion: string | Atom.Writable<number>
  onAtomIntersection: Callback & Atom.Writable<number>
}
`
    expect(at(source)).toEqual([
      "4 onUnion NotFunction",
      "7 onEmpty NotFunction",
      "8 onAtomUnion Atom",
      "9 onAtomIntersection Atom"
    ])
  })

  it("refuses every other type that is not a function", () => {
    const source = `type ItemProps = {
  onA: boolean
  onB: string
  onC: "open"
  onD: ReadonlyArray<string>
  onE: readonly string[]
  onF: { readonly at: number }
  onG: [number, number]
  onH: unknown
  onI: Shape
  onJ
  onK: Shape["at"]
}
interface Shape { readonly at: number }
`
    expect(at(source)).toEqual([
      "2 onA NotFunction",
      "3 onB NotFunction",
      "4 onC NotFunction",
      "5 onD NotFunction",
      "6 onE NotFunction",
      "7 onF NotFunction",
      "8 onG NotFunction",
      "9 onH NotFunction",
      "10 onI NotFunction",
      "11 onJ NotFunction",
      "12 onK NotFunction"
    ])
  })

  it("refuses an array and a global generic that is never called, judges Readonly<T> by its T, and reads the file's own name first", () => {
    const source = `import * as Atom from "effect/reactivity/Atom"
type ItemProps = {
  onA: string[]
  onB: Array<string>
  onC: Record<string, number>
  onD: Promise<void>
  onE: ReadonlySet<string>
  onF: ReadonlyMap<string, number>
  onG: Readonly<Atom.Writable<number>>
  onH: Readonly<string[]>
  onI: NonNullable<(() => void) | undefined>
  onJ: Partial<Ready>
  onK: Box
}
interface Ready { (): void }
interface Box { readonly at: number }
`
    expect(at(source)).toEqual([
      "3 onA NotFunction",
      "4 onB NotFunction",
      "5 onC NotFunction",
      "6 onD NotFunction",
      "7 onE NotFunction",
      "8 onF NotFunction",
      "9 onG Atom",
      "10 onH NotFunction",
      "13 onK NotFunction"
    ])
    expect(at("interface Record { (): void }\ntype ItemProps = { onA: Record }\n")).toEqual([])
  })

  it("reads the props literal inside Readonly, Partial, Required and PropsWithChildren, bare or React.-qualified", () => {
    const source = `import type * as React from "react"
import type { PropsWithChildren } from "react"
export function A(props: Readonly<{ onA: boolean }>) { return <div /> }
export function B(props: React.PropsWithChildren<{ onB: string }>) { return <div /> }
export function C(props: PropsWithChildren<{ onC: number; onFine: () => void }>) { return <div /> }
type DProps = Partial<{ onD: boolean }>
type EProps = Required<Readonly<{ onE: string }>>
`
    expect(at(source)).toEqual([
      "3 onA NotFunction",
      "4 onB NotFunction",
      "5 onC NotFunction",
      "6 onD NotFunction",
      "7 onE NotFunction"
    ])
  })

  it("passes a function in each form it is written, and an alias or an indexed access the file declares", () => {
    const source = `type Save = (value: string) => void
type Saved = Save
type CellFormProps = { readonly onSave: (value: string) => void }
interface Callable { (): void }
type ItemProps = {
  onA: () => void
  onB?: () => void
  onC: (() => void) | undefined
  onD: ((value: string) => void) | null
  onE: Saved
  onF: CellFormProps["onSave"]
  onG: Callable
  onH: { (): void }
  onI(): void
  onJ: Save & { readonly label: string }
}
`
    expect(at(source)).toEqual([])
  })

  it("follows local props through wrappers and reads an indexed member from the second intersection part", () => {
    const source = `type Identity = { id: string }
interface Actions { save: () => void; pending: boolean }
type Combined = Identity & Actions
type EventFields = { onSave: Combined["save"]; onPending: Combined["pending"] }
type ScreenProps = Readonly<(EventFields & Identity)>
`
    expect(at(source)).toEqual(["4 onPending NotFunction"])
  })

  it("passes a type the file does not declare, which it cannot follow: an imported handler, a type parameter, typeof", () => {
    const source = `import type * as React from "react"
import type { Handler } from "./handlers.ts"
type ItemProps<F> = {
  onA: React.MouseEventHandler<HTMLButtonElement>
  onB: Handler
  onC: F
  onD: typeof console.log
  onE: Missing["onSave"]
}
`
    expect(at(source)).toEqual([])
  })

  it("reads a component's own props: an inline literal, an intersection, and a type the file declares under any name", () => {
    const source = `type Shared = { onShared: boolean }
type Extra = { readonly onExtra: string }
export function Inline({ onOpen }: { onOpen: boolean }) { return <div /> }
export const Joined = (props: Shared & { onJoin: number }) => <div />
export function Named(props: Extra) { return <div /> }
`
    expect(at(source)).toEqual([
      "1 onShared NotFunction",
      "2 onExtra NotFunction",
      "3 onOpen NotFunction",
      "4 onJoin NotFunction"
    ])
  })

  it("does not read what is not a props type: a state's fields, an atom family's input, an option bag, a form's error map", () => {
    const source = `import * as Atom from "effect/reactivity/Atom"
import * as O from "effect/Option"
export interface Draft { readonly onScreen: boolean }
type RegionInput = { readonly onState: Atom.Writable<unknown, number>; readonly onAct: Atom.Writable<unknown, string> }
type ErrorMap = { readonly onSubmit?: string; readonly onServer?: string }
export const shown = O.match(O.none(), { onNone: () => 0, onSome: (n: number) => n })
export const row = { onHand: 4 }
export const onboarding = true
function render(props: { onX: boolean }) { return props }
`
    expect(at(source)).toEqual([])
  })

  it("holds one refused prop once, read through its Props name and its component", () => {
    const source = `type PanelProps = { readonly onOpen: boolean }
export function Panel(props: PanelProps) { return <div /> }
export function Other(props: PanelProps) { return <div /> }
`
    expect(at(source)).toEqual(["1 onOpen NotFunction"])
  })

  it("hands a component's first parameter's type node beside what the finder gives, and none where it has no type", () => {
    const source = `export function Panel(props: { onOpen: () => void }) { return <div /> }
export const Bare = () => <span />
const Ref = forwardRef<HTMLDivElement, RefProps>((props, ref) => <div ref={ref} />)
`
    const program = O.getOrThrow(parsedAs({ file: "a.tsx", source }).program)
    const found = uiComponentsWithPropsOf({ program, source })
    expect(A.map(found, ({ component }) => component)).toEqual(uiComponentsOf({ program, source }))
    expect(
      A.map(found, ({ propsNode }) =>
        O.match(propsNode, { onNone: () => "none", onSome: (node) => Str.slice(node.start, node.end)(source) })
      )
    ).toEqual(["{ onOpen: () => void }", "none", "RefProps"])
  })

  describe("in a repository", () => {
    it.effect(
      "refuses a new prop at its file and line with its words, and passes a function",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          {
            ...workspaces,
            "packages/web/src/Region.props.ts": atomProps,
            "packages/web/src/Panel.component.tsx":
              "export function Panel(props: { readonly onOpen: boolean; readonly onClose: () => void }) { return <div /> }\n",
            "apps/shop/src/web/Shop.screen.tsx":
              "export function Shop(props: { onBuy: () => void }) { return <div /> }\n"
          },
          inRepository
        )
        expect(report.failed).toBe(true)
        expect(printed(report)).toEqual([
          `err: event-props:check FAIL  a prop named on<X> is not a function. Write what each line says instead (${notRead}):`,
          `err: packages/web/src/Panel.component.tsx:1  ${notFunctionWords({ prop: "onOpen", written: "boolean" })}`,
          `err: packages/web/src/Region.props.ts:4  ${atomWords({ prop: "onState", written: "Atom.Writable<unknown, number>" })}`,
          `err: packages/web/src/Region.props.ts:5  ${atomWords({ prop: "onAct", written: "Atom.Writable<unknown, string>" })}`
        ])
      })
    )

    it.effect(
      "reads UI package and experiment source and skips tests, the vendored kit and other layers",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const props = "export type XProps = { onX: boolean }\n"
        const report = yield* inTree(
          {
            ...workspaces,
            "packages/web/test/Panel.test.tsx": props,
            "packages/web/test/support/Panel.fixture.ts": props,
            "packages/web/src/Panel.test.ts": props,
            "packages/web/Root.ts": props,
            "packages/domain/src/X.ts": props,
            "packages/foundation/ui-system/ui/src/components/button.tsx": props,
            "packages/foundation/ui-system/ui/src/hooks/use-x.ts": props,
            "apps/shop/src/server/X.ts": props,
            "apps/shop/test/web/X.test.tsx": props,
            "packages/foundation/ui-system/ui/src/Panel.component.tsx": props,
            "apps/shop/src/web/X.ts": props,
            "scratchpad/experiments/probe/Probe.component.tsx": props,
            "scratchpad/experiments/probe/test/Probe.component.tsx": props
          },
          inRepository
        )
        expect(places(report)).toEqual([
          refused,
          "err: apps/shop/src/web/X.ts:1",
          "err: packages/foundation/ui-system/ui/src/Panel.component.tsx:1",
          "err: scratchpad/experiments/probe/Probe.component.tsx:1"
        ])
      })
    )

    it.effect(
      "passes a tree with every on<X> a function",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          {
            ...workspaces,
            "packages/web/src/Panel.component.tsx":
              "type PanelProps = { onOpen?: () => void }\nexport function Panel(props: PanelProps) { return <div /> }\n"
          },
          inRepository
        )
        expect(report.failed).toBe(false)
        expect(printed(report)).toEqual([clean])
      })
    )

    it.effect(
      "refuses a file it cannot read at the place it stopped",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          { ...workspaces, "packages/web/src/a.ts": "type A = {}\nconst = ;\n" },
          inRepository
        )
        expect(report.failed).toBe(true)
        expect(printed(report)).toEqual([
          `err: event-props:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`,
          "err: packages/web/src/a.ts:2  the file could not be parsed (Unexpected token): the law reads it once it parses"
        ])
      })
    )
  })

  describe("the ledger", () => {
    const held: Tree = {
      ...workspaces,
      "packages/web/ledgers/event-props.json": json({ "packages/web/src/Region.props.ts": 2 }),
      "packages/web/src/Region.props.ts": atomProps
    }

    it.effect(
      "passes a listed file that holds its number, and says how many files the ledger still lists",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(held, inRepository)
        expect(printed(report)).toEqual([
          `out: event-props:check OK  no new prop named on<X> that is not a function: ${eventPropsLedger} still lists 1 file that holds one, each at its number (${notRead})`
        ])
      })
    )

    it.effect(
      "refuses a listed file that gains a place, and shows its places",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          held,
          inRepositoryAfter({
            "packages/web/src/Region.props.ts": `${atomProps}export type MoreProps = { onMore: Atom.Atom<number> }\n`
          })
        )
        expect(report.failed).toBe(true)
        expect(places(report)).toEqual([
          refused,
          "err: packages/web/src/Region.props.ts",
          "err: packages/web/src/Region.props.ts:4",
          "err: packages/web/src/Region.props.ts:5",
          "err: packages/web/src/Region.props.ts:8"
        ])
      })
    )

    it.effect(
      "asks for a number lowered when a listed file loses a place, and its line off when it has none",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const lowered = yield* inTree(
          held,
          inRepositoryAfter({ "packages/web/src/Region.props.ts": Str.replace("onAct?", "acts?")(atomProps) })
        )
        expect(printed(lowered)).toEqual([
          `err: event-props:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`,
          `err: packages/web/src/Region.props.ts  breaks the rule in 1 places, fewer than the 2 ${eventPropsLedger} holds it to: lower its number to 1`
        ])
        const gone = yield* inTree(
          held,
          inRepositoryAfter({
            "packages/web/src/Region.props.ts": "export type RegionProps = { onImport: () => void }\n"
          })
        )
        expect(printed(gone)).toEqual([
          `err: event-props:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`,
          `err: packages/web/src/Region.props.ts  is listed in ${eventPropsLedger} but breaks the rule no more: take its line off`
        ])
      })
    )

    it.effect(
      "refuses a new file, which the ledger does not list, and a line added to the ledger",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const unlisted = yield* inTree(
          held,
          inRepositoryAfter({ "packages/web/src/New.props.ts": "export type NewProps = { onNew: boolean }\n" })
        )
        expect(places(unlisted)).toEqual([refused, "err: packages/web/src/New.props.ts:1"])
        const added = yield* inTree(
          held,
          inRepositoryAfter({
            "packages/web/src/New.props.ts": "export type NewProps = { onNew: boolean }\n",
            "packages/web/ledgers/event-props.json": json({
              "packages/web/src/Region.props.ts": 2,
              "packages/web/src/New.props.ts": 1
            })
          })
        )
        expect(added.failed).toBe(true)
        expect(A.drop(printed(added), 1)).toEqual([
          `err: packages/web/src/New.props.ts  is in packages/web/${eventPropsLedger} but not on main: a ledger only loses files. Fix the file instead, or, if its places came from files main lists (a split, or a move git does not see), write its line as { "places": 1, "from": [those files] }`
        ])
      })
    )
  })
})

layer(here)("the real files event-props is held to", (it) => {
  /**
   * The refused props of a file of the repository, as `prop kind`: no line, which moves with every change to the file
   * (the live review moved these two by one between this law's first run and its merge).
   */
  const read = Effect.fn("read")(function* (path: string): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
    const repo = yield* Repo
    const source = yield* repo.text(repo.join(repo.root, path))
    return A.map(foundIn(readEventProps({ file: path, source })), ({ kind, prop }) => `${prop} ${kind}`)
  })

  it.effect(
    "the review region's props hold no atom named on<X>: its two write atoms are keepState and keepAct",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const refusedThere = yield* read(reviewPropsSource)
      expect(refusedThere).toEqual([])
    })
  )

  it.effect(
    "the pilot passes: the notices module, PageHeader and Views",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const inNotices = yield* repo.files(repo.join(repo.root, noticesFolder))
      const notices = A.map(
        A.filter(inNotices, (file) => /\.tsx?$/.test(file)),
        (file) => repo.relative(file, repo.root)
      )
      expect(A.isReadonlyArrayNonEmpty(notices)).toBe(true)
      const refusedThere = yield* Effect.forEach([pageHeaderSource, viewsSource, ...notices], read, {
        concurrency: 1
      })
      expect(A.flatten(refusedThere)).toEqual([])
    })
  )
})
