/**
 * Expands the root workspace declarations, reads complete package manifests and limits any repair to the given paths.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { FileType } from "@beep/schema/FileType"

import { RepoError } from "../../Cli.errors.ts"
import { Manifest, isWorkspacePath } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { identityAt } from "./ManifestIdentity.rules.ts"
import { metadataOf } from "./ManifestMetadata.rules.ts"
import { repairText } from "./ManifestRepair.rules.ts"
import { ManifestFinding, ManifestObject } from "./Manifests.schema.ts"

const decode = S.decodeOption(S.fromJsonString(ManifestObject))

/**
 * One manifest found from the root's workspace declarations. Paths are relative to the repository root.
 *
 * @category models
 */
export interface ManifestWorkspace {
  readonly path: string
  readonly directory: string
  readonly vendored: boolean
  readonly manifest: O.Option<ManifestObject>
  readonly text: string
  readonly problem: O.Option<ManifestFinding>
}

const invalid =
  (path: string) =>
  (message: string): RepoError =>
    RepoError.make({ path, message })

const collectWorkspace = Effect.fn("Manifests.collectWorkspace")(function* (input: {
  readonly root: string
  readonly path: string
}): Effect.fn.Return<ManifestWorkspace, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const { root, path } = input
  const directory = repo.dirname(path)
  const absolute = repo.join(root, path)
  const physical = yield* fs.realPath(absolute).pipe(RepoError.mapReadError({ path, root }), Effect.option)
  const vendored = yield* repo.exists(repo.join(root, directory, "vendor.json"))
  if (!O.contains(physical, absolute))
    return {
      path,
      directory,
      vendored,
      text: "",
      manifest: O.none(),
      problem: ManifestFinding.makeOption({
        path,
        field: "manifest path",
        expected: "a regular file in the checkout",
        actual: "symbolic link or unreadable path",
        remedy: "Use a regular workspace directory and package.json."
      })
    }

  const info = yield* fs.lstat(absolute).pipe(RepoError.mapReadError({ path, root }))
  if (!FileType.is.File(info.type))
    return {
      path,
      directory,
      vendored,
      text: "",
      manifest: O.none(),
      problem: ManifestFinding.makeOption({
        path,
        field: "manifest path",
        expected: "a regular file in the checkout",
        actual: info.type,
        remedy: "Use a regular package.json file."
      })
    }

  const text = yield* repo.text(absolute)
  const manifest = decode(text)
  return {
    path,
    directory,
    vendored,
    text,
    manifest,
    problem: O.isSome(manifest)
      ? O.none()
      : ManifestFinding.makeOption({
          path,
          field: "manifest",
          expected: "a JSON object",
          actual: "invalid JSON object",
          remedy: "Repair package.json syntax before applying manifest metadata changes."
        })
  }
})

interface Selection {
  readonly workspace: ReadonlyArray<string>
  readonly write: boolean
}

const validatedScopes = Effect.fn("Manifests.validatedScopes")(function* (
  input: Selection
): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
  const flags = A.map(input.workspace, (scope) => Str.replace(/^\.\//, "")(Str.replace(/\/+$/, "")(scope)))
  if (input.write && A.isReadonlyArrayEmpty(flags))
    return yield* invalid("package.json")("--write requires at least one --workspace path.")
  if (!A.every(flags, (scope) => isWorkspacePath(scope) && !/[*?![\]{}]/.test(scope)))
    return yield* invalid("package.json")(
      "--workspace takes a literal workspace path or directory prefix relative to the repository root."
    )

  return flags
})

const selectWorkspaces = Effect.fn("Manifests.selectWorkspaces")(function* (input: {
  readonly all: ReadonlyArray<ManifestWorkspace>
  readonly flags: ReadonlyArray<string>
  readonly write: boolean
}): Effect.fn.Return<ReadonlyArray<ManifestWorkspace>, RepoError> {
  const { all, flags } = input
  const within = (scope: string) => (row: ManifestWorkspace) =>
    row.directory === scope || Str.startsWith(`${scope}/`)(row.directory)
  for (const scope of flags) {
    const matches = A.filter(all, within(scope))
    if (A.isReadonlyArrayEmpty(matches)) return yield* invalid(scope)("No root-declared workspace matches this path.")
    if (input.write && !A.some(matches, (row) => !row.vendored && canWrite(row)))
      return yield* invalid(scope)(
        "This scope includes no writable owned workspace. Use --preview to review its findings."
      )
  }
  return A.isReadonlyArrayEmpty(flags) ? all : A.filter(all, (row) => A.some(flags, (scope) => within(scope)(row)))
})

/**
 * The selected workspace rows and all declared workspaces for identifying consumers.
 *
 * @category programs
 */
export const manifestInventory = Effect.fn("Manifests.inventory")(function* (input: Selection): Effect.fn.Return<
  {
    readonly root: string
    readonly all: ReadonlyArray<ManifestWorkspace>
    readonly selected: ReadonlyArray<ManifestWorkspace>
  },
  RepoError,
  Repo | FileSystem.FileSystem
> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const root = yield* fs.realPath(repo.root).pipe(RepoError.mapReadError({ path: repo.root, root: repo.root }))
  const rootManifest = yield* repo.json(Manifest)(repo.join(root, "package.json"))
  const flags = yield* validatedScopes(input)
  const patterns = O.getOrElse(rootManifest.workspaces, A.empty<string>)
  const globs = A.map(patterns, (glob) => Str.replace(/^(!?)\.\//, "$1")(Str.replace(/\/+$/, "")(glob)))
  if (!A.every(globs, (glob) => isWorkspacePath(Str.replace(/^!/, "")(glob))))
    return yield* invalid("package.json")("Use repository-relative workspace patterns without parent traversal.")
  const matches = A.isReadonlyArrayEmpty(globs)
    ? []
    : yield* fs
        .glob([...A.map(globs, (glob) => `${glob}/package.json`), "!**/node_modules/**", "!**/.git/**"], { root })
        .pipe(RepoError.mapReadError({ path: "package.json", root }))
  const paths = A.sort(A.dedupe(A.filter(matches, (file) => Str.endsWith("/package.json")(file))), Order.String)
  const all = yield* Effect.forEach(paths, (path) => collectWorkspace({ root, path }), { concurrency: 8 })
  const selected = yield* selectWorkspaces({ all, flags, write: input.write })
  return { root, all, selected }
})

const canWrite = (row: ManifestWorkspace): boolean => O.isNone(row.problem)

const dependsOn = (name: string) => (manifest: ManifestObject) =>
  A.some(["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"], (key) =>
    O.exists(S.decodeUnknownOption(ManifestObject)(manifest[key]), (dependencies) => R.has(dependencies, name))
  )

/**
 * Finds the metadata drift and an optional non-destructive repair for a workspace.
 *
 * @category getters
 */
export const auditManifest = (input: {
  readonly row: ManifestWorkspace
  readonly all: ReadonlyArray<ManifestWorkspace>
}) => {
  const { row, all } = input
  if (O.isNone(row.manifest)) return { findings: O.toArray(row.problem), edits: [], identity: O.none() }
  const manifest = row.manifest.value
  const current = O.liftPredicate(S.is(S.String))(manifest["name"])
  const expected = identityAt(row.directory).pipe(O.map((identity) => identity.name))
  const names = A.dedupe(A.getSomes([current, expected]))
  const consumers = A.map(
    A.filter(
      all,
      (other) => other !== row && O.exists(other.manifest, (value) => A.some(names, (name) => dependsOn(name)(value)))
    ),
    (other) => other.directory
  )
  return metadataOf({ directory: row.directory, manifest, vendored: row.vendored, consumers })
}

/**
 * Sets up a text change, declining ambiguous or duplicate keys.
 *
 * @category programs
 */
export const planManifestRepair = (input: {
  readonly row: ManifestWorkspace
  readonly edits: ReturnType<typeof auditManifest>["edits"]
}) => {
  const { row, edits } = input
  if (row.vendored || A.isReadonlyArrayEmpty(edits)) return Effect.succeed(O.none<string>())
  return repairText({ text: row.text, edits }).pipe(
    Effect.fromOption,
    Effect.mapError(() => invalid(row.path)("Resolve duplicate or ambiguous JSON keys before writing this manifest.")),
    Effect.asSome
  )
}

/**
 * Replaces a single manifest atomically after checking that the previewed bytes and path still match.
 *
 * @category programs
 */
export const writeManifestRepair = Effect.fn("Manifests.writeRepair")(function* (input: {
  readonly root: string
  readonly row: ManifestWorkspace
  readonly after: string
}): Effect.fn.Return<void, RepoError, Scope.Scope | Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const { root, row, after } = input
  const absolute = repo.join(root, row.path)
  const directory = repo.dirname(absolute)
  const mapRead = RepoError.mapReadError({ path: row.path, root })
  const mapWrite = RepoError.mapWriteError({ path: row.path, root })
  const info = yield* fs.lstat(absolute).pipe(mapRead)
  if (!FileType.is.File(info.type) || (yield* fs.realPath(absolute).pipe(mapRead)) !== absolute)
    return yield* invalid(row.path)("The workspace path changed while planning repair.")
  const temporary = yield* fs.makeTempFileScoped({ directory, prefix: ".beep-manifests-" }).pipe(mapWrite)
  yield* fs.writeFileString(temporary, after).pipe(mapWrite)
  yield* fs.chmod(temporary, info.mode & 0o777).pipe(mapWrite)
  if (
    (yield* fs.realPath(absolute).pipe(mapRead)) !== absolute ||
    (yield* repo.exists(repo.join(directory, "vendor.json"))) ||
    (yield* repo.text(absolute)) !== row.text
  )
    return yield* invalid(row.path)("The manifest changed while planning repair. Preview again.")
  yield* fs.rename(temporary, absolute).pipe(mapWrite)
})
