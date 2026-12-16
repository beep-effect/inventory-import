/**
 * The law of module folders: where a file of a package with module folders may sit and where it is told to go, the
 * files it must pass (the pilot's notices, the context's own root files, the app's entry, test support and fixtures,
 * the generated drift test, internal/, the flat packages, the app's server and its other tests), each package's list of modules, and the ledger
 * that only shrinks and follows a `git mv`.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Struct from "effect/Struct"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { ModuleFoldersFinding, moduleFolders, moduleFoldersLedger } from "../src/commands/Laws/ModuleFolders.check.ts"
import {
  ModulePackage,
  contextStem,
  isModuleTest,
  listFaults,
  placeSource,
  placeTest,
  readsSource,
  readsTest
} from "../src/commands/Laws/internal/moduleFoldersCode.ts"
import type { Tree, TreeResult } from "./support/tree.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

/** The catalog's web package as the law reads it, listing `Notices`. */
const catalogWeb = ModulePackage.make({
  dir: "packages/catalog/web/",
  sourceRoot: "packages/catalog/web/src/",
  testRoot: "packages/catalog/web/test/",
  modules: ["Notices"],
  rootStems: ["Catalog"],
  entry: []
})

/** The app's web folder, listing `Shell`. */
const appWeb = ModulePackage.make({
  dir: "apps/shop/",
  sourceRoot: "apps/shop/src/web/",
  testRoot: "apps/shop/test/web/",
  modules: ["Shell"],
  rootStems: [],
  entry: ["web.main.tsx", "index.css"]
})

/** Where a source file of a package goes, as `fault goes`, or "placed". */
const placed = (pkg: ModulePackage) => (file: string) =>
  O.match(placeSource(file, pkg), { onNone: () => "placed", onSome: ({ fault, goes }) => `${fault} ${goes}` })

/** Where a test of a package goes, as `fault goes`, or "placed". */
const tested = (pkg: ModulePackage) => (file: string) =>
  O.match(placeTest(file, pkg), { onNone: () => "placed", onSome: ({ fault, goes }) => `${fault} ${goes}` })

const choose = "into the folder of the module that shows it"
const chooseValues = "into the values/ of the module that reads it"
/** Where a test goes when its path does not say: under its own package's test root. */
const chooseTest = (testRoot: string) => `into ${testRoot}<Module>/ of the module whose screen it drives`

describe("laws module-folders, one path", () => {
  it("passes the pilot's files and the context's own root files", () => {
    const at = placed(catalogWeb)
    expect(
      A.map(
        [
          "Notices/KeptNotices.component.tsx",
          "Notices/Notices.atoms.ts",
          "Notices/Notices.data.ts",
          "Notices/Notices.rules.ts",
          "Notices/Notices.runtime.ts",
          "Notices/values/Notice.value.ts",
          "Notices/values/NoticesKept.value.ts",
          "Catalog.runtime.ts",
          "Catalog.data.ts"
        ],
        (file) => at(`packages/catalog/web/src/${file}`)
      )
    ).toEqual(A.makeBy(9, () => "placed"))
  })

  it("refuses a root file, a stray folder, a file too deep, a loose value and a values/ file that is none", () => {
    const at = (file: string) => placed(catalogWeb)(`packages/catalog/web/src/${file}`)
    expect(at("LazyScreen.atoms.ts")).toBe(`Root ${choose}`)
    // A stem that starts with a listed module says where it goes.
    expect(at("NoticesBanner.component.tsx")).toBe(
      "Root to packages/catalog/web/src/Notices/NoticesBanner.component.tsx"
    )
    expect(at("Money.value.ts")).toBe(`Root ${chooseValues}`)
    expect(at("NoticesKind.value.ts")).toBe("Root to packages/catalog/web/src/Notices/values/NoticesKind.value.ts")
    // Everything but the context's own files goes into a module: the package keeps no values/ of its own.
    expect(at("values/Money.value.ts")).toBe(`Stray ${chooseValues}`)
    // A stem that is the context's but longer is no context file.
    expect(at("CatalogExtra.runtime.ts")).toBe(`Root ${choose}`)
    expect(at("Upload/UploadStep.screen.tsx")).toBe(`Stray ${choose}`)
    expect(at("lib/Notices.rules.ts")).toBe("Stray to packages/catalog/web/src/Notices/Notices.rules.ts")
    expect(at("Notices/parts/Part.component.tsx")).toBe("Deep to packages/catalog/web/src/Notices/Part.component.tsx")
    expect(at("Notices/values/more/Deep.value.ts")).toBe(
      "Deep to packages/catalog/web/src/Notices/values/Deep.value.ts"
    )
    expect(at("values/more/Deep.value.ts")).toBe(`Stray ${chooseValues}`)
    expect(at("Notices/Notice.value.ts")).toBe("LooseValue to packages/catalog/web/src/Notices/values/Notice.value.ts")
    expect(at("Notices/values/Notices.rules.ts")).toBe("NotAValue to packages/catalog/web/src/Notices/Notices.rules.ts")
    expect(at("values/Words.rules.ts")).toBe(`Stray ${choose}`)
  })

  it("names the longest listed module a stem starts with", () => {
    const pkg = ModulePackage.make(Struct.assign(catalogWeb, { modules: ["Item", "Items"] }))
    expect(placed(pkg)("packages/catalog/web/src/ItemsPage.screen.tsx")).toBe(
      "Root to packages/catalog/web/src/Items/ItemsPage.screen.tsx"
    )
    expect(tested(pkg)("packages/catalog/web/test/ItemsPage.test.ts")).toBe(
      "Test to packages/catalog/web/test/Items/ItemsPage.test.ts"
    )
  })

  it("lets the app's entry sit at its web root, and nothing else there", () => {
    const at = (file: string) => placed(appWeb)(`apps/shop/src/web/${file}`)
    expect(A.map(["web.main.tsx", "index.css", "Shell/Sidebar.component.tsx"], at)).toEqual([
      "placed",
      "placed",
      "placed"
    ])
    expect(at("App.component.tsx")).toBe(`Root ${choose}`)
    // The review region has no context, so nothing sits at its root.
    const review = ModulePackage.make(Struct.assign(catalogWeb, { dir: "packages/review/", rootStems: [] }))
    expect(placed(review)("packages/catalog/web/src/Catalog.runtime.ts")).toBe(`Root ${choose}`)
  })

  it("places a test in test/<Module>/ of a listed module, at any depth, and refuses one anywhere else", () => {
    const at = (file: string) => tested(catalogWeb)(`packages/catalog/web/test/${file}`)
    expect(A.map(["Notices/StoredNotices.test.ts", "Notices/deeper/Kept.fold.test.tsx"], at)).toEqual([
      "placed",
      "placed"
    ])
    expect(at("LazyScreen.test.ts")).toBe(`Test ${chooseTest("packages/catalog/web/test/")}`)
    expect(at("NoticesKept.test.ts")).toBe("Test to packages/catalog/web/test/Notices/NoticesKept.test.ts")
    expect(at("Upload/Upload.test.ts")).toBe(`Test ${chooseTest("packages/catalog/web/test/")}`)
    expect(at("support/Notices.test.ts")).toBe("Test to packages/catalog/web/test/Notices/Notices.test.ts")
    expect(tested(appWeb)("apps/shop/test/web/Shell/Frame.test.tsx")).toBe("placed")
    // The app's tests go under the web folder of its tests, the root the law reads, never a module folder of the bare test root.
    expect(tested(appWeb)("apps/shop/test/web/form.test.ts")).toBe(`Test ${chooseTest("apps/shop/test/web/")}`)
  })

  it("reads no internal/ folder, no test support, fixture or helper, and only its own package's roots", () => {
    expect(readsSource("packages/catalog/web/src/internal/identity.ts", catalogWeb)).toBe(false)
    expect(readsSource("packages/catalog/web/src/Notices/internal/notices.ts", catalogWeb)).toBe(false)
    expect(readsSource("packages/catalog/web/src/LazyScreen.atoms.ts", catalogWeb)).toBe(true)
    expect(readsSource("packages/catalog/web/test/Notices/StoredNotices.test.ts", catalogWeb)).toBe(false)
    expect(
      A.map(
        [
          "packages/catalog/web/test/support/files.ts",
          "packages/catalog/web/test/fixtures/items.csv",
          "packages/catalog/web/test/csvCorpus.ts",
          "packages/catalog/web/test/fixture-inline.d.ts",
          "packages/catalog/web/test/Encoded.types.test.ts",
          "packages/catalog/web/src/Notices/Notices.rules.ts"
        ],
        readsTest(catalogWeb)
      )
    ).toEqual([false, false, false, false, false, false])
    expect(readsTest("apps/shop/test/server/Api.test.ts", appWeb)).toBe(false)
    expect(readsSource("apps/shop/src/server/Api.ts", appWeb)).toBe(false)
    expect(A.map(["a.test.ts", "a.fold.test.ts", "a.test.tsx", "a.ts", "a.test.mjs"], isModuleTest)).toEqual([
      true,
      true,
      true,
      false,
      false
    ])
    expect(contextStem("stock-count")).toBe("StockCount")
  })

  it("refuses a list whose names are no folders, that names one twice, or that names a module with no file", () => {
    const pkg = ModulePackage.make(
      Struct.assign(catalogWeb, { modules: ["Notices", "Notices", "values", "a/b", "Upload"] })
    )
    expect(listFaults(pkg, ["packages/catalog/web/src/Notices/Notices.rules.ts"])).toEqual([
      'lists the module "Notices" twice: write it once',
      'lists "values" as a module, which is no folder name of its own (one name, no slash or dot, never values or internal): write the module\'s folder name',
      'lists "a/b" as a module, which is no folder name of its own (one name, no slash or dot, never values or internal): write the module\'s folder name',
      'lists the module "Upload", but packages/catalog/web/src/Upload/ holds no file: take it off the list, or move the module\'s files there'
    ])
  })
})

/** The workspaces of a small repository: a slice's web package listing Notices, the review region, a flat client, the kit, a domain and an app. */
const workspaces: Tree = {
  "packages/catalog/web/package.json": json({
    name: "@x/catalog-web",
    beep: { family: "context", context: "catalog", layer: "web", modules: ["Notices"] }
  }),
  "packages/review/package.json": json({
    name: "@x/review",
    beep: { family: "ui-system", layer: "review", modules: [] }
  }),
  "packages/client/package.json": json({ name: "@x/client", beep: { family: "web-kit" } }),
  "packages/catalog/domain/package.json": json({
    name: "@x/catalog-domain",
    beep: { family: "context", context: "catalog", layer: "domain" }
  }),
  "packages/foundation/ui-system/ui/package.json": json({
    name: "@x/ui",
    beep: { family: "ui-system", layer: "library" }
  }),
  "apps/shop/package.json": json({ name: "@x/shop", beep: { modules: [] } }),
  "apps/shop/src/web/web.main.tsx": "export {}\n",
  "apps/shop/src/web/index.css": "\n",
  // The pilot, the context's own root files, internal/, and test support, fixtures and helpers: none is refused.
  "packages/catalog/web/src/Notices/KeptNotices.component.tsx": "export {}\n",
  "packages/catalog/web/src/Notices/Notices.atoms.ts": "export {}\n",
  "packages/catalog/web/src/Notices/values/Notice.value.ts": "export {}\n",
  "packages/catalog/web/src/Catalog.runtime.ts": "export {}\n",
  "packages/catalog/web/src/internal/identity.ts": "export {}\n",
  "packages/catalog/web/test/Notices/StoredNotices.test.ts": "export {}\n",
  "packages/catalog/web/test/support/files.ts": "export {}\n",
  "packages/catalog/web/test/fixtures/items.csv": "a\n",
  "packages/catalog/web/test/csvCorpus.ts": "export {}\n",
  "packages/catalog/web/test/Encoded.types.test.ts": "export {}\n",
  // A flat package's files and tests, the kit's vendored folders, a domain's unlisted modules and the app's server.
  "packages/client/src/Foo/X.atoms.ts": "export {}\n",
  "packages/client/test/Api.test.ts": "export {}\n",
  "packages/foundation/ui-system/ui/src/components/data-grid/grid.tsx": "export {}\n",
  "packages/foundation/ui-system/ui/test/Theme.test.ts": "export {}\n",
  "packages/catalog/domain/src/Import/Import.aggregate.ts": "export {}\n",
  "packages/catalog/domain/test/Import.test.ts": "export {}\n",
  "apps/shop/src/server/Api.ts": "export {}\n",
  "apps/shop/test/server/Api.test.ts": "export {}\n",
  "apps/shop/test/Smoke.test.ts": "export {}\n"
}

const file = "packages/catalog/web/src/Upload.atoms.ts"
const ledgerPart = "packages/catalog/web/ledgers/module-folders.json"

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
  const found = yield* moduleFolders()
  return printed(render(ModuleFoldersFinding.moduleFoldersSentence)(found))
})

const notRead = `the packages with module folders are read (a slice's web package, the review region, the app's src/web/ and test/web/), from their paths and package.json alone; internal/ folders are block-files', a file under test/ that is no *.test.ts(x) is no test, nor is the drift test encoded:write writes, and a flat package (the client, the kit, the form package) is not read; the files in ${moduleFoldersLedger} are listed`

const clean = `out: module-folders:check OK  every file of a package with module folders sits in a listed module or among the context's own files, and every test in test/<Module>/ (${notRead})`

const refused = `err: module-folders:check FAIL  a file of a package with module folders is out of its module, or a list of modules does not hold. Do what each line says (${notRead}):`

const standard = `docs/architecture.md, "Folders, and one to a file"`

/** What the law says of a root file of the catalog's web package that names no module. */
const rootWords = (at: string) =>
  `err: ${at}  sits at the root of its package's source, where only the context's own files sit (a stem that is the package's context, as Catalog.runtime.ts, and the app's entry): move it ${choose}, one of the modules listed in beep.modules of packages/catalog/web/package.json; see ${standard}`

describe("laws module-folders, over a repository", () => {
  it.effect(
    "passes the pilot, the context's root files, the app's entry and every file it does not read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(workspaces, inRepository())
      expect(said).toEqual([clean])
    })
  )

  it.effect(
    "refuses a new file out of its module, a test outside test/<Module>/ and a stray folder of the app",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(
        workspaces,
        inRepository({
          [file]: "export {}\n",
          "packages/catalog/web/test/Upload.test.ts": "export {}\n",
          "packages/review/src/Region.component.tsx": "export {}\n",
          "apps/shop/src/web/lib/Api.runtime.ts": "export {}\n",
          "apps/shop/test/web/failures.test.ts": "export {}\n"
        })
      )
      expect(said).toEqual([
        refused,
        `err: apps/shop/src/web/lib/Api.runtime.ts  sits in a folder that is not one of the modules listed in beep.modules of apps/shop/package.json: move it ${choose}, or list its module there; see ${standard}`,
        // The app lists no module yet: its test goes under the web folder of its tests, into a module made and listed first.
        `err: apps/shop/test/web/failures.test.ts  is a test outside the test folder of a listed module: move it ${chooseTest("apps/shop/test/web/")}, once you make that module's folder and list it in beep.modules of apps/shop/package.json, which lists none yet; see ${standard}`,
        rootWords(file),
        `err: packages/catalog/web/test/Upload.test.ts  is a test outside the test folder of a listed module: move it ${chooseTest("packages/catalog/web/test/")}, one of the modules listed in beep.modules of packages/catalog/web/package.json; see ${standard}`,
        `err: packages/review/src/Region.component.tsx  sits at the root of its package's source, where only the context's own files sit (a stem that is the package's context, as Catalog.runtime.ts, and the app's entry): move it ${choose}, once you make that module's folder and list it in beep.modules of packages/review/package.json, which lists none yet; see ${standard}`
      ])
    })
  )

  it.effect(
    "refuses a package with module folders that lists none, a flat package that lists some, and a listed module with no file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(
        workspaces,
        inRepository({
          "packages/review/package.json": json({ name: "@x/review", beep: { family: "ui-system", layer: "review" } }),
          "packages/client/package.json": json({ name: "@x/client", beep: { family: "web-kit", modules: ["Api"] } }),
          "packages/catalog/web/package.json": json({
            name: "@x/catalog-web",
            beep: { family: "context", context: "catalog", layer: "web", modules: ["Notices", "Upload"] }
          })
        })
      )
      expect(said).toEqual([
        refused,
        `err: packages/review/package.json  lists no module folders, though its package has them (a slice's web package, the review region, the app's src/web/): write "beep": { "modules": [...] }, each module a folder named for what the person sees, [] while it has none; see ${standard}`,
        `err: packages/client/package.json  lists module folders, but its package is flat (only a slice's web package, the review region and the app's src/web/ have module folders): take beep.modules off; see ${standard}`,
        `err: packages/catalog/web/package.json  lists the module "Upload", but packages/catalog/web/src/Upload/ holds no file: take it off the list, or move the module's files there; see ${standard}`
      ])
    })
  )

  it.effect(
    "holds a listed file, refuses an unlisted one, and lets the ledger only shrink",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const held = { ...workspaces, [ledgerPart]: json(R.singleton(file, 1)), [file]: "export {}\n" }
      const kept = yield* inTree(held, inRepository())
      expect(kept).toEqual([
        `out: module-folders:check OK  no new file out of its module: ${moduleFoldersLedger} still lists 1 file out of place (${notRead})`
      ])
      // A second file out of place is refused though the first is listed.
      const other = "packages/catalog/web/src/Imports.atoms.ts"
      const unlisted = yield* inTree(held, inRepository(R.singleton(other, "export {}\n")))
      expect(unlisted).toEqual([refused, rootWords(other)])
      // A file the ledger at main does not list cannot be added to it.
      const added = yield* inTree(
        held,
        inRepository({ [other]: "export {}\n", [ledgerPart]: json({ [file]: 1, [other]: 1 }) })
      )
      expect(added).toContain(
        `err: ${other}  is in ${ledgerPart} but not on main: a ledger only loses files. Fix the file instead, or, if its places came from files main lists (a split, or a move git does not see), write its line as { "places": 1, "from": [those files] }`
      )
      const raised = yield* inTree(held, inRepository(R.singleton(ledgerPart, json(R.singleton(file, 2)))))
      expect(raised).toContain(
        `err: ${file}  is held at 2 in ${ledgerPart}, above the 1 main holds it to: a number only falls`
      )
      // A listed file that is gone takes its line off.
      const gone = yield* inTree(
        held,
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* repo.run("git", ["rm", "-q", file])
          const found = yield* moduleFolders()
          return printed(render(ModuleFoldersFinding.moduleFoldersSentence)(found))
        })
      )
      expect(gone).toContain(
        `err: ${file}  is in ${ledgerPart} but the law reads no file at that path (deleted, ignored or out of its reach): take its line off, so a new file at its path inherits nothing`
      )
    })
  )

  it.effect(
    "takes a line off when its file moves into its module, and lets it follow a move to another wrong place",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const held = { ...workspaces, [ledgerPart]: json(R.singleton(file, 1)), [file]: "export {}\n" }
      const moveTo: {
        (ledger: R.ReadonlyRecord<string, number>): (to: string) => TreeResult<ReadonlyArray<string>, RepoError, Repo>
        (to: string, ledger: R.ReadonlyRecord<string, number>): TreeResult<ReadonlyArray<string>, RepoError, Repo>
      } = dual(2, (to: string, ledger: R.ReadonlyRecord<string, number>) =>
        inTree(
          held,
          Effect.gen(function* () {
            const repo = yield* Repo
            yield* onMain()
            yield* repo.run("mkdir", ["-p", repo.dirname(repo.join(repo.root, to))])
            yield* repo.run("git", ["mv", file, to])
            yield* repo.write(repo.join(repo.root, ledgerPart), json(ledger))
            const found = yield* moduleFolders()
            return printed(render(ModuleFoldersFinding.moduleFoldersSentence)(found))
          })
        )
      )
      const home = "packages/catalog/web/src/Notices/Upload.atoms.ts"
      const intoModule = yield* moveTo(home, R.singleton(home, 1))
      expect(intoModule).toContain(
        `err: ${home}  is listed in ${moduleFoldersLedger} but breaks the rule no more: take its line off`
      )
      const cleaned = yield* moveTo(home, {})
      expect(cleaned).toEqual([clean])
      const astray = "packages/catalog/web/src/lib/Upload.atoms.ts"
      const followed = yield* moveTo(astray, R.singleton(astray, 1))
      expect(followed).toEqual([expect.stringContaining("out: module-folders:check OK  no new file out of its module")])
    })
  )
})
