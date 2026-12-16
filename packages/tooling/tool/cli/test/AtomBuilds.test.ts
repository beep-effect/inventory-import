/**
 * The law of where an atom is built: each build refused with its builder and its fault, one place per outermost build,
 * the builds it must pass (an atoms or a runtime file, a type, a value that builds nothing, a reader, a call of a name
 * that is no builder), `Atom.family` held to the package that declares `perKey`, that package found from the code, the
 * files it does not read, and the ledger that only shrinks and follows a `git mv`.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { AtomBuildsFinding, atomBuilds, atomBuildsLedger, perKeyHome } from "../src/commands/Laws/AtomBuilds.check.ts"
import {
  isBuildFile,
  isRuntimeSpecifier,
  readAtomBuilds,
  sourceDeclaresPerKey
} from "../src/commands/Laws/internal/atomBuildsCode.ts"
import { foundIn } from "../src/commands/Laws/internal/budget.ts"
import { stoppedIn } from "./support/shapes.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

/** The home of `perKey` in these cases, as the law finds it in the repository below. */
const home = "packages/client/"

/** Each refused build of a source in `file`, as `line builder fault`. */
const builtIn = (file: string) => (source: string) =>
  A.map(foundIn(readAtomBuilds({ file, source, home })), ({ built, fault, line }) => `${line} ${built} ${fault}`)

const atom = `import * as Atom from "effect/reactivity/Atom"\n`

/** Each refused build of a source in a catalog screen. */
const inScreen = builtIn("packages/catalog/web/src/Rows.screen.tsx")

describe("laws atom-builds, one file", () => {
  it("refuses a build in a screen, at module level and while a component draws, one place for each outermost build", () => {
    expect(
      inScreen(`${atom}import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import { perKey } from "@beep/browser/PerKey"
const rows = Atom.make(1)
const drawings = Atom.make(0).pipe(Atom.keepAlive)
const keyed = perKey((id: string) => Atom.make(id))
const kept = rows.pipe(Atom.keepAlive, Atom.setLazy(false))
const save = Atom.fn<number>()((n) => n)
const Scope = ScopedAtom.make(() => Atom.make(1))
const makers = [1, 2].map(Atom.make)
export const Rows = () => {
  const local = Atom.readable((get) => get(rows))
  return null
}
`)
    ).toEqual([
      "4 Atom.make Outside",
      "5 Atom.make Outside",
      // perKey is not read, the Atom.make it is handed is: one place.
      "6 Atom.make Outside",
      // A pipe holding builders is one build.
      "7 Atom.keepAlive Outside",
      "8 Atom.fn Outside",
      "9 ScopedAtom.make Outside",
      // A builder handed on as a value builds when it is called.
      "10 Atom.make Outside",
      "12 Atom.readable Outside"
    ])
  })

  it("refuses a build in a default value: a parameter's, a destructured prop's, a declarator pattern's", () => {
    expect(
      inScreen(`${atom}export const Rows = ({ open = Atom.make(false), rows: [first = Atom.make(1)] = [] }: Props) => open
export const opened = (x = Atom.make(1), ...[rest = Atom.make(2)]) => x
const { a = Atom.make(1) } = {} as Holds
export function draw(this: unknown, { b = Atom.make(2) }: Props) {
  return b
}
class Kept {
  constructor(readonly c = Atom.make(3)) {}
}
const named = ({ open }: Props, [first]: Rows) => open
`)
    ).toEqual([
      "2 Atom.make Outside",
      "2 Atom.make Outside",
      "3 Atom.make Outside",
      "3 Atom.make Outside",
      "4 Atom.make Outside",
      "5 Atom.make Outside",
      "9 Atom.make Outside"
    ])
  })

  it("refuses a build in every kind that is not atoms or runtime: hook, state, form, rules, a library file, internal/", () => {
    const one = `${atom}export const rows = Atom.make(1)\n`
    for (const file of [
      "packages/review/src/SavedProgress.hook.ts",
      "packages/catalog/web/src/Draft.state.ts",
      "packages/access/web/src/AddPerson.form.ts",
      "packages/catalog/web/src/Draft.rules.ts",
      "packages/foundation/ui-system/form/src/Form.ts",
      "packages/review/src/internal/atoms/regionTable.ts",
      "packages/catalog/web/src/Rows.component.tsx"
    ])
      expect(builtIn(file)(one)).toEqual(["2 Atom.make Outside"])
  })

  it("knows a builder picked by name, AtomRef, the scoped constructor through the package's root, and the api classes", () => {
    expect(
      inScreen(`import { make, readable } from "effect/reactivity/Atom"
import * as AtomRef from "effect/reactivity/AtomRef"
import { make as scoped } from "@effect/atom-react"
import * as AtomHttpApi from "effect/reactivity/AtomHttpApi"
const a = make(1)
const b = readable(() => 1)
const c = AtomRef.make(1)
const d = AtomRef.collection([1])
const e = scoped(() => a)
class Api extends AtomHttpApi.Service<Api>()("Api", {}) {}
`)
    ).toEqual([
      "5 make Outside",
      "6 readable Outside",
      "7 AtomRef.make Outside",
      "8 AtomRef.collection Outside",
      "9 scoped Outside",
      "10 AtomHttpApi.Service Outside"
    ])
  })

  it("reads a runtime's builders on a name imported from a runtime file, or bound to Atom.runtime or a factory's call", () => {
    expect(
      inScreen(`${atom}import * as Layer from "effect/Layer"
import { catalogRuntime } from "./Catalog.runtime.ts"
import { appRuntime as app } from "@/Runtime/Api.runtime"
const a = catalogRuntime.atom(Effect.succeed(1))
const b = app.fn((n: number) => Effect.succeed(n))
const c = catalogRuntime.pull(Stream.empty)
const rt = Atom.runtime(Layer.empty)
const d = rt.subscriptionRef(Effect.never)
const piped = Layer.empty.pipe(Layer.fresh, Atom.runtime)
const e = piped.atom(Effect.succeed(1))
const factory = Atom.context({ memoMap })
const made = factory(Layer.empty)
const f = made.atom(Effect.succeed(1))
`)
    ).toEqual([
      "5 catalogRuntime.atom Outside",
      "6 app.fn Outside",
      "7 catalogRuntime.pull Outside",
      "8 Atom.runtime Outside",
      "9 rt.subscriptionRef Outside",
      "10 Atom.runtime Outside",
      "11 piped.atom Outside",
      "12 Atom.context Outside",
      "13 factory Outside",
      "14 made.atom Outside"
    ])
  })

  it("holds Atom.family to perKey's package: a place in an atoms file elsewhere, nested or not, and one in a screen", () => {
    const family = `${atom}export const rowsOf = Atom.family((id: string) => Atom.make(id))
export const deep = Atom.make((get) => Atom.family((id: string) => Atom.make(id)))
`
    expect(builtIn("packages/catalog/web/src/Rows.atoms.ts")(family)).toEqual([
      "2 Atom.family Family",
      "3 Atom.family Family"
    ])
    expect(builtIn("packages/catalog/web/src/Rows.runtime.ts")(family)).toEqual([
      "2 Atom.family Family",
      "3 Atom.family Family"
    ])
    // Outside an atoms file a build that is or holds Atom.family is one place with both faults, naming the Atom.family.
    expect(inScreen(family)).toEqual(["2 Atom.family FamilyOutside", "3 Atom.family FamilyOutside"])
    expect(
      builtIn("packages/catalog/web/src/Rows.atoms.ts")(`import { family } from "effect/reactivity/Atom"
export const rowsOf = family((id: string) => id)
`)
    ).toEqual(["2 family Family"])
    // In the package that declares perKey Atom.family is no place, but a build outside an atoms file still is.
    expect(builtIn("packages/client/src/Rows.atoms.ts")(family)).toEqual([])
    expect(builtIn("packages/client/src/Rows.rules.ts")(family)).toEqual([
      "2 Atom.family Outside",
      "3 Atom.make Outside"
    ])
  })

  it("passes every build the design and the critic name as no place", () => {
    const passes = `import type * as Atom from "effect/reactivity/Atom"
import * as Live from "effect/reactivity/Atom"
import { useAtomValue, useAtomSet } from "@effect/atom-react"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as Effect from "effect/Effect"
import { vi } from "vitest"
import type { Client } from "./Catalog.runtime.ts"
import { catalogApi, catalogRuntime } from "./Catalog.runtime.ts"
import { catalogForms } from "./Forms.runtime.ts"
import { lazyScreen, rootRegistry } from "./Root.ts"
import * as Other from "./Other.ts"
/** A prop that takes an atom, by its type: Atom.make in a comment is no build. */
export interface RowsProps { readonly rows: Atom.Atom<number>; readonly set: Atom.Writable<number> }
const said = "Atom.make(1) in a string"
const registry = AtomRegistry.make()
const pageRegistry = rootRegistry({ api: 1 })
const Page = lazyScreen(() => import("./Page.screen.tsx"))
export const dimensionsForm = catalogForms.make({ schema: 1 })
const run = Effect.fn("run")(function* () {})
const spy = vi.fn()
const other = Other.make(1)
const start = Live.initialValue(1, 2)
Live.runtime.addGlobalLayer(layer)
const facets = catalogApi.query((api) => api.items.facets(), {})
const ran = catalogRuntime().runFork(Effect.void)
export const Rows = ({ rows }: RowsProps) => {
  const value = useAtomValue(rowsOf(1))
  const reset = useAtomSet(rows)
  reset(Live.Reset)
  Live.batch(() => {})
  const now = Live.get(rows)
  return value
}
`
    expect(inScreen(passes)).toEqual([])
    // A name bound by a type import builds nothing, even where the type-check would refuse its use as a value.
    expect(
      inScreen(`import type { make } from "effect/reactivity/Atom"
import type * as Atom from "effect/reactivity/Atom"
import { type readable } from "effect/reactivity/Atom"
import type { catalogRuntime } from "./Catalog.runtime.ts"
const a = make(1)
const b = Atom.make(1)
const c = readable(() => 1)
const d = catalogRuntime.atom(1)
`)
    ).toEqual([])
    // The same builds in an atoms file, an atoms file written in tsx and a runtime file are no place.
    const builds = `import * as Atom from "effect/reactivity/Atom"
import { catalogRuntime } from "./Catalog.runtime.ts"
export const rows = Atom.make(1).pipe(Atom.keepAlive)
export const read = catalogRuntime.atom(Effect.succeed(1))
export const runtime = Atom.runtime(layer)
`
    expect(builtIn("packages/catalog/web/src/Rows.atoms.ts")(builds)).toEqual([])
    expect(builtIn("packages/catalog/web/src/Rows.atoms.tsx")(builds)).toEqual([])
    expect(builtIn("packages/catalog/web/src/Rows.runtime.ts")(builds)).toEqual([])
  })

  it("tells the files that may build and the specifiers of a runtime file", () => {
    expect(isBuildFile("packages/catalog/web/src/Notices/Notices.atoms.ts")).toBe(true)
    expect(isBuildFile("packages/catalog/web/src/Notices/Notices.atoms.tsx")).toBe(true)
    expect(isBuildFile("packages/catalog/web/src/Notices/Notices.runtime.ts")).toBe(true)
    expect(isBuildFile("packages/catalog/web/src/Notices/Notices.rules.ts")).toBe(false)
    expect(isBuildFile("packages/catalog/web/src/Atoms.ts")).toBe(false)
    expect(isRuntimeSpecifier("./Catalog.runtime.ts")).toBe(true)
    expect(isRuntimeSpecifier("@/Runtime/Api.runtime")).toBe(true)
    expect(isRuntimeSpecifier("@inventory/catalog-web/Catalog.runtime")).toBe(true)
    expect(isRuntimeSpecifier("./runtime.ts")).toBe(false)
    expect(isRuntimeSpecifier("./Catalog.runtimes.ts")).toBe(false)
  })

  it("knows a file that exports perKey from one that only names it", () => {
    const declares = (source: string) => sourceDeclaresPerKey({ file: "a.atoms.ts", source })
    expect(declares("export const perKey = <K, A>(make: (key: K) => A) => make\n")).toBe(true)
    expect(declares("export function perKey() {}\n")).toBe(true)
    expect(declares("const perKey = 1\nexport { perKey }\n")).toBe(true)
    expect(declares("const perKey = 1\n")).toBe(false)
    expect(declares('import { perKey } from "./Api.atoms.ts"\nexport { perKey }\n')).toBe(false)
    expect(declares('export { perKey } from "./Api.atoms.ts"\n')).toBe(false)
    expect(declares("export type perKey = number\n")).toBe(false)
    expect(declares("const x = `export const perKey = 1`\n")).toBe(false)
    expect(declares("export const = \n")).toBe(false)
  })

  it("says where it could not read a file", () => {
    const read = readAtomBuilds({ file: "a.screen.tsx", source: "export const = 1\n", home })
    expect(foundIn(read)).toEqual([])
    expect(O.isSome(stoppedIn(read))).toBe(true)
  })
})

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

layer(here)("laws atom-builds, this repository's files", (it) => {
  it.effect(
    "finds perKey's package from the code, and passes the pilot's atoms, runtime and components",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const found = yield* perKeyHome()
      expect(Result.isSuccess(found)).toBe(true)
      const at = Result.getOrElse(found, () => "")
      // Whatever package it is, its source exports perKey.
      const src = repo.join(repo.root, at, "src")
      const sources = yield* repo.tree(src)
      const declaring = yield* Effect.filter(
        A.filter(sources, (file) => Str.endsWith(".ts")(file) || Str.endsWith(".tsx")(file)),
        (file) => Effect.map(repo.text(repo.join(src, file)), (source) => sourceDeclaresPerKey({ file, source })),
        { concurrency: 4 }
      )
      expect(A.isReadonlyArrayNonEmpty(declaring)).toBe(true)
      const read = (path: string) =>
        Effect.map(repo.text(repo.join(repo.root, path)), (source) => readAtomBuilds({ file: path, source, home: at }))
      for (const path of [
        "packages/catalog/web/src/Notices/Notices.atoms.ts",
        "packages/catalog/web/src/Notices/Notices.runtime.ts",
        "packages/foundation/ui-system/ui/src/PageHeader.component.tsx",
        "packages/foundation/ui-system/ui/src/Views.component.tsx"
      ]) {
        const said = yield* read(path)
        expect(foundIn(said)).toEqual([])
        assertNone(stoppedIn(said))
      }
    })
  )
})

/** The workspaces of a small repository: the client that declares perKey, a slice's web package and domain, the kit, an app. */
const workspaces: Tree = {
  "packages/client/package.json": json({ name: "@x/client", beep: { family: "web-kit" } }),
  "packages/client/src/Api.atoms.ts": "export const perKey = <K, A>(make: (key: K) => A): ((key: K) => A) => make\n",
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

const file = "packages/catalog/web/src/Rows.screen.tsx"
const ledgerPart = "packages/catalog/web/ledgers/atom-builds.json"

/** A screen with `count` atoms built at its top. */
const building = (count: number) =>
  `${atom}${A.join(
    // A.makeBy makes one at least: none is no line.
    count === 0 ? [] : A.makeBy(count, (i) => `const rows${i} = Atom.make(${i})\n`),
    ""
  )}export const Rows = () => null\n`

// git answers "every file git would commit", and the ledger is compared with main: main holds what `inTree` wrote,
// and `after` is the branch's change.
const inRepository = Effect.fn("inRepository")(function* (
  after: Tree = R.empty<string, string>()
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const there = (path: string) => repo.join(repo.root, path)
  yield* onMain()
  yield* Effect.forEach(R.toEntries(after), ([path, text]) => repo.write(there(path), text), {
    concurrency: 1,
    discard: true
  })
  const found = yield* atomBuilds()
  return printed(render(AtomBuildsFinding.atomBuildsSentence)(found))
})

const notRead = `UI package source (a package's src/, an app's src/web/) and scratchpad experiment source are read, with tests and the kit's vendored folders left out; a builder reached through another file (a re-export, a helper such as perKey, a kit's query or write, a runtime known only by its type) is not seen; the files in ${atomBuildsLedger} are listed`

const clean = `out: atom-builds:check OK  every atom is built in a .atoms.ts or a .runtime.ts, and Atom.family is called only in packages/client/, which declares perKey (${notRead})`

const refused = `err: atom-builds:check FAIL  an atom is built outside a .atoms.ts or a .runtime.ts, or keyed with Atom.family. Do what each line says (${notRead}):`

const unheld = `err: atom-builds:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`

/** What the law says of an `Atom.make` at `at` outside an atoms file. */
const outsideWords = (at: string) =>
  `err: ${at}  \`Atom.make\` builds an atom in a file that is not a .atoms.ts or a .runtime.ts, and a screen, a component or a hook reads atoms and builds none: move it to the module's .atoms.ts and import it here (a factory that makes a kit of atoms goes to the module's .runtime.ts); see docs/ui.md, "State is atoms"`

describe("laws atom-builds, over a repository", () => {
  it.effect(
    "refuses a new build in UI package and experiment source",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(workspaces, inRepository(R.singleton(file, building(1))))
      expect(said).toEqual([refused, outsideWords(`${file}:2`)])
      const app = "apps/shop/src/web/Shop.screen.tsx"
      const fromApp = yield* inTree(workspaces, inRepository(R.singleton(app, building(1))))
      expect(fromApp).toEqual([refused, outsideWords(`${app}:2`)])
      const scratch = "scratchpad/experiments/probe/Rows.component.tsx"
      const fromScratch = yield* inTree(workspaces, inRepository(R.singleton(scratch, building(1))))
      expect(fromScratch).toEqual([refused, outsideWords(`${scratch}:2`)])
      const notReadHere = yield* inTree(
        workspaces,
        inRepository({
          // A test, the vendored folders, a declaration, a package that is no UI and an app's server are not read.
          "packages/catalog/web/test/Rows.test.tsx": building(1),
          "packages/catalog/web/test/support/Rows.screen.tsx": building(1),
          "packages/catalog/web/src/Rows.test.tsx": building(1),
          "packages/foundation/ui-system/ui/src/components/rows.tsx": building(1),
          "packages/foundation/ui-system/ui/src/hooks/use-rows.ts": building(1),
          "packages/catalog/web/src/Rows.d.ts": building(1),
          "packages/catalog/domain/src/Rows.ts": building(1),
          "apps/shop/src/server/Rows.ts": building(1),
          "scratchpad/experiments/probe/test/Rows.component.tsx": building(1),
          "scratchpad/experiments/probe/Rows.d.mts": building(1),
          "scratchpad/experiments/probe/.state/Rows.component.tsx": building(1),
          "scratchpad/Root.ts": building(1)
        })
      )
      expect(notReadHere).toEqual([clean])
    })
  )

  it.effect(
    "refuses the run when no package's source exports perKey, or more than one does",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { ["packages/client/src/Api.atoms.ts"]: _, ...homeless } = workspaces
      const none = yield* inTree(
        // A test that writes perKey out, and a file that only imports it, are no home.
        {
          ...homeless,
          "packages/client/src/Api.test.ts": "export const perKey = 1\n",
          "packages/client/test/Api.atoms.ts": "export const perKey = 1\n",
          "packages/catalog/web/src/Rows.atoms.ts": 'import { perKey } from "@x/client/Api"\nconst perKeyed = perKey\n'
        },
        inRepository()
      )
      expect(none).toEqual([
        unheld,
        `err: no package's source exports perKey, so the law cannot tell where Atom.family may be called: export it from one package's src/ (@beep/browser, src/PerKey.runtime.ts); see docs/ui.md, "State is atoms"`
      ])
      const two = yield* inTree(
        { ...workspaces, "packages/catalog/web/src/Keys.atoms.ts": "export function perKey() {}\n" },
        inRepository()
      )
      expect(two).toEqual([
        unheld,
        `err: perKey is exported from the source of 2 packages (packages/catalog/web/src/Keys.atoms.ts, packages/client/src/Api.atoms.ts), and the law needs one, where Atom.family may be called: keep one perKey; see docs/ui.md, "State is atoms"`
      ])
    })
  )

  it.effect(
    "lets Atom.family be called only in the package found to hold perKey",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const family = `${atom}export const rowsOf = Atom.family((id: string) => Atom.make(id))\n`
      const inHome = yield* inTree(workspaces, inRepository({ "packages/client/src/Rows.atoms.ts": family }))
      expect(inHome).toEqual([clean])
      const elsewhere = "packages/catalog/web/src/Rows.atoms.ts"
      const away = yield* inTree(workspaces, inRepository(R.singleton(elsewhere, family)))
      expect(away).toEqual([
        refused,
        `err: ${elsewhere}:2  \`Atom.family\` keys an atom outside packages/client/, the package that declares perKey: key it with perKey, which keeps every entry while the page is open; see docs/ui.md, "State is atoms"`
      ])
    })
  )

  it.effect(
    "says where it could not read a file, and holds it to no number",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(workspaces, inRepository(R.singleton(file, "export const = 1\n")))
      expect(said[0]).toBe(unheld)
      expect(said[1]).toMatch(new RegExp(`^err: ${file}:1  the file could not be parsed`))
    })
  )

  it.effect(
    "holds a listed file at its number, refuses an unlisted one, and lets the ledger only fall",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const held = { ...workspaces, [ledgerPart]: json(R.singleton(file, 2)), [file]: building(2) }
      const kept = yield* inTree(held, inRepository())
      expect(kept).toEqual([
        `out: atom-builds:check OK  no new atom built outside a .atoms.ts or a .runtime.ts, nor Atom.family outside packages/client/, which declares perKey: ${atomBuildsLedger} still lists 1 file that holds one, each at its number (${notRead})`
      ])
      const more = yield* inTree(held, inRepository(R.singleton(file, building(3))))
      expect(more).toContain(
        `err: ${file}  breaks the rule in 3 places, more than the 2 ${atomBuildsLedger} holds it to: a listed file may only lose places. Fix the new ones`
      )
      const fewer = yield* inTree(held, inRepository(R.singleton(file, building(1))))
      expect(fewer).toContain(
        `err: ${file}  breaks the rule in 1 places, fewer than the 2 ${atomBuildsLedger} holds it to: lower its number to 1`
      )
      const none = yield* inTree(held, inRepository(R.singleton(file, building(0))))
      expect(none).toContain(
        `err: ${file}  is listed in ${atomBuildsLedger} but breaks the rule no more: take its line off`
      )
      // A listed file that stops parsing says only that: never "lower its number", which would read it as clean.
      const broken = yield* inTree(held, inRepository(R.singleton(file, "export const = 1\n")))
      expect(broken).toEqual([
        unheld,
        expect.stringMatching(new RegExp(`^err: ${file}:1  the file could not be parsed`))
      ])
      const raised = yield* inTree(
        held,
        inRepository({ [ledgerPart]: json(R.singleton(file, 3)), [file]: building(3) })
      )
      expect(raised).toContain(
        `err: ${file}  is held at 3 in ${ledgerPart}, above the 2 main holds it to: a number only falls`
      )
      // A file the ledger at main does not list cannot be added to it.
      const other = "packages/catalog/web/src/Other.screen.tsx"
      const added = yield* inTree(
        held,
        inRepository({ [other]: building(1), [ledgerPart]: json({ [file]: 2, [other]: 1 }) })
      )
      expect(added).toContain(
        `err: ${other}  is in ${ledgerPart} but not on main: a ledger only loses files. Fix the file instead, or, if its places came from files main lists (a split, or a move git does not see), write its line as { "places": 1, "from": [those files] }`
      )
    })
  )

  it.effect(
    "lets a listed file's line follow a git mv",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const held = { ...workspaces, [ledgerPart]: json(R.singleton(file, 2)), [file]: building(2) }
      const moved = "packages/catalog/web/src/Rows/Rows.screen.tsx"
      const followed = yield* inTree(
        held,
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.run("mkdir", ["-p", repo.join(repo.root, "packages/catalog/web/src/Rows")])
          yield* repo.run("git", ["mv", file, moved])
          yield* repo.write(repo.join(repo.root, ledgerPart), json(R.singleton(moved, 2)))
          const found = yield* atomBuilds()
          return printed(render(AtomBuildsFinding.atomBuildsSentence)(found))
        })
      )
      expect(followed).toEqual([expect.stringContaining("out: atom-builds:check OK  no new atom built")])
    })
  )
})
