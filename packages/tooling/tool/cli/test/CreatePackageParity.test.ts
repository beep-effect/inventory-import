/**
 * Each family's file plan and manifest keys equal a real sibling's: the files outside
 * `src/`, `test/` and `ledgers/` that git holds in the sibling's folder, and the top-level keys, script names and
 * `beep` keys of its `package.json` (a package with module folders lists `beep.modules`, and so does its shell). A
 * sibling's entry the empty shell does not have is named with its reason, and so is one only the shell has; nothing
 * else may differ. Sources are not compared: a sibling's code is its own, and what its modules hold changes as its
 * screens are built. So the first module's data file a web or review shell writes (`<Module>.data.ts` in the
 * module's folder) is held here by no sibling: `CreatePackage.test.ts` holds that it is written, and the
 * slow test that a made package passes the laws, `module-folders` and `block-files` among them.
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
import { decodeJsonc } from "../src/Text.schema.ts"
import { lawPackageDir, lawsOf } from "../src/Turbo.schema.ts"
import { TurboFile } from "../src/commands/ConfigSync/ConfigSync.task.ts"
import { filesOf, manifestOf } from "../src/commands/CreatePackage/CreatePackage.data.ts"
import { targetOf } from "../src/commands/CreatePackage/CreatePackage.rules.ts"
import { PackageJson, PackageRequest, PackageTarget } from "../src/commands/CreatePackage/CreatePackage.schema.ts"
import type { FixtureRequest } from "./support/createPackage.ts"

const here = new URL("../../../../../", import.meta.url).pathname

/** One family and layer or kind, the sibling it is held to, and what may differ, each with its reason. */
interface Case {
  readonly label: string
  readonly request: FixtureRequest
  readonly sibling: string
  /** Files of the sibling the shell has not, by path or folder prefix, with the reason. */
  readonly siblingFiles: R.ReadonlyRecord<string, string>
  /** Files of the shell the sibling has not, with the reason. */
  readonly shellFiles: R.ReadonlyRecord<string, string>
  /** Top-level `package.json` keys, script names and `beep` keys of the sibling the shell has not, with the reason. */
  readonly siblingKeys: R.ReadonlyRecord<string, string>
}

const cases: ReadonlyArray<Case> = [
  {
    label: "context contract",
    request: { name: "pricing", family: "context", layer: "contract" },
    sibling: "packages/catalog/contract",
    siblingFiles: {
      "mutants/": "the mutation run's settings and notes come with its first rules worth mutating",
      "turbo.json": "the mutants' tasks and their inputs come with mutants/"
    },
    shellFiles: {},
    siblingKeys: {
      "scripts.mutants": "comes with mutants/",
      "scripts.mutants:sample": "comes with mutants/"
    }
  },
  {
    label: "context domain",
    request: { name: "pricing", family: "context", layer: "domain" },
    sibling: "packages/catalog/domain",
    siblingFiles: {
      ".oxlintrc.json": "generated catalog-domain boundary override piloted by goals/catalog-boundary-diagnostics",
      "mutants/": "the mutation run's settings and notes come with its first rules worth mutating"
    },
    shellFiles: {},
    siblingKeys: {
      "scripts.prove":
        "vitest exits 1 when a project matches no file: the script comes with the first proof (round four)",
      "scripts.verify": "the same, with the first search under Verify (round four)",
      "scripts.explore": "the nightly's longer search: the catalog's alone",
      "scripts.mutants": "comes with mutants/",
      "scripts.mutants:sample": "comes with mutants/"
    }
  },
  {
    label: "context host",
    request: { name: "pricing", family: "context", layer: "host" },
    sibling: "packages/catalog/host",
    siblingFiles: {},
    shellFiles: {},
    siblingKeys: { "scripts.test:slow": "comes with the first slow test" }
  },
  {
    label: "context web",
    request: { name: "pricing", family: "context", layer: "web", module: "Prices" },
    sibling: "packages/catalog/web",
    siblingFiles: {},
    shellFiles: {},
    siblingKeys: {
      "scripts.fold": "the review region's long property: the catalog's alone",
      "scripts.fold:second": "the second set of that property's files"
    }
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
    }
  },
  {
    label: "drivers",
    request: { name: "stripe", family: "drivers" },
    sibling: "packages/drivers/openrouter",
    siblingFiles: {},
    shellFiles: {},
    siblingKeys: {}
  },
  {
    label: "foundation browser",
    // The sibling was made by this command, not by hand, so this case pins the shell
    // against a later change to the command; it does not hold the command to an older practice.
    request: { name: "clipboard", family: "foundation", kind: "browser" },
    sibling: "packages/foundation/browser/browser",
    siblingFiles: {},
    shellFiles: {},
    siblingKeys: {}
  },
  {
    label: "foundation capability",
    // No capability package exists yet, so the shell is held to a foundation package that runs on Node: a capability
    // shell is that same shell in a folder of its own kind.
    request: { name: "walker", family: "foundation", kind: "capability" },
    sibling: "packages/foundation/primitive/redaction",
    siblingFiles: {},
    shellFiles: {},
    siblingKeys: {}
  },
  {
    label: "foundation modeling",
    request: { name: "money", family: "foundation", kind: "modeling" },
    sibling: "packages/foundation/modeling/csv",
    siblingFiles: { ".oxlintrc.json": "the csv reader's own lint settings" },
    shellFiles: {},
    siblingKeys: {}
  },
  {
    label: "foundation modeling",
    request: { name: "money", family: "foundation", kind: "modeling" },
    sibling: "packages/foundation/modeling/vocabulary",
    siblingFiles: {},
    shellFiles: {},
    siblingKeys: {}
  },
  {
    label: "tooling",
    request: { name: "release-notes", family: "tooling" },
    sibling: "packages/tooling/tool/cli",
    siblingFiles: {
      ".oxlintrc.json": "the CLI's own lint settings",
      "by-file-comparisons.json": "the both-ways comparisons the laws run by file are held to",
      "systemd/inventory-import-edit-hook.service": "refreshes the repository CLI's shared edit hook checkout",
      "systemd/inventory-import-edit-hook.timer": "schedules the repository CLI's edit hook refresh",
      "systemd/inventory-import-edit-hook.build.conf": "builds the hook file at the end of that refresh",
      "turbo.json": "the files across the repository the CLI's own tests read, and the laws' tasks, named as inputs",
      "vitest.slow.config.ts": "comes with the first slow test"
    },
    shellFiles: {},
    siblingKeys: {
      bin: "the `beep` command",
      "scripts.doc-workspace-inputs": "the CLI computes the shared documentation fingerprint once for all packages",
      "scripts.test:second": "the CLI's fast tests are cut into three sets for their time: a new package's fit in one",
      "scripts.test:slow": "comes with the first slow test",
      "scripts.test:third": "the third of those sets"
    }
  },
  {
    label: "ui-system review",
    request: { name: "charts", family: "ui-system", layer: "review", module: "Charts" },
    sibling: "packages/review",
    siblingFiles: {
      "mutants/": "the mutation run's settings and notes come with its first rules worth mutating",
      "turbo.json": "the mutants' tasks and their inputs come with mutants/"
    },
    shellFiles: {},
    siblingKeys: {
      "scripts.mutants": "comes with mutants/",
      "scripts.mutants:sample": "comes with mutants/"
    }
  },
  {
    label: "ui-system library",
    request: { name: "charts", family: "ui-system", layer: "library" },
    sibling: "packages/foundation/ui-system/ui",
    siblingFiles: {
      ".oxlintrc.kit.json": "the lint of the installed components, the kit's alone"
    },
    shellFiles: { "tsconfig.test.json": "the kit compiles its tests in its one project; a new package keeps two" },
    siblingKeys: {}
  }
]

const sorted = A.sort(Order.String)

/** The laws the tooling package's turbo.json declares, read beside the root's. */
const lawsHere = Effect.fnUntraced(function* (): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const read = Effect.fnUntraced(function* (file: string): Effect.fn.Return<TurboFile, RepoError> {
    const text = yield* repo.text(repo.join(repo.root, file))
    return yield* decodeJsonc(TurboFile)(file, text)
  })
  const root = yield* read("turbo.json")
  const own = yield* read(`${lawPackageDir}/turbo.json`)
  return lawsOf({ root: R.keys(root.tasks), own: R.keys(own.tasks) })
})

/** Whether a path is one of `listed`: the path itself, or under a folder named with a trailing slash. */
const listedIn =
  (listed: R.ReadonlyRecord<string, string>) =>
  (path: string): boolean =>
    R.some(listed, (_, entry) => (Str.endsWith("/")(entry) ? Str.startsWith(entry)(path) : entry === path))

/**
 * A file of the package's shell: not its source or tests, nor its laws' ledgers (a `<law>.json` of its ledgers folder),
 * which a law writes for the files it counts, and which a new package, counted at nothing, never has.
 */
const isShell = (path: string): boolean =>
  !Str.startsWith("src/")(path) && !Str.startsWith("test/")(path) && !Str.startsWith("ledgers/")(path)

/** The keys of one block of a manifest, each as `<block>.<key>`: none when the block is not there. */
const blockKeys =
  (block: string) =>
  (manifest: R.ReadonlyRecord<string, unknown>): ReadonlyArray<string> =>
    R.get(manifest, block).pipe(
      O.flatMap(O.liftPredicate(S.is(S.Record(S.String, S.Unknown)))),
      O.map(R.keys),
      O.match({ onNone: A.empty<string>, onSome: (names) => A.map(names, (name) => `${block}.${name}`) })
    )

/** A manifest's top-level keys, script names and `beep` keys, as `scripts.<name>` and `beep.<key>`. */
const keysOf = (manifest: R.ReadonlyRecord<string, unknown>): ReadonlyArray<string> =>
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
              description: "Read clipboard text.",
              name: each.request.name,
              family: each.request.family,
              layer: O.fromUndefinedOr(each.request.layer),
              kind: O.fromUndefinedOr(each.request.kind),
              module: O.fromUndefinedOr(each.request.module)
            })
          )
        )
        const listed = yield* repo.run("git", ["ls-files", "--", each.sibling], { cwd: repo.root })
        const siblingFiles = A.filter(
          A.map(A.filter(Str.split("\n")(listed.stdout), Str.isNonEmpty), (path) =>
            Str.slice(Str.length(each.sibling) + 1)(path)
          ),
          isShell
        )
        const shellFiles = A.filter(
          A.append(
            A.map(filesOf({ target, description: "Read clipboard text." }), (file) => file.path),
            "package.json"
          ),
          isShell
        )
        // Each named difference is one: it names a file of the one and none of the other.
        expect(
          A.filter(R.keys(each.siblingFiles), (entry) => {
            const names = listedIn(R.singleton(entry, ""))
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
        const shell = yield* PackageJson.encodeEffect(manifestOf({ target, description: "Read clipboard text." }))
        expect(shell.dependencies["@beep/identity"]).toBe("workspace:*")
        expect(shell.repository).toEqual({
          type: "git",
          url: "https://github.com/beep-effect/inventory-import.git",
          directory: PackageTarget.folderOf(target)
        })
        // A law's script line is the repository CLI's alone: each law its turbo.json declares,
        // named by that rule and not one by one.
        const laws = each.sibling === lawPackageDir ? yield* lawsHere() : A.empty<string>()
        const siblingKeys: R.ReadonlyRecord<string, string> = {
          ...each.siblingKeys,
          ...R.fromIterableWith(laws, (law) => [`scripts.${law}`, "a law of the check, a task of the CLI alone"])
        }
        expect(
          A.filter(
            R.keys(each.siblingKeys),
            (key) => !A.contains(keysOf(sibling), key) || A.contains(keysOf(shell), key)
          )
        ).toStrictEqual([])
        expect(keysOf(shell)).toStrictEqual(A.filter(keysOf(sibling), (key) => !R.has(siblingKeys, key)))
      })
    )
  }
})
