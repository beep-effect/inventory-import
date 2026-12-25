/**
 * A checkout that has built, tested and run a local stack gives every law the hash a new checkout gives it, so CI
 * replays what the workstation stored. Turbo itself says so: the real declarations of the laws run over a small
 * repository, whose every script does nothing but the one that writes the generated tests. One copy is new and one
 * holds what earlier runs leave behind. A change to a file that decides a law still changes its hash.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"

import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { decodeJsonc } from "../src/Text.schema.ts"
import { lawPackage, lawPackageDir } from "../src/Turbo.schema.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain } from "./support/tree.ts"

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

/** The packages beside the CLI whose own `turbo.json` declares a task that read what an earlier run left. */
const declaring: R.ReadonlyRecord<string, ReadonlyArray<string>> = {
  "apps/docs": ["build"],
  "packages/access/domain": ["mutants", "mutants:sample"],
  "packages/catalog/contract": ["mutants", "mutants:sample"],
  "packages/review": ["mutants", "mutants:sample"]
}

/** The CLI's own fast tests, which read the manifests of every workspace as its laws do. */
const testSets: ReadonlyArray<string> = ["test", "test:second", "test:third"]

/** The root's manifest, as far as turbo reads it. */
class RootManifest extends S.Opaque<RootManifest, { readonly brand: unique symbol }>()(
  S.Struct({ packageManager: S.String, workspaces: S.Array(S.String) })
) {}

/** A turbo.json, as far as which tasks it stores. */
class Stored extends S.Opaque<Stored, { readonly brand: unique symbol }>()(
  S.Struct({ tasks: S.Record(S.String, S.Struct({ cache: S.Boolean.pipe(S.OptionFromOptionalKey) })) })
) {}

/** What turbo writes of a run: each task's hash, the one it looked up in the cache. */
class RunSummary extends S.Opaque<RunSummary, { readonly brand: unique symbol }>()(
  S.Struct({ tasks: S.Array(S.Struct({ taskId: S.String, hash: S.String })) })
) {}

/** What stands for the writer: it leaves in each `test` folder only what it writes, from a text no task reads itself. */
const writer = A.join(
  [
    "rm -rf ../*/test ../*/*/test",
    "mkdir -p ../kernel/test/doc-examples",
    "cp ../../.scratch/written.txt ../kernel/test/doc-examples/kept.1.ts",
    "cp ../../.scratch/written.txt ../kernel/test/Encoded.types.test.ts"
  ],
  " && "
)

/** What an install, a build, a test run, a local stack and an earlier writer leave in a checkout. Git ignores each. */
const leftBehind: Tree = {
  "packages/kernel/test/doc-examples/deleted.1.ts": "export const old = 1\n",
  "packages/kernel/test/doc-examples/kept.1.ts": "export const old = 1\n",
  "packages/kernel/test/Encoded.types.test.ts": "export const old = 1\n",
  "packages/access/domain/test/doc-examples/deleted.1.ts": "export const old = 1\n",
  "packages/access/domain/test/Encoded.types.test.ts": "export const old = 1\n",
  "packages/catalog/contract/test/doc-examples/deleted.1.ts": "export const old = 1\n",
  "packages/catalog/contract/test/Encoded.types.test.ts": "export const old = 1\n",
  "packages/review/test/doc-examples/deleted.1.ts": "export const old = 1\n",
  "packages/review/test/Encoded.types.test.ts": "export const old = 1\n",
  "packages/patches/test/Encoded.types.test.ts": "export const old = 1\n",
  "packages/patches/.turbo/turbo-test.log": "old\n",
  "packages/kernel/node_modules/.vitest-cache/module.js": "old\n",
  "packages/infra/.alchemy/log/run.json": "{}\n",
  "packages/infra/.alchemy/bundles/worker/worker.js": "old\n",
  "apps/inventory/node_modules/.vite/deps/library.js": "old\n",
  "apps/inventory/node_modules/.vite/deps/package.json": "{}\n",
  "packages/kernel/node_modules/.vite/deps_ssr/package.json": "{}\n",
  "apps/inventory/node_modules/.vite-temp/vite.config.mjs": "old\n",
  "apps/inventory/node_modules/.mf/cf.json": "{}\n",
  "apps/inventory/node_modules/.tmp/tsconfig.app.tsbuildinfo": "old\n",
  "apps/inventory/dist/index.js": "old\n",
  "apps/inventory/.cloudflare/output/worker.js": "old\n",
  "apps/inventory/.cloudflare/output/config.json": "{}\n",
  "apps/inventory/.alchemy/local/worker.js": "old\n",
  "apps/inventory/.alchemy/state.json": "{}\n",
  "apps/inventory/.scratch/bundle/client.json": "{}\n",
  "apps/inventory/.wrangler/deploy/config.json": "{}\n",
  "apps/inventory/.wrangler/state/rows.sqlite": "old\n",
  "apps/inventory/.dev.vars": "KEY=old\n",
  "apps/inventory/.dev.vars.backup": "KEY=old\n",
  "apps/taxonomy/.generated/terms.public-index.json": "{}\n",
  "packages/infra/env/op.env.local": "KEY=old\n",
  "packages/infra/env/op.env.local.backup": "KEY=old\n",
  ".scratch/copy/packages/kernel/src/Kernel.ts": "export const old = 1\n",
  ".scratch/copy/packages/kernel/package.json": "{}\n",
  ".scratch/copy/packages/kernel/tsconfig.json": "{}\n",
  ".scratch/copy/packages/kernel/vendor.json": "{}\n",
  ".scratch/copy/.gitignore": "dist\n",
  ".idea/.gitignore": "workspace.xml\n",
  ".idea/workspace.xml": "<project />\n",
  ".claude/settings.local.json": "{}\n",
  "scratchpad/experiments/probe/.state/result.json": "{}\n",
  ".agents/traits/traits.sqlite": "old\n",
  ".agents/traits/traits.sqlite-wal": "old\n",
  ".fallow/cache/.gitignore": "*\n"
}

/** The repository as a new checkout holds it, with the real declarations, and what turbo says of it. */
export interface CheckoutShape {
  /** The files git holds, with what an install adds. */
  readonly tree: Tree
  /** The tasks to ask turbo about. */
  readonly tasks: ReadonlyArray<string>
  /** Each task's hash in this checkout. */
  readonly hashes: R.ReadonlyRecord<string, string>
}

class Checkout extends Context.Service<Checkout, CheckoutShape>()(
  "@beep/repo-cli/test/TurboSameHashes.test/Checkout"
) {}

/** Runs the tasks over a copy of the repository written for this run alone, and reads the hash turbo gave each. */
const hashesOf = Effect.fn("hashesOf")(function* (input: {
  readonly tree: Tree
  readonly tasks: ReadonlyArray<string>
}): Effect.fn.Return<R.ReadonlyRecord<string, string>, RepoError, Repo> {
  const real = yield* Repo
  const turbo = real.join(real.root, "node_modules/.bin/turbo")
  return yield* inTree(
    input.tree,
    Effect.gen(function* () {
      yield* onMain()
      const repo = yield* Repo
      // Only this run's own folder holds results, so nothing is read from the machine's store or the shared one.
      const answer = yield* repo.run(
        turbo,
        [
          "run",
          ...input.tasks,
          "--summarize",
          "--no-update-notifier",
          "--cache=local:rw",
          `--cache-dir=${repo.join(repo.root, ".turbo/cache")}`
        ],
        {
          cwd: repo.root,
          env: { TURBO_TELEMETRY_DISABLED: "1", TURBO_INVOCATION_DIR: repo.root }
        }
      )
      if (answer.code !== 0) {
        return yield* RepoError.make({ path: "turbo", message: `${answer.stdout}\n${answer.stderr}` })
      }
      const runs = yield* repo.entries(repo.join(repo.root, ".turbo/runs"))
      expect(runs).toHaveLength(1)
      const summaries = yield* Effect.forEach(
        runs,
        (run) => Effect.flatMap(repo.text(run.path), (text) => decodeJsonc(RunSummary)(run.name, text)),
        { concurrency: 1 }
      )
      return R.fromEntries(
        A.flatMap(summaries, ({ tasks }) =>
          A.flatMap(tasks, ({ hash, taskId }) => (A.contains(input.tasks, taskId) ? [[taskId, hash] as const] : []))
        )
      )
    })
  )
})

const checkout = Layer.effect(
  Checkout,
  Effect.gen(function* () {
    const repo = yield* Repo
    const read = (file: string) => repo.text(repo.join(repo.root, file))
    const root = yield* Effect.flatMap(read("package.json"), (text) => decodeJsonc(RootManifest)("package.json", text))
    const own = `${lawPackageDir}/turbo.json`
    const ownText = yield* read(own)
    const { tasks: ownTasks } = yield* decodeJsonc(Stored)(own, ownText)
    // Every law of the CLI's own file that turbo stores, so a law added later is held to the same rule, and its tests.
    const laws = A.filter(
      R.keys(R.filter(ownTasks, ({ cache }) => O.getOrElse(cache, () => true))),
      (task) => Str.endsWith(":check")(task) || Str.endsWith(":prove")(task) || A.contains(testSets, task)
    )
    const scriptsOf: R.ReadonlyRecord<string, R.ReadonlyRecord<string, string>> = {
      ...R.map(declaring, (names) => R.fromIterableWith(names, (name) => [name, "true"])),
      [lawPackageDir]: R.fromIterableWith(laws, (name) => [name, "true"]),
      "packages/patches": { "patches:installed": "true", "generated:write": writer }
    }
    // Every workspace by its name, since the declarations wait for tasks of packages by name.
    const workspaces = yield* repo.workspaces
    const named = A.map(workspaces, ({ dir, manifest }) => ({
      dir: repo.relative(dir, repo.root),
      name: O.getOrElse(manifest.name, () => "")
    }))
    const manifests = R.fromIterableWith(named, ({ dir, name }) => [
      `${dir}/package.json`,
      json({ name, scripts: R.get(scriptsOf, dir).pipe(O.getOrElse(R.empty<string, string>)) })
    ])
    const declarations = yield* Effect.forEach(
      ["turbo.json", own, "packages/patches/turbo.json", ...A.map(R.keys(declaring), (dir) => `${dir}/turbo.json`)],
      (file) => Effect.map(read(file), (text) => [file, text] as const),
      { concurrency: 1 }
    )
    const tree: CheckoutShape["tree"] = {
      ...manifests,
      ...R.fromEntries(declarations),
      "package.json": json(Struct.assign(root, { name: "fixture", private: true })),
      "bun.lock": json({ lockfileVersion: 1, workspaces: { "": { name: "fixture" } }, packages: {} }),
      ".gitignore": A.join(
        [
          "node_modules/",
          "dist/",
          ".turbo/",
          ".alchemy",
          ".cloudflare/",
          ".scratch/",
          ".state/",
          ".idea",
          ".wrangler",
          ".claude/settings.local.json",
          "op.env.local*",
          ".fallow/",
          "traits.sqlite*",
          ".dev.vars*",
          "!.dev.vars.example",
          "**/test/doc-examples/",
          "**/test/Encoded.types.test.ts",
          ""
        ],
        "\n"
      ),
      "packages/kernel/.gitignore": "coverage\n",
      // Its generated index is ignored by a file of its own, as in the repository.
      "apps/taxonomy/.gitignore": ".generated/\n",
      "packages/kernel/src/Kernel.ts": "export const kernel = 1\n",
      "packages/infra/env/op.env": "KEY=\n",
      ".claude/settings.json": "{}\n",
      ".scratch/written.txt": "export const written = 1\n",
      "packages/access/domain/src/Access.ts": "export const access = 1\n",
      "packages/kernel/node_modules/library/index.d.ts": "export declare const library: number\n",
      "apps/inventory/src/App.ts": "export const app = 1\n",
      "apps/inventory/.dev.vars.example": "KEY=\n",
      "node_modules/library/package.json": json({ name: "library", version: "1.0.0" })
    }
    const nameOf = (dir: string) =>
      A.findFirst(named, (one) => one.dir === dir).pipe(
        O.map(({ name }) => name),
        O.getOrThrow
      )
    const tasks: CheckoutShape["tasks"] = [
      ...A.map(laws, (law) => `${lawPackage}#${law}`),
      ...A.flatMap(R.toEntries(declaring), ([dir, names]) => A.map(names, (name) => `${nameOf(dir)}#${name}`))
    ]
    const hashes: CheckoutShape["hashes"] = yield* hashesOf({ tree, tasks })
    return Checkout.of({ tree, tasks, hashes })
  })
).pipe(Layer.provideMerge(here))

/** The tasks whose hash is another once the files given are written over a new checkout. */
const movedBy = Effect.fn("movedBy")(function* (
  written: Tree
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Checkout | Repo> {
  const { hashes, tasks, tree } = yield* Checkout
  const after = yield* hashesOf({ tree: { ...tree, ...written }, tasks })
  return A.filter(tasks, (task) => !Eq.equals(R.get(hashes, task), R.get(after, task)))
})

const law = (name: string): string => `${lawPackage}#${name}:check`

/** The laws that open a type engine over the whole repository. */
const typed = A.map(["deprecated", "misused-spread", "promises", "typed-lint"], law)

layer(checkout, { timeout: "120 seconds" })("a law's hash in two checkouts of one commit", (it) => {
  it.effect(
    "is the same in a new checkout and in one that has built, tested and run a local stack",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Checkout | Repo> {
      const { hashes, tasks } = yield* Checkout
      // Each task has a hash: one turbo did not run would be equal in both by being absent from both.
      expect(A.sort(R.keys(hashes), Str.Order)).toEqual(A.sort(tasks, Str.Order))
      expect(A.filter(R.values(hashes), Str.isEmpty)).toEqual([])
      expect(tasks).toEqual(expect.arrayContaining(typed))
      const moved = yield* movedBy(leftBehind)
      expect(moved).toEqual([])
    }),
    { timeout: 120_000 }
  )

  it.effect.each([
    {
      change: "a package's source",
      written: { "packages/kernel/src/Kernel.ts": "export const kernel = 2\n" },
      moves: [
        ...typed,
        ...A.map(
          [
            "boundaries",
            "discarded-nested-effect",
            "imports",
            "schema-operations",
            "utf8-byte-size",
            "shared-laws",
            "clones",
            "format"
          ],
          law
        ),
        "@inventory/docs#build",
        "@inventory/access-domain#mutants"
      ],
      keeps: [law("config-sync")]
    },
    {
      change: "an app's source",
      written: { "apps/inventory/src/App.ts": "export const app = 2\n" },
      moves: [
        ...typed,
        ...A.map(
          [
            "boundaries",
            "discarded-nested-effect",
            "schema-operations",
            "utf8-byte-size",
            "shared-laws",
            "ontology-terms",
            "scripts"
          ],
          law
        )
      ],
      keeps: ["@inventory/access-domain#mutants"]
    },
    {
      change: "a manifest an install wrote at the root",
      written: { "node_modules/library/package.json": json({ name: "library", version: "1.0.1" }) },
      moves: [...typed, law("utf8-byte-size")],
      keeps: [law("boundaries"), "@inventory/docs#build"]
    },
    {
      change: "a type declaration an install wrote beside a package",
      written: { "packages/kernel/node_modules/library/index.d.ts": "export declare const library: string\n" },
      moves: [law("imports"), law("schema-operations")],
      keeps: [law("boundaries"), "@inventory/docs#build"]
    },
    {
      change: "a manifest an install wrote beside a package",
      written: { "packages/kernel/node_modules/library/package.json": json({ name: "library", version: "1.0.1" }) },
      moves: [
        ...A.map(["clients", "identity", "imports", "screens", "vendor"], law),
        ...A.map(testSets, (name) => `${lawPackage}#${name}`)
      ],
      keeps: [law("boundaries"), "@inventory/docs#build"]
    },
    {
      change: "what the writer of the generated tests writes",
      written: { ".scratch/written.txt": "export const written = 2\n" },
      moves: [...typed, ...A.map(["boundaries", "discarded-nested-effect", "model-inputs"], law)],
      keeps: [law("utf8-byte-size"), law("imports"), "@inventory/docs#build", "@inventory/access-domain#mutants"]
    },
    {
      change: "a package's own list of the files git ignores",
      written: { "packages/kernel/.gitignore": "build\n" },
      moves: A.map(["shared-laws", "clones", "cycles", "fallow-projects", "record-counts", "tags"], law),
      keeps: [law("boundaries"), law("promises")]
    },
    {
      change: "the shared settings of an agent, which git holds",
      written: { ".claude/settings.json": json({ hooks: {} }) },
      moves: A.map(["ontology-terms", "conflict-markers", "decision-pointers", "format", "keys", "scripts"], law),
      keeps: [law("boundaries"), law("promises")]
    },
    {
      change: "the names of the secrets, which git holds",
      written: { "packages/infra/env/op.env": "OTHER=\n" },
      moves: A.map(["conflict-markers", "decision-pointers", "format", "keys", "schema-operations", "scripts"], law),
      keeps: [law("boundaries"), law("promises")]
    },
    {
      change: "the example of an app's variables, which git holds",
      written: { "apps/inventory/.dev.vars.example": "OTHER=\n" },
      moves: A.map(["conflict-markers", "decision-pointers", "format", "keys", "schema-operations", "scripts"], law),
      keeps: [law("boundaries"), law("promises")]
    }
  ])(
    "is another after a change to $change, for the laws that read it",
    Effect.fnUntraced(function* ({ keeps, moves, written }): Effect.fn.Return<void, RepoError, Checkout | Repo> {
      const moved = yield* movedBy(written)
      expect(moved).toEqual(expect.arrayContaining(moves))
      expect(A.intersection(moved, keeps)).toEqual([])
    }),
    { timeout: 120_000 }
  )
})
