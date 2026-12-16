/**
 * Plan one public import, bind any wider exposure to the files reviewed and verify the result before keeping edits.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { FileType } from "@beep/schema/FileType"

import { RepoError } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import type { Workspace } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"
import { fits } from "../../Sync.rules.ts"
import { WorkspaceKind, allowed, closedTo, kindOf } from "../Laws/Boundaries.check.ts"
import { readImports } from "../Laws/internal/importsCode.ts"
import { targetsOf } from "../Laws/internal/internalsCode.ts"
import { planPublicModule } from "./PublicModule.rules.ts"
import { verifyPublicModule } from "./PublicModuleVerification.task.ts"

interface Request {
  readonly name: string
  readonly path: string
  readonly adopt: boolean
  readonly dryRun: boolean
  readonly accept: O.Option<string>
  readonly verify?: typeof verifyPublicModule
}

const refuse = (path: string) => (message: string) => RepoError.make({ path, message })

/** Reject links before following them, including a dangling link at a prospective file. */
const sources = Effect.fn("PublicModule.sources")(function* (input: {
  readonly dir: string
  readonly base: string
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const entries = yield* fs
    .readDirectoryEntries(input.dir)
    .pipe(RepoError.mapReadError({ path: input.dir, root: repo.root }))
  const files = A.empty<string>()
  for (const entry of entries) {
    const path = repo.join(input.dir, entry.name)
    if (FileType.is.Directory(entry.type)) {
      files.push(...(yield* sources({ dir: path, base: input.base })))
    } else if (FileType.is.File(entry.type)) {
      files.push(repo.relative(path, input.base))
    } else
      return yield* refuse(path)(
        "Only regular source files and directories can be exposed. Remove links before planning exports."
      )
  }
  return files
})

/** A consumer must import the workspace from another workspace's source. */
const consumersOf = Effect.fn("PublicModule.consumersOf")(function* (input: {
  readonly name: string
  readonly owner: Workspace
  readonly workspaces: ReadonlyArray<Workspace>
  readonly source: string
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const { name, owner, workspaces } = input
  const provider = kindOf(owner)
  if (Result.isFailure(provider)) return []
  const repo = yield* Repo
  const consumers = A.empty<string>()
  for (const workspace of workspaces) {
    const { manifest } = workspace
    if (
      O.contains(manifest.name, name) ||
      !A.some([manifest.dependencies, manifest.peerDependencies, manifest.devDependencies], (deps) => R.has(deps, name))
    )
      continue
    const consumer = kindOf(workspace)
    if (Result.isFailure(consumer) || !allowed(consumer.success)(provider.success)) continue
    const importer = WorkspaceKind.importerOf(consumer.success)
    if (
      WorkspaceKind.guards.Context(provider.success) &&
      O.exists(importer, (from) => O.isSome(closedTo({ from, target: input.source })))
    )
      continue
    const src = repo.join(workspace.dir, "src")
    for (const relative of yield* repo.tree(src)) {
      if (!/\.tsx?$/.test(relative)) continue
      const file = repo.join(src, relative)
      const source = yield* repo.text(file)
      if (Str.includes(name)(source))
        consumers.push(...A.filter(readImports({ file, source }), Str.startsWith(`${name}/`)))
    }
  }
  return consumers
})

/**
 * Return the preview or verify the requested public import, restoring only the files this operation wrote on failure.
 *
 * @category programs
 */
export const publicModule = Effect.fn("PublicModule.publicModule")(function* (
  request: Request
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const { name, path, adopt, dryRun, accept } = request
  if (
    !/^(?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)*\.tsx?$/.test(path) ||
    /(?:^|\/)(?:internal|node_modules|src)(?:\/|$)|(?:^|\/)index\.|\.d\.ts$/i.test(path)
  ) {
    return yield* refuse(path)(
      "Give a direct .ts or .tsx module under src/, without src/, internal/, index files or traversal."
    )
  }
  const root = repo.root
  const globs = (yield* repo.json(Manifest)(repo.join(root, "package.json"))).workspaces
  const workspaces = yield* repo.workspaces
  const owners = A.filter(
    workspaces,
    (w) =>
      O.contains(w.manifest.name, name) &&
      O.exists(globs, (patterns) => A.some(patterns, (p) => fits(p)(repo.relative(w.dir, root))))
  )
  if (!A.isArrayNonEmpty(owners) || owners.length !== 1)
    return yield* refuse(name)("Select exactly one registered workspace by its package name")
  const base = owners[0].dir
  const directory = repo.relative(base, root)
  const manifestPath = repo.join(base, "package.json")
  const src = repo.join(base, "src")
  const source = `src/${path}`
  const target = repo.join(base, source)
  const children = yield* fs.readDirectoryEntries(base).pipe(RepoError.mapReadError({ path: base, root }))
  if (
    (yield* fs.realPath(manifestPath).pipe(RepoError.mapReadError({ path: manifestPath, root }))) !== manifestPath ||
    A.some(children, (entry) => entry.name === "src" && !FileType.is.Directory(entry.type))
  )
    return yield* refuse(base)("Use a real workspace, manifest and source directory without links")
  if (A.some(children, (entry) => entry.name === "vendor.json"))
    return yield* refuse(base)("Vendored workspaces follow their upstream manifest.")
  const existing = (yield* repo.exists(src)) ? yield* sources({ dir: src, base }) : []
  const present = A.contains(existing, source)
  if (present !== adopt)
    return yield* refuse(target)(
      present
        ? "File exists. Use --adopt to preserve its contents."
        : "Nothing to adopt. Omit --adopt to create this file."
    )
  const manifest = yield* repo.text(manifestPath)
  const files = present ? A.fromIterable(existing) : A.append(existing, source)
  for (const [key, value] of R.toEntries(owners[0].manifest.exports)) {
    if (Str.includes("*")(key)) continue
    for (const target of targetsOf(value)) {
      if (!present && target === `./${source}`)
        return yield* refuse(manifestPath)(
          `Stale export ${key} already names missing ${source}. Resolve that key first.`
        )
      if (!Str.startsWith("./")(target) || Str.startsWith("./src/")(target) || target === "./package.json") continue
      const relative = Str.slice(2)(target)
      if (A.some(Str.split("/")(relative), (part) => part === ".." || part === "node_modules" || Str.isEmpty(part)))
        return yield* refuse(manifestPath)(`Invalid target ${target} for ${key}`)
      if (yield* repo.exists(repo.join(base, relative))) files.push(relative)
    }
  }
  const consumers = O.exists(
    owners[0].manifest.beep,
    (b) => O.contains(b.family, "ui-system") || O.contains(b.layer, "web")
  )
    ? yield* consumersOf({ name, owner: owners[0], workspaces, source })
    : []
  const plan = planPublicModule({ directory, manifest, source, files, consumers })
  if ("error" in plan) return yield* refuse(manifestPath)(plan.error)
  const changed = plan.manifest !== manifest
  const lines = [
    `${adopt ? "Adopt" : "Create"} ${directory}/${source}`,
    `${plan.specifier} → ${source}`,
    changed
      ? `Update ${directory}/package.json\n${plan.manifest}`
      : "Keep package.json unchanged. The existing export covers this path."
  ]
  if (A.isReadonlyArrayNonEmpty(plan.extras)) {
    const extras = A.sort(plan.extras, Order.String)
    const hashes = yield* Effect.forEach(
      adopt ? A.append(extras, source) : extras,
      (file) => repo.bytes(repo.join(base, file)).pipe(Effect.flatMap(repo.sha256)),
      { concurrency: 1 }
    )
    const digest = yield* repo.sha256(
      new TextEncoder().encode(A.join([directory, source, manifest, plan.manifest, ...extras, ...hashes], "\0"))
    )
    const exposure = `Additional public files:\n${A.join(extras, "\n")}\nTo accept this set, pass --accept-exposure ${digest}`
    lines.push(exposure)
    if ((!dryRun || O.isSome(accept)) && !O.contains(accept, digest)) return yield* refuse(manifestPath)(exposure)
  } else if (O.isSome(accept))
    return yield* refuse(manifestPath)("Exposure changed. Preview again without --accept-exposure.")
  if (dryRun) return ["Preview only", ...lines]
  const made = A.empty<string>()
  const writeError = RepoError.mapWriteError({ path: target, root })
  const rollback = Effect.gen(function* () {
    for (const file of A.reverse(made)) yield* fs.remove(file).pipe(writeError)
  })
  const write = Effect.gen(function* () {
    if (!adopt) {
      let parent = base
      for (const folder of A.dropRight(Str.split("/")(source), 1)) {
        parent = repo.join(parent, folder)
        if (!(yield* repo.exists(parent))) {
          yield* fs.makeDirectory(parent).pipe(writeError)
          made.push(parent)
        }
      }
      yield* fs
        .writeFileString(target, `/**\n * ${path} in ${name}.\n *\n * @packageDocumentation\n */\n\nexport {}\n`, {
          flag: "wx"
        })
        .pipe(writeError)
      made.push(target)
    }
    if ((yield* repo.text(manifestPath)) !== manifest)
      return yield* refuse(manifestPath)("Manifest changed during planning. Preview again.")
    const verify = (request.verify ?? verifyPublicModule)({ root, directory, source, specifier: plan.specifier }).pipe(
      Effect.mapError((error) => refuse(target)(error.message))
    )
    if (!changed) return yield* verify
    yield* repo.write(manifestPath, plan.manifest).pipe(
      Effect.andThen(verify),
      Effect.tapCause(() => repo.write(manifestPath, manifest))
    )
  })
  yield* Effect.uninterruptible(write.pipe(Effect.tapCause(() => rollback)))
  return [...lines, `Verified ${plan.specifier} → ${directory}/${source}`]
})
