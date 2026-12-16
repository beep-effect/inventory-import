/**
 * The law of atom names: each refused name with its fault and the name to write, the names it must pass (a keyed atom
 * ending in Of, a scoped one in Scope, a plain function ending in Of, a type, a name not exported, the pilot's atoms),
 * the files it does not read, and the ledger that only shrinks and follows a `git mv`.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as R from "effect/Record"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { AtomNamesFinding, atomNames, atomNamesLedger } from "../src/commands/Laws/AtomNames.check.ts"
import { faultOf, isAtomsFile, readAtomNames } from "../src/commands/Laws/internal/atomNamesCode.ts"
import { foundIn } from "../src/commands/Laws/internal/budget.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

/** Each refused name of a source in `file`, as `line name fault instead`. */
const namedIn = (file: string) => (source: string) =>
  A.map(
    foundIn(readAtomNames({ file, source })),
    ({ fault, instead, line, name }) => `${line} ${name} ${fault} ${instead}`
  )

/** Each refused name of a source in a catalog atoms file. */
const named = namedIn("packages/catalog/web/src/Rows.atoms.ts")

const imports = `import * as Atom from "effect/reactivity/Atom"
import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import { perKey } from "@beep/browser/PerKey"
`

/** The workspaces of a small repository: a slice's web package, its domain, the kit and an app. */
const workspaces: Tree = {
  "packages/catalog/web/package.json": json({ name: "@x/catalog-web", beep: { family: "context", layer: "web" } }),
  "packages/catalog/domain/package.json": json({
    name: "@x/catalog-domain",
    beep: { family: "context", layer: "domain" }
  }),
  "packages/foundation/ui-system/ui/package.json": json({
    name: "@x/ui",
    beep: { family: "ui-system", layer: "library" }
  }),
  "apps/shop/package.json": json({ name: "@x/shop" }),
  "apps/shop/src/web/main.tsx": "export {}\n"
}

const file = "packages/catalog/web/src/Rows.atoms.ts"
const ledgerPart = "packages/catalog/web/ledgers/atom-names.json"

/** An atoms file with `count` keyed atoms that do not end in Of, and one that does. */
const keyed = (count: number) =>
  `${imports}export const rowsOf = perKey((id: string) => Atom.make(id))\n${A.join(
    // A.makeBy makes one at least: none is no line.
    count === 0 ? [] : A.makeBy(count, (i) => `export const rows${i} = perKey((id: string) => Atom.make(id))\n`),
    ""
  )}`

// git answers "every file git would commit", and the ledger is compared with main: main holds what `inTree` wrote,
// and `after` is the branch's change.
const inRepository = Effect.fn("inRepository")(function* (
  after: Tree = R.empty<string, string>()
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const here = (path: string) => repo.join(repo.root, path)
  yield* onMain()
  yield* Effect.forEach(R.toEntries(after), ([path, text]) => repo.write(here(path), text), {
    concurrency: 1,
    discard: true
  })
  const found = yield* atomNames()
  return printed(render(AtomNamesFinding.atomNamesSentence)(found))
})

const notRead = `the exported names of .atoms.ts files in UI packages and scratchpad experiment source are read, not their tests or the kit's vendored folders, and not noun against verb nor a name ending in Of or Scope made otherwise, which review holds; the files in ${atomNamesLedger} are listed`

const clean = `out: atom-names:check OK  every exported name of an atoms file is named for what it is (${notRead})`

const refused = `err: atom-names:check FAIL  an atoms file exports a misnamed atom. Name each as its line says (${notRead}):`

/** What the law says of a keyed atom `name` at `at`. */
const keyedWords = (name: string) => (at: string) =>
  `err: ${at}  \`${name}\` is a keyed atom (made by perKey or Atom.family) and does not end in Of: name it \`${name}Of\`, so a reader sees it takes a key; see docs/ui.md, "State is atoms"`

describe("laws atom-names, one file", () => {
  it("refuses a name ending in Atom, a keyed atom not ending in Of and a scoped one not ending in Scope", () => {
    expect(
      named(`${imports}export const rowsAtom = Atom.make(1)
export const rows = perKey((id: string) => Atom.make(id))
export const pick = Atom.family((id: string) => Atom.make(id))
export const Region = ScopedAtom.make(() => Atom.make(1))
export const listAtom = perKey((id: string) => Atom.make(id))
export function gridAtom() { return Atom.make(1) }
export const kinds = perKey((id: string) => Atom.make(id)) satisfies unknown
export const held = perKey((id: string) => Atom.make(id))!
export const { cellAtom, cells } = perKey((id: string) => Atom.make(id))
`)
    ).toEqual([
      "4 rowsAtom Suffix rows",
      "5 rows Keyed rowsOf",
      "6 pick Keyed pickOf",
      "7 Region Scoped RegionScope",
      "8 listAtom Keyed listOf",
      "9 gridAtom Suffix grid",
      "10 kinds Keyed kindsOf",
      "11 held Keyed heldOf",
      // A destructuring's names are parts of the value: read for the suffix only.
      "12 cellAtom Suffix cell"
    ])
  })

  it("knows perKey under any local name, through a namespace, in its own file, and a value read through pipe and as", () => {
    expect(
      named(`import * as Atom from "effect/reactivity/Atom"
import { perKey as keyedBy } from "./Api.atoms.ts"
import * as PerKey from "@beep/browser/PerKey"
export const a = keyedBy((id: string) => Atom.make(id))
export const b = PerKey.perKey((id: string) => Atom.make(id))
export const c = (keyedBy((id: string) => Atom.make(id)).pipe(Atom.keepAlive) as never)
`)
    ).toEqual(["4 a Keyed aOf", "5 b Keyed bOf", "6 c Keyed cOf"])
    expect(
      named(`import * as Atom from "effect/reactivity/Atom"
export const perKey = <K, A>(make: (key: K) => A): ((key: K) => A) => make
export const rows = perKey((id: string) => Atom.make(id))
`)
    ).toEqual(["3 rows Keyed rowsOf"])
    // The scoped constructor as the package's root re-exports it, and Atom.family taken by name.
    expect(
      named(`import { make } from "@effect/atom-react"
import { family } from "effect/reactivity/Atom"
export const Strip = make(() => 1)
export const lines = family((id: string) => id)
`)
    ).toEqual(["3 Strip Scoped StripScope", "4 lines Keyed linesOf"])
    // The root re-exports the scoped constructor, so a namespace of the root reaches it as one of the module does.
    expect(
      named(`import * as AtomReact from "@effect/atom-react"
export const Panel = AtomReact.make(() => 1)
`)
    ).toEqual(["2 Panel Scoped PanelScope"])
  })

  it("reads the names given in an export list, a re-export's and a namespace re-export's, by the name exported", () => {
    expect(
      named(`${imports}const rowsAtom = Atom.make(1)
const picked = perKey((id: string) => Atom.make(id))
export { rowsAtom, picked, picked as pickedOf }
export { tableAtom } from "./Table.atoms.ts"
export { kept as keptAtom } from "./Kept.atoms.ts"
export * as gridAtom from "./Grid.atoms.ts"
`)
    ).toEqual([
      "6 rowsAtom Suffix rows",
      "6 picked Keyed pickedOf",
      "7 tableAtom Suffix table",
      "8 keptAtom Suffix kept",
      "9 gridAtom Suffix grid"
    ])
  })

  it("passes every name the design and the critic name as no fault", () => {
    expect(
      named(`${imports}import type { HeldAtom } from "./Held.ts"
import { type ShownAtom } from "./Shown.ts"
/** Keyed and scoped, ending as they must. */
export const draftOf = perKey((id: string) => Atom.make(id))
export const noticesAt = 1
export const RegionScope = ScopedAtom.make(() => Atom.make(1))
export const TableScope = ScopedAtom.make(() => Atom.make(1))
/** Plain functions that end in Of: the converse is not read. */
export const lockOf = (tab: string): string => \`inventory-tab:\${tab}\`
export const takingOf = (tab: string): string => \`inventory-taking:\${tab}\`
export const ofMember = (id: string) => Atom.make(id)
export const keptOfMember = (id: string) => Atom.make(id)
/** Atoms, not Atom. */
export const makeApiAtoms = () => 1
export const makeModelAtoms = () => 1
/** A function that calls perKey inside is not made by it. */
export const makeRows = () => perKey((id: string) => Atom.make(id))
/** Types are not read. */
export type RowsAtom = Atom.Atom<number>
export interface ListAtom { readonly n: number }
export type { HeldAtom }
export { type ShownAtom }
type GridAtom = number
export type { GridAtom as GridAtomType }
/** A name bound only as a type, handed on in a plain export list. */
type PanelAtom = number
export { PanelAtom, HeldAtom }
/** Names that are not exported. */
const draftOwner = perKey((id: string) => Atom.make(id))
const waitingAt = Atom.family((key: string) => Atom.make(key))
const kindsAtom = Atom.make(1)
/** Another module's family or make is no maker. */
export const lines = Other.family((id: string) => id)
export const Box = Other.make(() => 1)
export default Atom.make(1)
/** The bare name Atom, a namespace handed on, has no stem: it is no misnamed atom. */
export { Atom }
`)
    ).toEqual([])
    assertNone(faultOf({ name: "Atom", maker: "Other" }))
  })

  it("gives the name to write: Atom dropped, Of or Scope added once", () => {
    expect(faultOf({ name: "rowsAtom", maker: "Keyed" })).toEqual(
      expect.objectContaining({ value: { fault: "Keyed", instead: "rowsOf" } })
    )
    expect(faultOf({ name: "rowsOfAtom", maker: "Keyed" })).toEqual(
      expect.objectContaining({ value: { fault: "Keyed", instead: "rowsOf" } })
    )
    expect(faultOf({ name: "GridScopeAtom", maker: "Scoped" })).toEqual(
      expect.objectContaining({ value: { fault: "Scoped", instead: "GridScope" } })
    )
    assertNone(faultOf({ name: "lockOf", maker: "Other" }))
  })

  it("reads an atoms file by its ending", () => {
    expect(isAtomsFile("packages/catalog/web/src/Notices/Notices.atoms.ts")).toBe(true)
    expect(isAtomsFile("packages/catalog/web/src/Notices/Notices.atoms.tsx")).toBe(true)
    expect(isAtomsFile("packages/catalog/web/src/Notices/Notices.runtime.ts")).toBe(false)
    expect(isAtomsFile("packages/catalog/web/src/Atoms.ts")).toBe(false)
  })
})

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

layer(here)("laws atom-names, this repository's files", (it) => {
  it.effect(
    "passes the pilot's atoms, and finds in the review region no Atom name and not its scopes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const read = (path: string) => Effect.map(repo.text(repo.join(repo.root, path)), namedIn(path))
      const notices = yield* read("packages/catalog/web/src/Notices/Notices.atoms.ts")
      expect(notices).toEqual([])
      const region = yield* read("packages/review/src/Region/ReviewRegion.atoms.ts")
      expect(region).toEqual([])
      const table = yield* read("packages/review/src/Region/RegionTable.atoms.ts")
      expect(table).toEqual([])
      const grid = yield* read("packages/review/src/Grid/ReviewGrid.atoms.ts")
      expect(grid).toEqual([])
      // The client's helper that ends in Of (`answerOf`) is a plain function, and Model.atoms.ts makes its atoms
      // inside one (`watchOne`). The client's perKey calls are in Model.runtime.ts, a runtime file the law never opens.
      const tab = yield* read("packages/client/src/Tab.atoms.ts")
      const api = yield* read("packages/client/src/Api.atoms.ts")
      const model = yield* read("packages/client/src/Model.atoms.ts")
      expect(tab).toEqual([])
      expect(api).toEqual([])
      expect(model).toEqual([])
      expect(isAtomsFile("packages/client/src/Model.runtime.ts")).toBe(false)
      // The other two files of the pilot are no atoms files: the law never opens them.
      expect(isAtomsFile("packages/foundation/ui-system/ui/src/PageHeader.component.tsx")).toBe(false)
      expect(isAtomsFile("packages/foundation/ui-system/ui/src/Views.component.tsx")).toBe(false)
    })
  )
})

describe("laws atom-names, over a repository", () => {
  it.effect(
    "refuses a new misnamed export in UI packages and experiments",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(workspaces, inRepository(R.singleton(file, keyed(1))))
      expect(said).toEqual([refused, keyedWords("rows0")(`${file}:5`)])
      const app = "apps/shop/src/web/Shop.atoms.ts"
      const fromApp = yield* inTree(workspaces, inRepository(R.singleton(app, keyed(1))))
      expect(fromApp).toEqual([refused, keyedWords("rows0")(`${app}:5`)])
      const scratch = "scratchpad/experiments/probe/Rows.atoms.ts"
      const fromScratch = yield* inTree(workspaces, inRepository(R.singleton(scratch, keyed(1))))
      expect(fromScratch).toEqual([refused, keyedWords("rows0")(`${scratch}:5`)])
      const misnamed = `${imports}export const rowsAtom = Atom.make(1)\n`
      const notRead = yield* inTree(
        workspaces,
        inRepository({
          // A test, the vendored folders, a package that is no UI and an app's server are not read.
          "packages/catalog/web/test/Rows.atoms.ts": misnamed,
          "packages/foundation/ui-system/ui/src/components/rows.atoms.ts": misnamed,
          "packages/foundation/ui-system/ui/src/hooks/rows.atoms.ts": misnamed,
          "packages/catalog/domain/src/Rows.atoms.ts": misnamed,
          "apps/shop/src/server/Rows.atoms.ts": misnamed,
          "scratchpad/experiments/probe/test/Rows.atoms.ts": misnamed,
          "scratchpad/experiments/probe/Rows.runtime.ts": misnamed,
          // Nor a file of another kind: a screen's atoms are atom-builds', and a runtime file holds free names.
          "packages/catalog/web/src/Rows.screen.tsx": `${misnamed}export const Rows = () => null\n`,
          "packages/catalog/web/src/Rows.runtime.ts": misnamed
        })
      )
      expect(notRead).toEqual([clean])
    })
  )

  it.effect(
    "says where it could not read a file, and holds it to no number",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(workspaces, inRepository(R.singleton(file, "export const = 1\n")))
      expect(said[0]).toBe(`err: atom-names:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`)
      expect(said[1]).toMatch(new RegExp(`^err: ${file}:1  the file could not be parsed`))
    })
  )

  it.effect(
    "holds a listed file at its number, refuses an unlisted one, and lets the ledger only fall",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const held = { ...workspaces, [ledgerPart]: json(R.singleton(file, 2)), [file]: keyed(2) }
      const kept = yield* inTree(held, inRepository())
      expect(kept).toEqual([
        `out: atom-names:check OK  no new misnamed export in an atoms file: ${atomNamesLedger} still lists 1 file that holds one, each at its number (${notRead})`
      ])
      const more = yield* inTree(held, inRepository(R.singleton(file, keyed(3))))
      expect(more).toContain(
        `err: ${file}  breaks the rule in 3 places, more than the 2 ${atomNamesLedger} holds it to: a listed file may only lose places. Fix the new ones`
      )
      const fewer = yield* inTree(held, inRepository(R.singleton(file, keyed(1))))
      expect(fewer).toContain(
        `err: ${file}  breaks the rule in 1 places, fewer than the 2 ${atomNamesLedger} holds it to: lower its number to 1`
      )
      const none = yield* inTree(held, inRepository(R.singleton(file, keyed(0))))
      expect(none).toContain(
        `err: ${file}  is listed in ${atomNamesLedger} but breaks the rule no more: take its line off`
      )
      // A listed file that stops parsing says only that: never "lower its number", which would read it as clean.
      const broken = yield* inTree(held, inRepository(R.singleton(file, "export const = 1\n")))
      expect(broken).toEqual([
        `err: atom-names:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`,
        expect.stringMatching(new RegExp(`^err: ${file}:1  the file could not be parsed`))
      ])
      const raised = yield* inTree(held, inRepository({ [ledgerPart]: json(R.singleton(file, 3)), [file]: keyed(3) }))
      expect(raised).toContain(
        `err: ${file}  is held at 3 in ${ledgerPart}, above the 2 main holds it to: a number only falls`
      )
      // A file the ledger at main does not list cannot be added to it.
      const other = "packages/catalog/web/src/Other.atoms.ts"
      const added = yield* inTree(
        held,
        inRepository({ [other]: keyed(1), [ledgerPart]: json({ [file]: 2, [other]: 1 }) })
      )
      expect(added).toContain(
        `err: ${other}  is in ${ledgerPart} but not on main: a ledger only loses files. Fix the file instead, or, if its places came from files main lists (a split, or a move git does not see), write its line as { "places": 1, "from": [those files] }`
      )
    })
  )

  it.effect(
    "lets a listed file's line follow a git mv",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const held = { ...workspaces, [ledgerPart]: json(R.singleton(file, 2)), [file]: keyed(2) }
      const moved = "packages/catalog/web/src/Rows/Rows.atoms.ts"
      const followed = yield* inTree(
        held,
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.run("mkdir", ["-p", repo.join(repo.root, "packages/catalog/web/src/Rows")])
          yield* repo.run("git", ["mv", file, moved])
          yield* repo.write(repo.join(repo.root, ledgerPart), json(R.singleton(moved, 2)))
          const found = yield* atomNames()
          return printed(render(AtomNamesFinding.atomNamesSentence)(found))
        })
      )
      expect(followed).toEqual([expect.stringContaining("out: atom-names:check OK  no new misnamed export")])
    })
  )
})
