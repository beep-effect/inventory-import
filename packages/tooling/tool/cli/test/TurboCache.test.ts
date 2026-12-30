/**
 * What turbo's results rest on once they are shared between the workstation and CI, read from the
 * files turbo reads. A result stored on one machine is replayed on another, so each line here is one where a wrong
 * setting shares a secret or replays a result that is no longer true, and nothing else in the check would say so:
 * a build's stored files never hold the workstation's `.dev.vars`; the root depends on no workspace, which would put
 * that workspace's source into every task's hash; the one Node every task runs under is in every hash; and every file
 * of another package the CLI's own tests read is an input of their task, so a change there runs them again; and
 * the one task that writes every package's generated tests, `generated:write`, hashes the CLI's files that write them,
 * no other CLI file and no package's sources, and whatever collects or checks those tests waits for it; a package's check hashes the CLI's source only where its script starts the CLI; and the task every
 * task waits for, `patches:installed`, is the patches folder's, never the CLI's.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { decodeJsonc } from "../src/Text.schema.ts"
import { docModelsTask, docPackageScripts, lawPackage } from "../src/Turbo.schema.ts"
import { lawTasks, rootLaws } from "../src/commands/Check/CheckLaws.command.ts"
import { LedgerLaw, ledgerLawTask } from "../src/commands/Check/LedgerLaws.schema.ts"
import { readImports } from "../src/commands/Laws/internal/importsCode.ts"
import { installedTask } from "../src/commands/Patches/PatchesCheck.check.ts"
import {
  agentServerExclusions,
  agentServerPlaces,
  compilerProfileSource,
  rootSources,
  thirdSetGlobs,
  vitestConfigGlobs,
  workspaceManifestGlobs
} from "./support/rootSources.ts"

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

/** A list of globs, or none where the key is not written. */
const Globs = S.String.pipe(S.Array, S.OptionFromOptionalKey)

class Task extends S.Opaque<Task, { readonly brand: unique symbol }>()(
  S.Struct({
    cache: S.Boolean.pipe(S.OptionFromOptionalKey),
    dependsOn: Globs,
    // literal-case: Turbo reads the input hashing mode as "jit" in turbo.json.
    inputs: S.Array(S.Union([S.String, S.Struct({ mode: S.Literal("jit"), globs: S.Array(S.String) })])).pipe(
      S.OptionFromOptionalKey
    ),
    outputs: Globs
  })
) {}

/** A turbo.json, as far as these rules read it. */
class TurboFile extends S.Opaque<TurboFile, { readonly brand: unique symbol }>()(
  S.Struct({
    global: S.Struct({ inputs: Globs }).pipe(S.OptionFromOptionalKey),
    tasks: S.Record(S.String, Task)
  })
) {}

class Manifest extends S.Opaque<Manifest, { readonly brand: unique symbol }>()(
  S.Struct({
    dependencies: S.OptionFromOptionalKey(S.Record(S.String, S.String)),
    devDependencies: S.OptionFromOptionalKey(S.Record(S.String, S.String)),
    scripts: S.OptionFromOptionalKey(S.Record(S.String, S.String))
  })
) {}

/** A turbo.json as far as which variables enter a hash: the mode, the global `env`, and each task's `env`. */
class EnvFile extends S.Opaque<EnvFile, { readonly brand: unique symbol }>()(
  S.Struct({
    global: S.Struct({ envMode: S.String.pipe(S.OptionFromOptionalKey), env: Globs }).pipe(S.OptionFromOptionalKey),
    tasks: S.Record(S.String, S.Struct({ env: Globs }))
  })
) {}

/** Every turbo.json: the root's, and each workspace's that has one. */
const turboFiles = Effect.gen(function* () {
  const repo = yield* Repo
  const workspaces = yield* repo.workspaces
  const candidates = A.map([repo.root, ...A.map(workspaces, (workspace) => workspace.dir)], (dir) =>
    repo.join(dir, "turbo.json")
  )
  const present = yield* Effect.filter(candidates, (path) => repo.exists(path), { concurrency: 1 })
  return yield* Effect.forEach(
    present,
    Effect.fnUntraced(function* (path): Effect.fn.Return<
      { readonly file: string; readonly decoded: TurboFile },
      RepoError
    > {
      const file = repo.relative(path, repo.root)
      const source = yield* repo.text(path)
      const decoded = yield* decodeJsonc(TurboFile)(file, source)
      return { file, decoded }
    }),
    { concurrency: 1 }
  )
})

/** The folders a build stores its files in: a package's `dist`, and the Cloudflare plugin's output for a Worker. */
const storedFolders = ["dist", ".cloudflare/output"]

/** The files that hold a machine's secrets, wherever a build copies them under one of those folders. */
const secretFiles = (folder: string) => [
  `!${folder}/**/.dev.vars`,
  `!${folder}/**/.dev.vars.*`,
  `!${folder}/**/.env`,
  `!${folder}/**/.env.*`
]

layer(here)("turbo's results, shared between machines", (it) => {
  // A worktree of this repository, in the folder the Claude app keeps them in, is a whole second checkout inside the
  // first. A glob
  // that starts at the root and goes down (`$TURBO_ROOT$/**`) reaches every file of every such checkout, so in the
  // primary clone a law hashed them too, and a cached law there never replayed while any worktree changed. Measured
  // with turbo's dry run: on the earlier settings a file added to such a worktree changed four laws' hashes,
  // two of them cached (`fallow-projects:check`, `refs:check`); with this exclusion it changes none, and an edit to a
  // file of a package still changes every law that reads it.
  it.effect(
    "every task whose inputs go down from the root leaves out the worktrees' folders",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const files = yield* turboFiles
      const reaching = A.flatMap(files, ({ file, decoded }) =>
        A.filterMap(
          R.toEntries(decoded.tasks),
          Filter.fromPredicateOption(([task, entry]) => {
            const globs = A.filter(entry.inputs.pipe(O.toArray, A.flatten), S.is(S.String))
            const goesDown = A.some(globs, Str.startsWith("$TURBO_ROOT$/**"))
            return goesDown && !A.contains(globs, "!$TURBO_ROOT$/.claude/worktrees/**")
              ? O.some(`${file} ${task}`)
              : O.none()
          })
        )
      )
      expect(reaching).toEqual([])
    })
  )

  it.effect(
    "no BEEP_ variable enters a hash: the mode is strict, and none is in the global env or a task's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const files = yield* turboFiles
      const read = yield* Effect.forEach(
        files,
        Effect.fnUntraced(function* ({
          file
        }): Effect.fn.Return<{ readonly file: string; readonly env: EnvFile }, RepoError> {
          const source = yield* repo.text(repo.join(repo.root, file))
          const env = yield* decodeJsonc(EnvFile)(file, source)
          return { file, env }
        }),
        { concurrency: 1 }
      )
      const root = A.findFirst(read, (one) => one.file === "turbo.json").pipe(O.getOrThrow).env
      expect(O.flatMap(root.global, (global) => global.envMode)).toEqual(O.some("strict"))
      // The recorder's variables (BEEP_CHECK_RECORDED_BY, BEEP_CHECK_LABEL, BEEP_CHECK_RECORD) change no cache key.
      const hashed = A.flatMap(read, ({ file, env }) => [
        ...A.map(
          env.global.pipe(
            O.flatMap((global) => global.env),
            O.toArray,
            A.flatten
          ),
          (name) => `${file} global ${name}`
        ),
        ...A.flatMap(R.toEntries(env.tasks), ([task, entry]) =>
          A.map(entry.env.pipe(O.toArray, A.flatten), (name) => `${file} ${task} ${name}`)
        )
      ])
      expect(A.filter(hashed, Str.includes(" BEEP_"))).toEqual([])
    })
  )

  it.effect(
    "the documentation laws wait for the one pass that writes every model, and no package has a task of its own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const files = yield* turboFiles
      const root = A.findFirst(files, (config) => config.file === "turbo.json").pipe(O.getOrThrow).decoded
      const companion = A.flatMap(files, ({ file, decoded }) =>
        file === "packages/tooling/tool/cli/turbo.json" ? O.toArray(R.get(decoded.tasks, "companion-links:check")) : []
      )
      expect(A.map(companion, (task) => task.cache)).toEqual([O.some(false)])
      expect(A.map(companion, (task) => task.dependsOn)).toEqual([O.some([installedTask])])
      // The seven laws and the pass each run once for the whole workspace, never from a stored result: the pass
      // hashes every source into every model, and the laws read what it wrote.
      const laws = root.tasks[`${lawPackage}#doc-ledgers:check`]
      expect(laws?.dependsOn.pipe(O.getOrThrow)).toEqual([installedTask, docModelsTask])
      expect(laws?.cache).toEqual(O.some(false))
      const pass = root.tasks[docModelsTask]
      expect(pass?.dependsOn.pipe(O.getOrThrow)).toEqual([installedTask])
      expect(pass?.cache).toEqual(O.some(false))
      // `beep ci relevance` reads these to say whether a change reached the pass. A glob over every file of a package
      // would call it reached by each test it never loads, so what it loads beside the sources is named one by one.
      expect(pass?.inputs.pipe(O.getOrThrow)).toEqual([
        "package.json",
        "$TURBO_ROOT$/.gitignore",
        "$TURBO_ROOT$/{apps,packages}/**/.gitignore",
        "$TURBO_ROOT$/{bun.lock,package.json,tsconfig*.json,vitest.shared.ts}",
        "$TURBO_ROOT$/{apps,packages}/**/{package,tsconfig*}.json",
        "$TURBO_ROOT$/{apps,packages}/**/src/**/*.{ts,tsx,json}",
        "$TURBO_ROOT$/apps/inventory/*.config.ts",
        "$TURBO_ROOT$/apps/inventory/public/theme-init.js",
        "$TURBO_ROOT$/apps/inventory/{cli,test}/**/*.{ts,tsx,json}",
        "$TURBO_ROOT$/apps/model/test/support/throughBinding.ts",
        "$TURBO_ROOT$/packages/{access/web,foundation/ui-system/ui}/test/**/*.{ts,tsx}",
        "$TURBO_ROOT$/packages/catalog/web/test/{csvCorpus,xlsxCorpus,xlsxParityCases}.ts",
        "$TURBO_ROOT$/packages/client/test/TestWorld.fixture.ts",
        "$TURBO_ROOT$/packages/review/test/fixtures/{cycle,fabrication,jobs}.ts",
        "$TURBO_ROOT$/packages/foundation/modeling/xlsx/test/support/workbooks.ts",
        "$TURBO_ROOT$/packages/drivers/*/types/*.d.ts",
        "$TURBO_ROOT$/packages/ontology/robot.lock.json",
        "$TURBO_ROOT$/packages/ontology/fixtures/**/*.json",
        "!$TURBO_ROOT$/{apps,packages}/**/test/{Encoded.types.test.ts,doc-examples/**}",
        "!$TURBO_ROOT$/**/{.data,.turbo,.scratch,dist,coverage}/**",
        "!$TURBO_ROOT$/apps/**/{.cloudflare,.wrangler}/**",
        "!$TURBO_ROOT$/apps/taxonomy/.generated/**",
        "!$TURBO_ROOT$/{apps,packages}/**/.alchemy/**",
        "!$TURBO_ROOT$/**/node_modules/**",
        "!$TURBO_ROOT$/.claude/worktrees/**"
      ])
      const scripts: ReadonlyArray<string> = R.keys(docPackageScripts)
      const perPackage = A.flatMap(files, ({ file, decoded }) =>
        A.map(
          A.filter(R.keys(decoded.tasks), (task) => A.contains(scripts, task)),
          (task) => `${file} ${task}`
        )
      )
      expect(perPackage).toEqual([])
    })
  )

  it.effect(
    "a replay restores both the static reference and the site's model its browser test reads",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const files = yield* turboFiles
      const site = A.findFirst(files, (config) => config.file === "apps/docs/turbo.json").pipe(O.getOrThrow).decoded
      const build = site.tasks["build"]
      expect(build?.cache).toEqual(O.none())
      // The four tool projects include only their sources and export no tests. Other projects include tests,
      // reference test configs or export fixtures. A source folder named for tests can hold public modules.
      expect(build?.inputs.pipe(O.getOrThrow)).toEqual([
        "$TURBO_DEFAULT$",
        ".env",
        ".env.*",
        "$TURBO_ROOT$/.gitignore",
        "$TURBO_ROOT$/{apps,packages}/**/.gitignore",
        "$TURBO_ROOT$/{apps,packages}/**/src/**",
        "$TURBO_ROOT$/{apps,packages}/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs,json,jsonc,css}",
        "$TURBO_ROOT$/{bun.lock,package.json,bunfig.toml,.bun-version,.tool-versions,turbo.json,tsconfig*.json}",
        "$TURBO_ROOT$/packages/patches/**/*.patch",
        "$TURBO_ROOT$/*.{ts,mts,cts,js,mjs,cjs}",
        "!$TURBO_ROOT$/packages/tooling/tool/{agent-record,app-map,cli,doc-model}/test/*.test.ts",
        "!$TURBO_ROOT$/packages/tooling/tool/{agent-record,app-map,cli,doc-model}/test/fixtures/*.fixture.ts",
        "!$TURBO_ROOT$/{apps,packages}/**/test/{Encoded.types.test.ts,doc-examples/**}",
        "!$TURBO_ROOT$/.fallow/**",
        "!$TURBO_ROOT$/**/{.data,.turbo,.scratch,dist,coverage}/**",
        "!$TURBO_ROOT$/apps/**/{.cloudflare,.wrangler}/**",
        "!$TURBO_ROOT$/apps/taxonomy/.generated/**",
        "!$TURBO_ROOT$/{apps,packages}/**/.alchemy/**",
        "!$TURBO_ROOT$/**/node_modules/**",
        "!$TURBO_ROOT$/.claude/worktrees/**"
      ])
      expect(build?.outputs.pipe(O.getOrThrow)).toEqual(
        expect.arrayContaining(["dist/**", "$TURBO_ROOT$/.data/docs/site.json"])
      )
      expect(site.tasks["test:reference"]?.dependsOn.pipe(O.getOrThrow)).toContain("build")
    })
  )

  it.effect(
    "no task that stores a build's files stores a .dev.vars or a .env with them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const files = yield* turboFiles
      const storing = A.flatMap(files, ({ file, decoded }) =>
        A.flatMap(R.toEntries(decoded.tasks), ([name, task]) => {
          const outputs = task.outputs.pipe(O.toArray, A.flatten)
          return A.flatMap(storedFolders, (folder) =>
            A.some(outputs, (output) => !Str.startsWith("!")(output) && Str.includes(folder)(output))
              ? [
                  {
                    task: `${file} ${name}`,
                    folder,
                    missing: A.filter(secretFiles(folder), (line) => !A.contains(outputs, line))
                  }
                ]
              : []
          )
        })
      )
      // The app's build is one of them, under both folders: were the list empty, the rule would hold nothing.
      expect(
        A.map(
          A.filter(storing, (one) => one.task === "turbo.json build"),
          (one) => one.folder
        )
      ).toEqual(storedFolders)
      expect(A.filter(storing, (one) => A.isReadonlyArrayNonEmpty(one.missing))).toEqual([])
    })
  )

  it.effect(
    "the root depends on no workspace, so no package's source is in every task's hash",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const source = yield* repo.text(repo.join(repo.root, "package.json"))
      const root = yield* decodeJsonc(Manifest)("package.json", source)
      const asked = A.flatMap([root.dependencies, root.devDependencies], (block) =>
        A.flatMap(O.toArray(block), R.toEntries)
      )
      expect(A.filter(asked, ([, spec]) => Str.startsWith("workspace:")(spec))).toEqual([])
    })
  )

  it.effect(
    "the Node and the bun every task runs under, and the shared compiler profile, are in every task's hash",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const files = yield* turboFiles
      const inputs = A.flatMap(files, ({ file, decoded }) =>
        file === "turbo.json"
          ? decoded.global.pipe(
              O.flatMap((global) => global.inputs),
              O.toArray,
              A.flatten
            )
          : []
      )
      // The shared compiler profile too: it sets every Effect diagnostic's severity, outside any package's files.
      expect(
        A.filter([".tool-versions", ".bun-version", "tsconfig.base.json"], (pin) => !A.contains(inputs, pin))
      ).toEqual([])
      // One exact version: a range or a major would let two machines run two Nodes under one hash.
      const pin = yield* repo.text(repo.join(repo.root, ".tool-versions"))
      expect(pin).toMatch(/^node \d+\.\d+\.\d+\n$/)
    })
  )

  // Each set of the CLI's fast tests is held to the whole list, so a test file the cut moves keeps what it reads.
  it.effect.each([
    { set: "test", own: A.empty<string>() },
    { set: "test:second", own: A.empty<string>() },
    { set: "test:third", own: thirdSetGlobs }
  ])(
    "every file of another package the CLI's tests read is an input of $set, so a change there is never replayed",
    Effect.fnUntraced(function* ({ set, own }): Effect.fn.Return<void, RepoError, Repo> {
      const files = yield* turboFiles
      const inputs = A.flatMap(files, ({ file, decoded }) =>
        file === "turbo.json"
          ? R.get(decoded.tasks, `${lawPackage}#${set}`).pipe(
              O.flatMap((task) => task.inputs),
              O.toArray,
              A.flatten
            )
          : file === "packages/tooling/tool/cli/turbo.json"
            ? R.get(decoded.tasks, set).pipe(
                O.flatMap((task) => task.inputs),
                O.toArray,
                A.flatten
              )
            : []
      )
      expect(inputs).toContain("$TURBO_EXTENDS$")
      // A test of each set reads every turbo.json, and another the installed packages.
      expect(inputs).toEqual(
        expect.arrayContaining(
          A.map(
            ["turbo.json", "apps/*/turbo.json", "packages/**/turbo.json", "bun.lock", "node_modules/*/package.json"],
            (glob) => `$TURBO_ROOT$/${glob}`
          )
        )
      )
      expect(inputs).toEqual(expect.arrayContaining(A.map(workspaceManifestGlobs, (glob) => `$TURBO_ROOT$/${glob}`)))
      expect(inputs).toEqual(expect.arrayContaining(A.map(vitestConfigGlobs, (glob) => `$TURBO_ROOT$/${glob}`)))
      expect(inputs).toEqual(expect.arrayContaining(A.map(agentServerPlaces, (glob) => `$TURBO_ROOT$/${glob}`)))
      expect(inputs).toEqual(expect.arrayContaining(A.map(agentServerExclusions, (glob) => `!$TURBO_ROOT$/${glob}`)))
      expect(inputs).toEqual(expect.arrayContaining(A.map(own, (glob) => `$TURBO_ROOT$/${glob}`)))
      // A file is covered by its own path from the root, a folder by every file under it.
      const uncovered = A.filter(
        rootSources,
        ({ path, folder }) => !A.contains(inputs, folder ? `$TURBO_ROOT$/${path}/**` : `$TURBO_ROOT$/${path}`)
      )
      expect(A.map(uncovered, ({ path }) => path)).toEqual([])
    })
  )

  it.effect(
    "hashes the app's migrations and seeds into the slow tests of the workspaces that build its database",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const files = yield* turboFiles
      const inputsOf = (task: string) =>
        A.flatMap(files, ({ decoded }) =>
          R.get(decoded.tasks, task).pipe(
            O.flatMap(({ inputs }) => inputs),
            O.toArray,
            A.flatten
          )
        )
      const database = ["$TURBO_ROOT$/apps/inventory/migrations/**", "$TURBO_ROOT$/apps/inventory/seeds/**"]
      const without = A.filter(
        ["@inventory/access-host", "@inventory/catalog-host", "@inventory/knowledge-host", "@inventory/model-app"],
        (name) => !A.every(database, (glob) => A.contains(inputsOf(`${name}#test:slow`), glob))
      )
      expect(without).toEqual([])
    })
  )

  it.effect(
    "includes the root compiler profile in the CLI slow task and inherits its shared inputs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const files = yield* turboFiles
      const slow = A.flatMap(files, ({ file, decoded }) =>
        file === "packages/tooling/tool/cli/turbo.json"
          ? R.get(decoded.tasks, "test:slow").pipe(
              O.flatMap((task) => task.inputs),
              O.toArray,
              A.flatten
            )
          : []
      )
      expect(slow).toContain(`$TURBO_ROOT$/${compilerProfileSource}`)
      expect(slow).toContain("$TURBO_EXTENDS$")
    })
  )

  it.effect.each([
    { half: "every project but the tests'", name: "configs:check", script: "bun src/bin.main.ts laws configs" },
    { half: "the tests' projects", name: "configs-tests:check", script: "bun src/bin.main.ts laws configs --tests" }
  ])(
    "runs Effect project coverage of $half as an uncached root law of its own",
    Effect.fnUntraced(function* ({ name, script }): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const files = yield* turboFiles
      const task = A.flatMap(files, ({ file, decoded }) =>
        file === "packages/tooling/tool/cli/turbo.json" ? O.toArray(R.get(decoded.tasks, name)) : []
      )
      expect(task).toHaveLength(1)
      expect(A.flatMap(task, (entry) => O.toArray(entry.cache))).toEqual([false])
      // Two tasks that ran the same half would both pass and leave the other half's projects unread.
      const source = yield* repo.text(repo.join(repo.root, "packages/tooling/tool/cli/package.json"))
      const cli = yield* decodeJsonc(Manifest)("packages/tooling/tool/cli/package.json", source)
      expect(cli.scripts.pipe(O.flatMap(R.get(name)), O.getOrUndefined)).toBe(script)
      const laws = yield* rootLaws()
      expect(laws).toContain(`@beep/repo-cli#${name}`)
    })
  )

  it.effect(
    "the workflow-fingerprints law is cached on the workflow folder and the CLI's source, and runs in every tier",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const files = yield* turboFiles
      const task = A.flatMap(files, ({ file, decoded }) =>
        file === "packages/tooling/tool/cli/turbo.json"
          ? O.toArray(R.get(decoded.tasks, "workflow-fingerprints:check"))
          : []
      )
      expect(task).toHaveLength(1)
      // It reads no git and no main: nothing but its inputs can change its answer, so it is replayed.
      expect(A.flatMap(task, (one) => O.toArray(one.cache))).toEqual([])
      expect(A.flatMap(task, (one) => one.inputs.pipe(O.toArray, A.flatten))).toEqual(
        expect.arrayContaining(["$TURBO_ROOT$/.github/workflows/**", "src/**"])
      )
      const source = yield* repo.text(repo.join(repo.root, "packages/tooling/tool/cli/package.json"))
      const cli = yield* decodeJsonc(Manifest)("packages/tooling/tool/cli/package.json", source)
      expect(cli.scripts.pipe(O.flatMap(R.get("workflow-fingerprints:check")), O.getOrUndefined)).toBe(
        "bun src/bin.main.ts laws workflow-fingerprints"
      )
      // lawsOf makes it a law of every tier and of CI's root shard.
      const laws = yield* rootLaws()
      expect(laws).toContain("@beep/repo-cli#workflow-fingerprints:check")
    })
  )

  it.effect(
    "a package's check hashes the CLI's source only where its check script starts the CLI",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const workspaces = yield* repo.workspaces
      const files = yield* turboFiles
      const root = A.findFirst(files, (config) => config.file === "turbo.json").pipe(O.getOrThrow).decoded
      const cliTransit = `${lawPackage}#transit`
      const waitsForCli = (task: string): boolean =>
        R.get(root.tasks, task).pipe(
          O.flatMap((entry) => entry.dependsOn),
          O.exists(A.contains(cliTransit))
        )
      // The shared check is the type checker, which reads no CLI file: an edit to a law is replayed by every
      // package's check that does not start the CLI.
      expect(waitsForCli("check")).toBe(false)
      // A package whose check script starts the CLI has its own entry that waits for the CLI's source.
      const starting = A.sort(
        A.filterMap(
          workspaces,
          Filter.fromPredicateOption((workspace) =>
            O.filter(
              workspace.manifest.name,
              (name) =>
                name !== lawPackage &&
                R.get(workspace.manifest.scripts, "check").pipe(O.exists(Str.includes("beep-cli")))
            )
          )
        ),
        Str.Order
      )
      // The UI's check runs `beep-cli laws exports`: were the list empty, the rule would hold nothing.
      expect(starting).toContain("@inventory/ui")
      expect(A.filter(starting, (name) => !waitsForCli(`${name}#check`))).toEqual([])
    })
  )

  it.effect(
    "the task every task waits for is the patches folder's, hashing the patches and the root's package.json alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const files = yield* turboFiles
      // Turbo adds a package's own manifest and turbo config to each of its tasks, and so to every task that waits
      // for it: in the CLI's package, every new law gave every task a new hash.
      // decision: patches-installed-moves-to-the-patches-package
      const declared = A.flatMap(files, ({ file, decoded }) =>
        R.has(decoded.tasks, "patches:installed") || R.has(decoded.tasks, installedTask) ? [file] : []
      )
      expect(declared).toEqual(["packages/patches/turbo.json"])
      const task = A.flatMap(files, ({ file, decoded }) =>
        file === "packages/patches/turbo.json" ? O.toArray(R.get(decoded.tasks, "patches:installed")) : []
      )
      expect(A.flatMap(task, (one) => O.toArray(one.cache))).toEqual([false])
      expect(A.flatMap(task, (one) => one.inputs.pipe(O.toArray, A.flatten))).toEqual([
        "*.patch",
        "$TURBO_ROOT$/package.json"
      ])
      // No turbo.json waits for the task under the CLI's name, which would bring the CLI's turbo.json back.
      const stale = A.flatMap(files, ({ file, decoded }) =>
        A.flatMap(R.toEntries(decoded.tasks), ([name, one]) =>
          A.contains(one.dependsOn.pipe(O.toArray, A.flatten), `${lawPackage}#patches:installed`)
            ? [`${file} ${name}`]
            : []
        )
      )
      expect(stale).toEqual([])
    })
  )

  it.effect.each([
    { law: "promises:check" },
    { law: "deprecated:check" },
    { law: "misused-spread:check" },
    { law: "typed-lint:check" },
    { law: "utf8-byte-size:check" }
  ])(
    "$law is cached on what is installed: the lockfile and every installed manifest are inputs, and none is taken out",
    Effect.fnUntraced(function* ({ law }): Effect.fn.Return<void, RepoError, Repo> {
      const files = yield* turboFiles
      const task = A.flatMap(files, ({ file, decoded }) =>
        file === "packages/tooling/tool/cli/turbo.json" ? O.toArray(R.get(decoded.tasks, law)) : []
      )
      expect(task).toHaveLength(1)
      // Replayed when nothing it reads changed: no `cache: false`.
      expect(A.flatMap(task, (one) => O.toArray(one.cache))).toEqual([])
      // It waits for the patches to be installed, as every task that reads installed types does.
      expect(A.flatMap(task, (one) => one.dependsOn.pipe(O.toArray, A.flatten))).toContain(installedTask)
      const inputs = A.flatMap(task, (one) =>
        A.flatMap(one.inputs.pipe(O.toArray, A.flatten), (entry) => (typeof entry === "string" ? [entry] : entry.globs))
      )
      expect(inputs).toEqual(
        expect.arrayContaining([
          "$TURBO_ROOT$/bun.lock",
          "$TURBO_ROOT$/node_modules/*/package.json",
          "$TURBO_ROOT$/node_modules/@*/*/package.json"
        ])
      )
      // Turbo applies every `!` to every line: one that takes node_modules out whole takes the manifests with it, which
      // the hash experiment showed (no installed manifest among the task's inputs).
      expect(A.filter(inputs, (input) => Str.startsWith("!")(input) && Str.endsWith("node_modules/**")(input))).toEqual(
        []
      )
    })
  )

  it.effect(
    "the laws that compare with main are the ones turbo.json says it of, run together in one task that is never replayed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const file = "packages/tooling/tool/cli/turbo.json"
      const text = yield* repo.text(repo.join(repo.root, file))
      const lines = Str.split("\n")(text)
      // A task owns the comment lines just above its key and every line of its block below it.
      const keyOf = (line: string) =>
        O.flatMap(O.fromNullishOr(/^ {4}"([^"]+)": \{/.exec(line)), (found) => O.fromNullishOr(found[1]))
      const said = A.flatMap(lines, (line, at) =>
        A.flatMap(O.toArray(keyOf(line)), (task) => {
          const above = A.reverse(A.takeWhile(A.reverse(A.take(lines, at)), Str.startsWith("    //")))
          const below = A.takeWhile(A.drop(lines, at + 1), (next) => !/^ {4}\S/.test(next))
          const owned = Str.replace(/\s*\/\/\s*/g, " ")(A.join([...above, line, ...below], " "))
          return /compared with main's/.test(owned) ? [task] : []
        })
      )
      const together = A.map(LedgerLaw.literals, ledgerLawTask)
      expect(A.sort(said, Str.Order)).toEqual(A.sort(together, Str.Order))
      const files = yield* turboFiles
      const tasks = A.flatMap(files, (one) => (one.file === file ? R.toEntries(one.decoded.tasks) : []))
      const uncached = A.filterMap(
        tasks,
        Filter.fromPredicateOption(([name, task]) => (O.contains(task.cache, false) ? O.some(name) : O.none()))
      )
      // None of them, and not the task that runs them, is ever replayed.
      expect(A.filter([...together, "ledger-laws:check"], (task) => !A.contains(uncached, task))).toEqual([])
      const source = yield* repo.text(repo.join(repo.root, "packages/tooling/tool/cli/package.json"))
      const cli = yield* decodeJsonc(Manifest)("packages/tooling/tool/cli/package.json", source)
      const scripts = cli.scripts.pipe(O.getOrThrow)
      expect(R.get(scripts, "ledger-laws:check")).toEqual(O.some("bun src/bin.main.ts check ledger-laws"))
      // Each still runs alone by its own name.
      expect(
        A.filter(
          LedgerLaw.literals,
          (law) => !O.contains(R.get(scripts, ledgerLawTask(law)), `bun src/bin.main.ts laws ${law}`)
        )
      ).toEqual([])
      // Each is still a law of the check; turbo runs the one task in their place.
      const laws = yield* rootLaws()
      const run = yield* lawTasks()
      const named = A.map(together, (task) => `@beep/repo-cli#${task}`)
      expect(A.filter(named, (task) => !A.contains(laws, task))).toEqual([])
      expect(A.filter(named, (task) => A.contains(run, task))).toEqual([])
      expect(run).toContain("@beep/repo-cli#ledger-laws:check")
      expect(run).toContain("@beep/repo-cli#shared-laws:check")
      expect(A.length(run)).toBe(A.length(laws) - A.length(named) - 20)
    })
  )

  it.effect(
    "keeps the inputs that can break a law beside ignored examples and scratch dependencies",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const files = yield* turboFiles
      const cli = A.findFirst(files, (config) => config.file === "packages/tooling/tool/cli/turbo.json").pipe(
        O.getOrThrow
      ).decoded
      const inputs = (task: string) => cli.tasks[task]?.inputs.pipe(O.getOrThrow)
      for (const task of ["patches:prove", "lockfile:check"]) {
        expect(inputs(task)).toContain("$TURBO_ROOT$/packages/patches/**")
        expect(inputs(task)).toContain("!$TURBO_ROOT$/packages/patches/test/doc-examples/empty.txt")
      }
      expect(inputs("lockfile:check")).toContain("$TURBO_ROOT$/packages/**/package.json")
      expect(inputs("cycles:check")).toContain("$TURBO_ROOT$/**/.gitignore")
      expect(inputs("cycles:check")).toContain("!$TURBO_ROOT$/.fallow/**")
      expect(inputs("schema-operations:check")).toContain("!$TURBO_ROOT$/{apps,packages}/**/.turbo/**")
      expect(inputs("config-sync:check")).toContain("!$TURBO_ROOT$/**/.data/docs/**")
      expect(inputs("vendor:check")).toContain(
        "!$TURBO_ROOT$/{apps,packages}/**/test/{Encoded.types.test.ts,doc-examples/**}"
      )
      for (const task of ["tags:check", "fallow-projects:check"]) {
        expect(inputs(task)).toContain("!$TURBO_ROOT$/scratchpad/**/node_modules/**")
        expect(inputs(task)).toContain("$TURBO_ROOT$/**/.gitignore")
      }
      expect(inputs("tags:check")).toContain("$TURBO_ROOT$/packages/**/test/**/*.{ts,tsx}")
      expect(inputs("fallow-projects:check")).toContain("$TURBO_ROOT$/**/tsconfig.*.json")
      for (const task of ["tags:check", "process-exits:check", "conflict-markers:check", "keys:check"]) {
        expect(inputs(task)).toContain("!$TURBO_ROOT$/{apps,packages}/**/test/doc-examples/**/*.ts")
      }
    })
  )

  // The cached laws keep their own inputs for direct runs. A code law reads the code git would commit, the kit's
  // manifests and the ignore files that decide what git lists; a law that reads any file's name or existence names
  // every file. Each waits for the CLI's `transit`, which folds in the kit and libraries it imports.
  it.effect.each([
    { law: "cause-string", reads: "code" },
    { law: "comment-paths", reads: "code" },
    { law: "decision-pointers", reads: "every file" },
    { law: "die", reads: "code" },
    { law: "dual", reads: "code" },
    { law: "empty-checks", reads: "code" },
    { law: "fn-return", reads: "code" },
    { law: "hazards", reads: "code" },
    { law: "loggers", reads: "code" },
    { law: "metrics", reads: "code" },
    { law: "module-headers", reads: "code" },
    { law: "native-arrays", reads: "code" },
    { law: "opaque-structs", reads: "code" },
    { law: "provenance", reads: "code" },
    { law: "reporting", reads: "code" },
    { law: "runs", reads: "code" },
    { law: "schema-types", reads: "code" },
    { law: "scopes", reads: "code" },
    { law: "scripts", reads: "every file" },
    { law: "service-shape", reads: "code" },
    { law: "span-keys", reads: "code" },
    { law: "squash", reads: "code" },
    { law: "swallow", reads: "code" }
  ])(
    "$law keeps its cache inputs ($reads) when it runs alone or with laws reading the same files",
    Effect.fnUntraced(function* ({ law, reads }): Effect.fn.Return<void, RepoError, Repo> {
      const name = `${law}:check`
      const files = yield* turboFiles
      const task = A.flatMap(files, ({ file, decoded }) =>
        file === "packages/tooling/tool/cli/turbo.json" ? O.toArray(R.get(decoded.tasks, name)) : []
      )
      expect(task).toHaveLength(1)
      // Replayed when nothing it reads changed: no `cache: false`.
      expect(A.flatMap(task, (one) => O.toArray(one.cache))).toEqual([])
      expect(A.flatMap(task, (one) => one.dependsOn.pipe(O.toArray, A.flatten))).toContain("transit")
      const inputs = A.flatMap(task, (one) =>
        A.flatMap(one.inputs.pipe(O.toArray, A.flatten), (entry) => (typeof entry === "string" ? [entry] : entry.globs))
      )
      expect(inputs).toContain("src/**")
      expect(inputs).toEqual(
        expect.arrayContaining(
          reads === "code"
            ? [
                "$TURBO_ROOT$/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}",
                "$TURBO_ROOT$/packages/foundation/**/vendor.json",
                "$TURBO_ROOT$/**/.gitignore",
                "$TURBO_ROOT$/bun.lock"
              ]
            : ["$TURBO_ROOT$/**"]
        )
      )
      if (reads === "code" || law === "scripts")
        expect(inputs).toContain("!$TURBO_ROOT$/{apps,packages}/**/test/doc-examples/**/*.ts")
      // Only the twenty identical tasks move into the shared run.
      expect(LedgerLaw.literals).not.toContain(law)
      const run = yield* lawTasks()
      if (reads === "code" && law !== "provenance") {
        expect(run).not.toContain(`@beep/repo-cli#${name}`)
        const shared = A.flatMap(files, ({ file, decoded }) =>
          file === "packages/tooling/tool/cli/turbo.json" ? O.toArray(R.get(decoded.tasks, "shared-laws:check")) : []
        )
        expect(shared).toEqual(task)
      } else expect(run).toContain(`@beep/repo-cli#${name}`)
    })
  )

  it.effect(
    "every task that reads a package's generated tests waits for the one task that writes them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const files = yield* turboFiles
      // A task of a `turbo.json` that names its own `dependsOn` replaces the root's, so each is asked by itself.
      const readers = ["check", "test", "test:second", "test:third", "build"]
      const named = A.flatMap(files, ({ file, decoded }) =>
        A.flatMap(R.toEntries(decoded.tasks), ([key, task]) =>
          A.some(readers, (reader) => key === reader || Str.endsWith(`#${reader}`)(key))
            ? task.dependsOn.pipe(
                O.toArray,
                A.map((dependsOn) => ({ at: `${file} ${key}`, dependsOn }))
              )
            : []
        )
      )
      expect(A.map(named, ({ at }) => at)).toEqual(
        expect.arrayContaining([
          ...A.map(readers, (reader) => `turbo.json ${reader}`),
          "turbo.json @beep/repo-cli#test"
        ])
      )
      const early = A.filter(named, ({ dependsOn }) => !A.contains(dependsOn, "@inventory/patches#generated:write"))
      // The documentation site's build reads no test: its model leaves the generated ones out.
      expect(A.map(early, ({ at }) => at)).toEqual(["apps/docs/turbo.json build"])
      // And no task of one package writes its own beside that one.
      expect(
        A.flatMap(files, ({ decoded }) =>
          A.filter(R.keys(decoded.tasks), (key) => /(?:^|#)(?:encoded|examples):write$/.test(key))
        )
      ).toEqual([])
    })
  )

  const encodedGlob = "$TURBO_ROOT$/{apps,packages}/**/test/Encoded.types.test.ts"
  const examplesGlob = "$TURBO_ROOT$/{apps,packages}/**/test/doc-examples/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}"
  // Which generated tests a law reads: a type engine opens both kinds, the boundaries walk skips the examples it knows
  // as written, and the walk of the models' inputs skips the Encoded tests.
  it.effect.each([
    { law: "boundaries:check", reads: [encodedGlob] },
    { law: "deprecated:check", reads: [encodedGlob, examplesGlob] },
    { law: "discarded-nested-effect:check", reads: [encodedGlob, examplesGlob] },
    { law: "misused-spread:check", reads: [encodedGlob, examplesGlob] },
    { law: "model-inputs:check", reads: [examplesGlob] },
    { law: "promises:check", reads: [encodedGlob, examplesGlob] },
    { law: "typed-lint:check", reads: [encodedGlob, examplesGlob] }
  ])(
    "$law hashes the generated tests it reads after they are written, never as an earlier run left them",
    Effect.fnUntraced(function* ({ law, reads }): Effect.fn.Return<void, RepoError, Repo> {
      const files = yield* turboFiles
      const task = A.flatMap(files, ({ file, decoded }) =>
        file === "packages/tooling/tool/cli/turbo.json" ? O.toArray(R.get(decoded.tasks, law)) : []
      )
      expect(task).toHaveLength(1)
      const inputs = A.flatMap(task, (one) => one.inputs.pipe(O.toArray, A.flatten))
      // What turbo hashes before any task ran leaves them out: a new checkout has none of them yet.
      expect(inputs).toContain("!$TURBO_ROOT$/{apps,packages}/**/test/{Encoded.types.test.ts,doc-examples/**}")
      // What it hashes once the writer is done names them, so a change of one still runs the law again.
      expect(A.flatMap(inputs, (entry) => (typeof entry === "string" ? [] : entry.globs))).toEqual(reads)
      expect(A.flatMap(task, (one) => one.dependsOn.pipe(O.toArray, A.flatten))).toContain(
        "@inventory/patches#generated:write"
      )
    })
  )

  it.effect.each(["configs:check", "configs-tests:check", "internals:check", "ledger-laws:check", "manifests:check"])(
    "%s lists the test folders and then reads them, so it waits until the generated tests are written",
    Effect.fnUntraced(function* (law): Effect.fn.Return<void, RepoError, Repo> {
      const files = yield* turboFiles
      const task = A.flatMap(files, ({ file, decoded }) =>
        file === "packages/tooling/tool/cli/turbo.json" ? O.toArray(R.get(decoded.tasks, law)) : []
      )
      expect(A.map(task, (one) => one.dependsOn)).toEqual([
        O.some([installedTask, "@inventory/patches#generated:write"])
      ])
      // It is never replayed, so it needs no `jit` entry for the generated tests as the stored laws do.
      expect(A.map(task, (one) => one.cache)).toEqual([O.some(false)])
    })
  )

  it.effect(
    "the task that writes every package's generated tests hashes the CLI files that write them, and no other file of a package",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const writer = "src/commands/Laws/GeneratedTests.task.ts"
      const cli = "packages/tooling/tool/cli"
      // The files the writer reaches by relative imports, itself first, and the workspace packages they name.
      const initial: ReadonlyArray<string> = A.of(`${cli}/${writer}`)
      const initialPackages: ReadonlyArray<string> = A.empty()
      const waves = Stream.unfold(
        { seen: initial, frontier: initial, packages: initialPackages },
        Effect.fnUntraced(function* ({ seen, frontier, packages }): Effect.fn.Return<
          | readonly [
              { readonly seen: ReadonlyArray<string>; readonly packages: ReadonlyArray<string> },
              {
                readonly seen: ReadonlyArray<string>
                readonly frontier: ReadonlyArray<string>
                readonly packages: ReadonlyArray<string>
              }
            ]
          | undefined,
          RepoError
        > {
          if (A.isReadonlyArrayEmpty(frontier)) return undefined
          const specifiers = yield* Effect.forEach(
            frontier,
            Effect.fnUntraced(function* (file): Effect.fn.Return<
              ReadonlyArray<{ readonly file: string; readonly specifier: string }>,
              RepoError
            > {
              const source = yield* repo.text(repo.join(repo.root, file))
              return A.map(readImports({ file, source }), (specifier) => ({ file, specifier }))
            }),
            { concurrency: 1 }
          )
          const all = A.flatten(specifiers)
          const named = A.dedupe(
            A.appendAll(
              packages,
              A.flatMap(all, ({ specifier }) =>
                Str.startsWith("@beep/")(specifier) ? [A.join(A.take(Str.split(specifier, "/"), 2), "/")] : []
              )
            )
          )
          const fresh = A.dedupe(
            A.flatMap(all, ({ file, specifier }) =>
              Str.startsWith(".")(specifier)
                ? [repo.relative(repo.resolve(repo.root, repo.dirname(file), specifier), repo.root)]
                : []
            )
          )
          const next = A.filter(fresh, (file) => !A.contains(seen, file))
          const reached = A.appendAll(seen, next)
          return [
            { seen: reached, packages: named },
            { seen: reached, frontier: next, packages: named }
          ] as const
        })
      )
      const last = yield* Stream.runLast(waves)
      const { seen, packages } = O.getOrElse(last, () => ({ seen: initial, packages: [] }))
      const files = yield* turboFiles
      const task = A.flatMap(files, ({ file, decoded }) =>
        file === "packages/patches/turbo.json" ? O.toArray(R.get(decoded.tasks, "generated:write")) : []
      )
      // It reads every package and its hash names none of them, so a result of it is never replayed.
      expect(A.flatMap(task, (one) => O.toArray(one.cache))).toEqual([false])
      const inputs = A.flatMap(task, (one) => one.inputs.pipe(O.toArray, A.flatten))
      const dependsOn = A.flatMap(task, (one) => one.dependsOn.pipe(O.toArray, A.flatten))
      // Beside git's ignore rules the inputs are exactly the CLI's files reached: a file left out is a change to the
      // writer that is replayed, one more is a change that runs every package's check, tests and build again.
      expect(
        A.sort(
          A.flatMap(inputs, (entry) => (typeof entry === "string" ? [entry] : entry.globs)),
          Str.Order
        )
      ).toEqual(
        A.sort(
          A.map([".gitignore", ...seen], (file) => `$TURBO_ROOT$/${file}`),
          Str.Order
        )
      )
      // A workspace package the writer imports reaches the hash through its own transit, the CLI never.
      expect(A.sort(A.filter(dependsOn, Str.endsWith("#transit")), Str.Order)).toEqual(
        A.sort(
          A.map(packages, (name) => `${name}#transit`),
          Str.Order
        )
      )
    })
  )
})
