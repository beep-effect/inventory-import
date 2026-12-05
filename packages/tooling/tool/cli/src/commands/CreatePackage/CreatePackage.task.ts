/**
 * `create-package`: an empty package of a family, written with its root registration, or only said on a dry run
 * (goals/create-package, step 4). Everything that can refuse the request is checked before the first write, so a
 * refused run writes nothing: the request itself (`targetOf`), a name or a folder already taken, and a root file whose
 * list it must add to and cannot find. Then the package's files, the root edits, the formatter on what it wrote,
 * `config-sync`, and the install; what it leaves to a person is printed as next steps, not edited.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { SyncFinding } from "../../Sync.schema.ts"
import { configSync } from "../ConfigSync/ConfigSync.task.ts"
import type { Install } from "../Scratch/ScratchTools.task.ts"
import { ToolOutcome, lastLines, outcomeOf } from "../Scratch/ScratchTools.task.ts"
import { filesOf, manifestOf } from "./CreatePackage.data.ts"
import {
  hasScreens,
  moduleOf,
  targetOf,
  withFallowProjects,
  withScreenPackage,
  withSource,
  withWorkspace
} from "./CreatePackage.rules.ts"
import type { PackageRequest } from "./CreatePackage.schema.ts"
import { CreatePackageFinding, PackageJsonText, PackageTarget } from "./CreatePackage.schema.ts"

/**
 * The formatter, run on files by their paths from the root.
 *
 * @category models
 */
export type Format = (
  files: ReadonlyArray<string>
) => Effect.Effect<{ readonly code: number; readonly output: string }, RepoError, Repo>

/**
 * The tools a run uses beyond reading and writing files: the install and the formatter, a test's own stand-ins.
 *
 * @category models
 */
export interface Tools {
  readonly install: Install
  readonly format: Format
}

/**
 * `bun install` at the root: what links a new workspace and names it in `bun.lock`.
 *
 * @category programs
 */
export const rootInstall: Install = Effect.gen(function* () {
  const repo = yield* Repo
  const answer = yield* repo.run("bun", ["install"], { cwd: repo.root })
  return { code: answer.code, output: Str.trim(`${answer.stdout}\n${answer.stderr}`) }
})

/**
 * The root's own formatter, as `bun run format` runs it, on the files named.
 *
 * @category programs
 */
export const rootFormat: Format = Effect.fn("CreatePackage.rootFormat")(function* (
  files: ReadonlyArray<string>
): Effect.fn.Return<{ readonly code: number; readonly output: string }, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run(repo.join(repo.root, "node_modules", ".bin", "oxfmt"), files, { cwd: repo.root })
  return { code: answer.code, output: Str.trim(`${answer.stdout}\n${answer.stderr}`) }
})

/** One root file as the run leaves it: its path from the root, its new text and what changed, in words. */
interface RootEdit {
  readonly file: string
  readonly text: string
  readonly what: string
}

const refuse = (path: string) => (message: string) => RepoError.make({ path, message })

/** Whether the formatter reads a file: the code and configuration it formats, not the licence or the stylesheet. */
const formatted = (path: string): boolean => /\.(?:ts|tsx|json|jsonc)$/.test(path)

const workspacesFile = "package.json"
const fallowFile = ".fallowrc.jsonc"
const viteFile = "apps/inventory/vite.config.ts"
const cssFile = "apps/inventory/src/web/index.css"

/**
 * The refusal, if any, of a name or folder already taken: a workspace of the same name, a folder that is there, and
 * for a context a top folder of the same name that is not a context's (a package, or a family's folder).
 */
const taken = Effect.fn("CreatePackage.taken")(function* (
  target: PackageTarget
): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const name = PackageTarget.packageNameOf(target)
  const folder = PackageTarget.folderOf(target)
  const workspaces = yield* repo.workspaces
  const owner = A.findFirst(workspaces, (workspace) => O.contains(workspace.manifest.name, name))
  if (O.isSome(owner)) {
    return yield* refuse(owner.value.dir)(
      `${name} is taken: ${repo.relative(owner.value.dir, repo.root)} is that package. Choose another name, or change that package instead`
    )
  }
  if (yield* repo.exists(repo.join(repo.root, folder))) {
    return yield* refuse(folder)(
      `${folder} is already there: choose another name, or remove that folder if nothing in it is wanted`
    )
  }
  if (!PackageTarget.guards.context(target)) return
  const top = `packages/${target.context}`
  const topDir = repo.join(repo.root, top)
  if (yield* repo.exists(repo.join(topDir, "package.json"))) {
    return yield* refuse(top)(
      `${top} is a package, not a context's folder, so a context named ${target.context} would sit inside it: choose another name for the context`
    )
  }
  const strangers = A.filter(
    workspaces,
    (workspace) =>
      Str.startsWith(`${top}/`)(repo.relative(workspace.dir, repo.root)) &&
      !O.contains(
        O.flatMap(workspace.manifest.beep, (beep) => beep.context),
        target.context
      )
  )
  if (A.isReadonlyArrayNonEmpty(strangers)) {
    return yield* refuse(top)(
      `${top} holds packages that are not the ${target.context} context's (${A.join(
        A.map(strangers, (workspace) => repo.relative(workspace.dir, repo.root)),
        ", "
      )}), so it is a family's folder, not a context's: choose another name for the context`
    )
  }
})

/** A root file's text, or the refusal that it is not there. */
const rootText = Effect.fn("CreatePackage.rootText")(function* (
  file: string
): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const path = repo.join(repo.root, file)
  if (!(yield* repo.exists(path))) {
    return yield* refuse(file)(`${file} is not there, and create-package registers the package in it: restore it first`)
  }
  return yield* repo.text(path)
})

/** The root edits that register a package, read and made in memory: none is written here. */
const rootEdits = Effect.fn("CreatePackage.rootEdits")(function* (
  target: PackageTarget
): Effect.fn.Return<ReadonlyArray<RootEdit>, RepoError, Repo> {
  const folder = PackageTarget.folderOf(target)
  const root = yield* rootText(workspacesFile)
  const workspace = withWorkspace(folder)(root)
  const fallow = yield* rootText(fallowFile)
  const projects = [`${folder}/tsconfig.json`, `${folder}/tsconfig.test.json`]
  const registered = withFallowProjects(projects)(fallow)
  if (A.isReadonlyArrayEmpty(registered.added) && !Str.includes(`"${folder}/tsconfig.json"`)(fallow)) {
    return yield* refuse(fallowFile)(
      `${fallowFile} has no \`typeAware.projects\` list to add ${folder}'s two projects to: restore the list first`
    )
  }
  const edits = A.flatten<ReadonlyArray<ReadonlyArray<RootEdit>>>([
    O.match(workspace.added, {
      onNone: () => [],
      onSome: (pattern) => [{ file: workspacesFile, text: workspace.text, what: `adds "${pattern}" to workspaces` }]
    }),
    A.isReadonlyArrayEmpty(registered.added)
      ? []
      : [
          {
            file: fallowFile,
            text: registered.text,
            what: `adds ${A.join(registered.added, " and ")} to typeAware.projects`
          }
        ]
  ])
  if (!hasScreens(target)) return edits
  const name = PackageTarget.packageNameOf(target)
  const viteText = yield* rootText(viteFile)
  const vite = withScreenPackage({ name, folder })(viteText)
  if (O.isNone(vite)) {
    return yield* refuse(viteFile)(
      `${viteFile} has no \`const screenPackages = {\` block to add ${name} to, or names it already: the production stylesheet must know its folder`
    )
  }
  const cssText = yield* rootText(cssFile)
  const css = withSource(folder)(cssText)
  return A.appendAll(edits, [
    { file: viteFile, text: vite.value, what: `adds ${name} to screenPackages` },
    ...O.match(css, {
      onNone: () => [],
      onSome: (text) => [{ file: cssFile, text, what: `adds @source for ${folder}/src` }]
    })
  ])
})

/** What is left to a person, said and not edited: who depends on it, the app's wiring, CI and the layout docs. */
const nextSteps = (input: {
  readonly target: PackageTarget
  readonly description: O.Option<string>
}): ReadonlyArray<CreatePackageFinding> => {
  const name = PackageTarget.packageNameOf(input.target)
  const folder = PackageTarget.folderOf(input.target)
  return A.map(
    A.flatten<ReadonlyArray<ReadonlyArray<string>>>([
      O.isNone(input.description)
        ? [`say what it holds in the description of ${folder}/package.json, once it holds something`]
        : [],
      O.match(moduleOf(input.target), {
        onNone: () => [],
        onSome: (module) => [
          `write the ${module} module's first screen or component in ${folder}/src/${module}/, beside its data file ${module}.data.ts, its tests in ${folder}/test/${module}/, and each further module as a folder of its own listed in beep.modules`
        ]
      }),
      [
        `add "${name}": "workspace:*" to the dependencies of each package that imports it (apps/inventory/package.json for the app), then bun install`
      ],
      PackageTarget.isDomain(input.target)
        ? [
            `add the prove and verify scripts to ${folder}/package.json with the package's first proof: vitest fails a project that matches no file, so an empty domain has neither`
          ]
        : [],
      PackageTarget.guards.context(input.target)
        ? [
            `a context the app serves is wired in apps/inventory/src/api/v1 and apps/inventory/src/server/App.handlers.ts, as the catalog is`
          ]
        : [],
      [
        `CI tests it through bun run beep check run --tier ci with every workspace; a --filter line in .github/workflows/ci.yml or proofs-nightly.yml is only for a job of its own`,
        `add it to the Layout block of docs/architecture.md and to its family's table there`
      ]
    ]),
    (text) => CreatePackageFinding.cases.Next.make({ text })
  )
}

/**
 * `create-package`: checks the request and the tree, then writes the package and its registration, formats what it
 * wrote, runs `config-sync` and the install, and says what is left. On a dry run it says the same and writes nothing.
 *
 * @category programs
 */
export const createPackage: {
  /**
   * Data-last. Preserving an existing driver folder.
   *
   * **Example** (Preserving an existing driver folder)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { createPackage } from "./CreatePackage.task.ts"
   * import { PackageRequest } from "./CreatePackage.schema.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   *
   * const request = PackageRequest.make({ name: "stripe", family: "drivers" })
   * const unused = Effect.die("A refused package should not invoke the install or formatter")
   * const tools = { install: unused, format: () => unused }
   * const tree = { "packages/drivers/stripe/notes.md": "keep this file" }
   * const refusal = await Effect.runPromise(inTree(tree, Effect.flip(createPackage(tools)(request))))
   * refusal.path // => "packages/drivers/stripe"
   * ```
   */
  (tools: Tools): (request: PackageRequest) => Effect.Effect<ReadonlyArray<CreatePackageFinding>, RepoError, Repo>
  /**
   * Data-first. Refusing a name owned by another workspace.
   *
   * **Example** (Refusing a name owned by another workspace)
   *
   * ```ts
   * import * as Str from "effect/String"
   * import * as Effect from "effect/Effect"
   * import { createPackage } from "./CreatePackage.task.ts"
   * import { PackageRequest } from "./CreatePackage.schema.ts"
   * import { inTree, json } from "../../../test/support/tree.ts"
   *
   * const request = PackageRequest.make({ name: "stripe", family: "drivers" })
   * const unused = Effect.die("A refused package should not invoke the install or formatter")
   * const tools = { install: unused, format: () => unused }
   * const tree = { "packages/old/package.json": json({ name: "@beep/stripe" }) }
   * const refusal = await Effect.runPromise(inTree(tree, Effect.flip(createPackage(request, tools))))
   * Str.startsWith("@beep/stripe is taken: packages/old is that package.")(refusal.message) // => true
   * ```
   */
  (request: PackageRequest, tools: Tools): Effect.Effect<ReadonlyArray<CreatePackageFinding>, RepoError, Repo>
} = dual(
  2,
  Effect.fn("CreatePackage.createPackage")(function* (
    request: PackageRequest,
    tools: Tools
  ): Effect.fn.Return<ReadonlyArray<CreatePackageFinding>, RepoError, Repo> {
    const repo = yield* Repo
    const target = yield* Effect.mapError(Effect.fromResult(targetOf(request)), (message) =>
      refuse(request.name)(message)
    )
    yield* taken(target)
    const edits = yield* rootEdits(target)

    const folder = PackageTarget.folderOf(target)
    const manifest = yield* Effect.mapError(
      PackageJsonText.encodeEffect(manifestOf({ target, description: request.description })),
      (cause) => refuse(`${folder}/package.json`)(`the package.json could not be written: ${cause.message}`)
    )
    const files = A.prepend(
      A.map(filesOf(target), (file) => ({ path: `${folder}/${file.path}`, text: file.text })),
      { path: `${folder}/package.json`, text: `${manifest}\n` }
    )
    const dryRun = request.dryRun
    const planned = A.flatten<ReadonlyArray<ReadonlyArray<CreatePackageFinding>>>([
      [CreatePackageFinding.cases.Planned.make({ name: PackageTarget.packageNameOf(target), folder, dryRun })],
      A.map(files, (file) => CreatePackageFinding.cases.File.make({ path: file.path, dryRun })),
      A.map(edits, (edit) => CreatePackageFinding.cases.Edit.make({ file: edit.file, what: edit.what, dryRun }))
    ])
    const next = nextSteps({ target, description: request.description })
    if (dryRun) {
      return A.flatten<ReadonlyArray<ReadonlyArray<CreatePackageFinding>>>([
        planned,
        [
          CreatePackageFinding.cases.Then.make({ text: "the formatter on the files above, as bun run format would" }),
          CreatePackageFinding.cases.Then.make({
            text: "config-sync: the root tsconfig.json's references and syncpack's sources"
          }),
          CreatePackageFinding.cases.Then.make({ text: "bun install: the workspace linked and named in bun.lock" })
        ],
        next
      ])
    }

    yield* Effect.forEach(files, (file) => repo.write(repo.join(repo.root, file.path), file.text), {
      concurrency: 1,
      discard: true
    })
    yield* Effect.forEach(edits, (edit) => repo.write(repo.join(repo.root, edit.file), edit.text), {
      concurrency: 1,
      discard: true
    })

    const toFormat = A.filter(
      A.appendAll(
        A.map(files, (file) => file.path),
        A.map(edits, (edit) => edit.file)
      ),
      formatted
    )
    const format = yield* tools.format(toFormat)
    const formattedFinding = ToolOutcome.$match(outcomeOf(format), {
      Succeeded: () => CreatePackageFinding.cases.Formatted.make({ files: A.length(toFormat) }),
      Failed: ({ output }) => CreatePackageFinding.cases.FormatFailed.make({ output })
    })

    const synced = yield* configSync("Write", tools.install)
    const installedBySync = A.some(synced, SyncFinding.isAnyOf(["Installed", "InstallFailed"]))
    const installed = installedBySync ? [] : [yield* tools.install]
    return A.flatten<ReadonlyArray<ReadonlyArray<CreatePackageFinding>>>([
      planned,
      [formattedFinding],
      A.map(synced, (finding) => CreatePackageFinding.cases.Synced.make({ finding })),
      A.map(installed, (answer) =>
        ToolOutcome.$match(outcomeOf(answer), {
          Succeeded: () => CreatePackageFinding.cases.Installed.make({}),
          Failed: ({ output }) => CreatePackageFinding.cases.InstallFailed.make({ output: lastLines(output) })
        })
      ),
      next
    ])
  })
)
