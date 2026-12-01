/**
 * Each family's file plan and manifest keys equal a real sibling's (goals/create-package, step 2): the files outside
 * `src/`, `test/` and `ledgers/` that git holds in the sibling's folder, and the top-level keys, script names and
 * `beep` keys of its `package.json` (a package with module folders lists `beep.modules`, and so does its shell). A
 * sibling's entry the empty shell does not have is named with its reason, and so is one only the shell has; nothing
 * else may differ. Sources are not compared, a sibling's code being its own, but for one rule of a package with module
 * folders: the files the shell writes in its first module's `src/<Module>/` (its data file, `<Module>.data.ts`, decision
 * of 2026-11-30) are held by every module the sibling lists (catalog-web's `Notices` holds `Notices.data.ts`), and one
 * that is not, or a sibling that lists no module (the review region), is named with its reason.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { filesOf, manifestOf } from "../src/commands/CreatePackage/CreatePackage.data.ts"
import { moduleOf, targetOf } from "../src/commands/CreatePackage/CreatePackage.rules.ts"
import { PackageJson, PackageRequest } from "../src/commands/CreatePackage/CreatePackage.schema.ts"

const here = new URL("../../../../../", import.meta.url).pathname

/** One family and layer or kind, the sibling it is held to, and what may differ, each with its reason. */
interface Case {
  readonly label: string
  readonly request: PackageRequest.Encoded
  readonly sibling: string
  /** Files of the sibling the shell has not, by path or folder prefix, with the reason. */
  readonly siblingFiles: Readonly<Record<string, string>>
  /** Files of the shell the sibling has not, with the reason. */
  readonly shellFiles: Readonly<Record<string, string>>
  /** Top-level `package.json` keys, script names and `beep` keys of the sibling the shell has not, with the reason. */
  readonly siblingKeys: Readonly<Record<string, string>>
  /**
   * Files of the shell's first module (`src/<Module>/`, its name written `<Module>`) that not every module the sibling
   * lists in `beep.modules` holds, or that no module holds because it lists none, with the reason. None for a package
   * with no module folders, whose shell has no module.
   */
  readonly moduleFiles: Readonly<Record<string, string>>
}

const cases: ReadonlyArray<Case> = [
  {
    label: "context contract",
    request: { name: "pricing", family: "context", layer: "contract" },
    sibling: "packages/catalog/contract",
    siblingFiles: {},
    shellFiles: {},
    siblingKeys: {},
    moduleFiles: {}
  },
  {
    label: "context domain",
    request: { name: "pricing", family: "context", layer: "domain" },
    sibling: "packages/catalog/domain",
    siblingFiles: { "mutants/": "the mutation run's settings and notes come with its first rules worth mutating" },
    shellFiles: {},
    siblingKeys: {
      "scripts.prove":
        "vitest exits 1 when a project matches no file: the script comes with the first proof (round four)",
      "scripts.verify": "the same, with the first search under Verify (round four)",
      "scripts.explore": "the nightly's longer search: the catalog's alone",
      "scripts.mutants": "comes with mutants/",
      "scripts.mutants:sample": "comes with mutants/"
    },
    moduleFiles: {}
  },
  {
    label: "context host",
    request: { name: "pricing", family: "context", layer: "host" },
    sibling: "packages/catalog/host",
    siblingFiles: {},
    shellFiles: {},
    siblingKeys: {},
    moduleFiles: {}
  },
  {
    label: "context web",
    request: { name: "pricing", family: "context", layer: "web", module: "Prices" },
    sibling: "packages/catalog/web",
    siblingFiles: {},
    shellFiles: {},
    siblingKeys: { "scripts.fold": "the review region's long property: the catalog's alone" },
    moduleFiles: {}
  },
  {
    label: "drivers",
    request: { name: "stripe", family: "drivers" },
    sibling: "packages/drivers/d1",
    siblingFiles: { "wrangler.d1-test.jsonc": "the local D1 its slow test runs against: the D1 driver's alone" },
    shellFiles: {},
    siblingKeys: {
      peerDependencies: "the Cloudflare packages the D1 driver expects of its host",
      peerDependenciesMeta: "which of those are optional",
      "scripts.test:slow": "comes with the first slow test"
    },
    moduleFiles: {}
  },
  {
    label: "drivers",
    request: { name: "stripe", family: "drivers" },
    sibling: "packages/drivers/openrouter",
    siblingFiles: {},
    shellFiles: {},
    siblingKeys: {},
    moduleFiles: {}
  },
  {
    label: "foundation modeling",
    request: { name: "money", family: "foundation", kind: "modeling" },
    sibling: "packages/foundation/modeling/csv",
    siblingFiles: { ".oxlintrc.json": "the csv reader's own lint settings" },
    shellFiles: {},
    siblingKeys: {},
    moduleFiles: {}
  },
  {
    label: "foundation modeling",
    request: { name: "money", family: "foundation", kind: "modeling" },
    sibling: "packages/foundation/modeling/vocabulary",
    siblingFiles: {},
    shellFiles: {},
    siblingKeys: {},
    moduleFiles: {}
  },
  {
    label: "tooling",
    request: { name: "release-notes", family: "tooling" },
    sibling: "packages/tooling/tool/cli",
    siblingFiles: {
      ".oxlintrc.json": "the CLI's own lint settings",
      "turbo.json": "the files across the repository the CLI's own tests read, named as inputs",
      "vitest.slow.config.ts": "comes with the first slow test"
    },
    shellFiles: {},
    siblingKeys: { bin: "the `beep` command", "scripts.test:slow": "comes with the first slow test" },
    moduleFiles: {}
  },
  {
    label: "ui-system review",
    request: { name: "charts", family: "ui-system", layer: "review", module: "Charts" },
    sibling: "packages/review",
    siblingFiles: {},
    shellFiles: {},
    siblingKeys: {},
    moduleFiles: {
      "src/<Module>/<Module>.data.ts":
        "the review region lists no module yet (its beep.modules is []), so none of its modules holds a data file; a new review package starts with one, as a web package does"
    }
  },
  {
    label: "ui-system library",
    request: { name: "charts", family: "ui-system", layer: "library" },
    sibling: "packages/foundation/ui-system/ui",
    siblingFiles: {
      ".oxlintrc.kit.json": "the lint of the installed components, the kit's alone",
      "strict-ceiling.json": "the kit's ledger of strict-mode errors in vendored components",
      "tsconfig.base.json": "the kit's compiler settings, which its consumers extend"
    },
    shellFiles: { "tsconfig.test.json": "the kit compiles its tests in its one project; a new package keeps two" },
    siblingKeys: {},
    moduleFiles: {}
  }
]

const sorted = A.sort(Order.String)

/** Whether a path is one of `listed`: the path itself, or under a folder named with a trailing slash. */
const listedIn =
  (listed: Readonly<Record<string, string>>) =>
  (path: string): boolean =>
    A.some(R.keys(listed), (entry) => (Str.endsWith("/")(entry) ? Str.startsWith(entry)(path) : entry === path))

/**
 * A file of the package's shell: not its source or tests, nor its laws' ledgers (`ledgers/<law>.json`), which a law
 * writes for the files it counts, and which a new package, counted at nothing, never has (goals/merge-conflicts, step 4).
 */
const isShell = (path: string): boolean =>
  !Str.startsWith("src/")(path) && !Str.startsWith("test/")(path) && !Str.startsWith("ledgers/")(path)

/** The keys of one block of a manifest, each as `<block>.<key>`: none when the block is not there. */
const blockKeys =
  (block: string) =>
  (manifest: Readonly<Record<string, unknown>>): ReadonlyArray<string> =>
    R.get(manifest, block).pipe(
      O.flatMap(O.liftPredicate(S.is(S.Record(S.String, S.Unknown)))),
      O.map(R.keys),
      O.match({ onNone: A.empty<string>, onSome: (names) => A.map(names, (name) => `${block}.${name}`) })
    )

/**
 * A path of a module's source with the module's name written `<Module>`, so modules of two names compare: in
 * `Notices`, `src/Notices/Notices.data.ts` is `src/<Module>/<Module>.data.ts`. None for a path outside its folder.
 */
const inModule =
  (module: string) =>
  (path: string): O.Option<string> =>
    O.map(O.liftPredicate(Str.startsWith(`src/${module}/`))(path), (inside) => {
      const rest = Str.slice(Str.length(`src/${module}/`))(inside)
      return `src/<Module>/${Str.startsWith(`${module}.`)(rest) ? `<Module>${Str.slice(Str.length(module))(rest)}` : rest}`
    })

/** The modules a manifest lists in `beep.modules`: none when it lists none. */
const listedModules = (manifest: Readonly<Record<string, unknown>>): ReadonlyArray<string> =>
  R.get(manifest, "beep").pipe(
    O.flatMap(O.liftPredicate(S.is(S.Record(S.String, S.Unknown)))),
    O.flatMap((beep) => R.get(beep, "modules")),
    O.flatMap(O.liftPredicate(S.is(S.Array(S.String)))),
    O.getOrElse(A.empty<string>)
  )

/** A manifest's top-level keys, script names and `beep` keys, as `scripts.<name>` and `beep.<key>`. */
const keysOf = (manifest: Readonly<Record<string, unknown>>): ReadonlyArray<string> =>
  sorted(A.flatten([R.keys(manifest), blockKeys("scripts")(manifest), blockKeys("beep")(manifest)]))

const Manifest = S.Record(S.String, S.Unknown)

const real = Repo.layer({ cwd: here }).pipe(
  Layer.provide(Digest.layerWebCrypto),
  Layer.provideMerge(NodeServices.layer)
)

layer(real)("create-package parity", (it) => {
  for (const each of cases) {
    it.effect(
      `${each.label} has the files and keys of ${each.sibling}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, string | RepoError | S.SchemaError, Repo> {
        const repo = yield* Repo
        const target = yield* Effect.fromResult(
          targetOf(
            PackageRequest.make({
              name: each.request.name,
              family: each.request.family,
              layer: O.fromUndefinedOr(each.request.layer),
              kind: O.fromUndefinedOr(each.request.kind),
              module: O.fromUndefinedOr(each.request.module)
            })
          )
        )
        const listed = yield* repo.run("git", ["ls-files", "--", each.sibling], { cwd: repo.root })
        const siblingPaths = A.map(A.filter(Str.split("\n")(listed.stdout), Str.isNonEmpty), (path) =>
          Str.slice(Str.length(each.sibling) + 1)(path)
        )
        const siblingFiles = A.filter(siblingPaths, isShell)
        const shellFiles = A.filter(
          A.append(
            A.map(filesOf(target), (file) => file.path),
            "package.json"
          ),
          isShell
        )
        // Each named difference is one: it names a file of the one and none of the other.
        expect(
          A.filter(R.keys(each.siblingFiles), (entry) => {
            const names = listedIn({ [entry]: "" })
            return !A.some(siblingFiles, names) || A.some(shellFiles, names)
          })
        ).toStrictEqual([])
        expect(
          A.filter(
            R.keys(each.shellFiles),
            (entry) => !A.some(shellFiles, (path) => path === entry) || A.some(siblingFiles, (path) => path === entry)
          )
        ).toStrictEqual([])
        expect(sorted(A.filter(shellFiles, (path) => !listedIn(each.shellFiles)(path)))).toStrictEqual(
          sorted(A.filter(siblingFiles, (path) => !listedIn(each.siblingFiles)(path)))
        )

        const sibling = yield* repo.json(Manifest)(repo.join(repo.root, each.sibling, "package.json"))

        // The shell's first module holds what every module the sibling lists holds, but the named files.
        const shellModule = O.match(moduleOf(target), {
          onNone: A.empty<string>,
          onSome: (module) =>
            A.getSomes(
              A.map(
                A.map(filesOf(target), (file) => file.path),
                inModule(module)
              )
            )
        })
        const siblingModules = A.map(listedModules(sibling), (module) =>
          A.getSomes(A.map(siblingPaths, inModule(module)))
        )
        expect(shellModule).toStrictEqual(
          O.match(moduleOf(target), { onNone: A.empty<string>, onSome: () => ["src/<Module>/<Module>.data.ts"] })
        )
        expect(
          sorted(
            A.filter(
              shellModule,
              (path) =>
                A.isReadonlyArrayEmpty(siblingModules) || !A.every(siblingModules, (files) => A.contains(files, path))
            )
          )
        ).toStrictEqual(sorted(R.keys(each.moduleFiles)))
        const shell = yield* S.encodeEffect(PackageJson)(manifestOf({ target, description: O.none() }))
        expect(
          A.filter(
            R.keys(each.siblingKeys),
            (key) => !A.contains(keysOf(sibling), key) || A.contains(keysOf(shell), key)
          )
        ).toStrictEqual([])
        expect(keysOf(shell)).toStrictEqual(A.filter(keysOf(sibling), (key) => !R.has(each.siblingKeys, key)))
      })
    )
  }
})
