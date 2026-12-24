/**
 * `deps lockfile`: bun.lock holds what every package.json asks for, so a fresh `bun install` changes nothing.
 *
 * **Details**
 *
 * bun's own `--frozen-lockfile` is not enough: bun 1.4.4 accepts a lockfile whose block for a workspace lacks a
 * `workspace:*` dependency that workspace's package.json lists (5183962b reached main that way). So this resolves the
 * lockfile again, `bun install --lockfile-only --offline`, and compares the result with bun.lock byte for byte.
 *
 * - **On a copy.** The root's package.json, bun.lock, bunfig.toml, every workspace's package.json, and every file the
 *   manifests point at (a `file:` dependency or override, a patch in `patchedDependencies`) are copied into a temporary
 *   installation directory. Bun resolves the lockfile there and the command removes the copy even if resolution fails.
 * - **Offline.** Every package is resolved from bun.lock and bun's cache, never the network: a package.json that asks
 *   for a version the cache does not hold fails here, as `bun install --frozen-lockfile` would in CI.
 * - **It only says.** When the lockfile is behind it fails with the lines a `bun install` would change, and the fix
 *   (run `bun install`, commit bun.lock). It writes nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { FileSpec } from "../Patches/Patches.schema.ts"

/**
 * Where the copy is resolved, from the root: inside node_modules, which git and every turbo input leave out.
 *
 * @category constants
 */
export const lockfileScratch = "node_modules/.cache/beep/lockfile"

const named = S.Record(S.String, S.Unknown)

/**
 * What in the root's package.json names a file bun reads to resolve
 *
 * **Details**
 *
 * The parts of the root's package.json that point at files bun reads while it resolves.
 *
 * @see {@link LockInputs.Encoded} for fields such as `patchedDependencies` and `overrides`
 * @category models
 */
export class LockInputs extends S.Class<LockInputs, { readonly brand: unique symbol }>($I.id("LockInputs"))(
  {
    patchedDependencies: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "Each patched package and the patch file bun applies to it" }),
      S.withConstructorDefault(Effect.succeed({})),
      S.withDecodingDefaultTypeKey(Effect.succeed({}))
    ),
    overrides: named.pipe(
      S.annotateKey({ description: "The versions every workspace gets, some of them files" }),
      S.withConstructorDefault(Effect.succeed({})),
      S.withDecodingDefaultTypeKey(Effect.succeed({}))
    ),
    dependencies: named.pipe(
      S.annotateKey({ description: "The root's run-time dependencies" }),
      S.withConstructorDefault(Effect.succeed({})),
      S.withDecodingDefaultTypeKey(Effect.succeed({}))
    ),
    devDependencies: named.pipe(
      S.annotateKey({ description: "The root's development dependencies" }),
      S.withConstructorDefault(Effect.succeed({})),
      S.withDecodingDefaultTypeKey(Effect.succeed({}))
    )
  },
  { description: "What in the root's package.json names a file bun reads to resolve" }
) {}

export declare namespace LockInputs {
  /**
   * The encoded value of `LockInputs`, written out.
   *
   * @see {@link LockInputs} for the schema that checks fields such as `patchedDependencies` and `overrides`
   * @category models
   */
  export interface Encoded {
    readonly patchedDependencies?: { readonly [x: string]: string }
    readonly overrides?: { readonly [x: string]: unknown }
    readonly dependencies?: { readonly [x: string]: unknown }
    readonly devDependencies?: { readonly [x: string]: unknown }
  }
}

/**
 * Whether bun.lock holds what every package.json asks
 *
 * **Details**
 *
 * What `deps lockfile` found: bun.lock is current, it is behind, or bun could not resolve it.
 *
 * @see {@link LockfileFinding.Encoded} for the input alternatives including `Current.Encoded` and `Behind.Encoded`
 * @category models
 */
export const LockfileFinding = S.TaggedUnion({
  Current: {
    manifests: S.Int.pipe(S.annotateKey({ description: "How many package.json files were resolved" }))
  },
  Behind: {
    changes: S.Array(S.String).pipe(
      S.annotateKey({ description: "The lines a `bun install` would change, as a diff without its file headers" })
    )
  },
  Unresolved: {
    output: S.String.pipe(S.annotateKey({ description: "What bun said, its last lines" }))
  }
}).pipe(
  $I.annotate("LockfileFinding", { description: "Whether bun.lock holds what every package.json asks" }),
  withStatics((schema) => ({
    /**
     * What `deps lockfile` prints for a finding.
     *
     * @category rendering
     */
    lockfileSentence: schema.match({
      Current: ({ manifests }) =>
        out(
          `lockfile:check  bun.lock holds what the ${manifests} package.json files ask for: bun install changes nothing`
        ),
      Behind: ({ changes }) =>
        err(
          A.join(
            [
              "lockfile:check  bun.lock is behind the package.json files: a `bun install` would change these lines",
              ...A.map(changes, (line) => `  ${line}`),
              "Run `bun install` and commit bun.lock."
            ],
            "\n"
          )
        ),
      Unresolved: ({ output }) =>
        err(
          `lockfile:check  bun could not resolve the package.json files from bun.lock and its cache, offline:\n${output}\nRun \`bun install\`, then commit bun.lock if it changed.`
        )
    })
  }))
)

export type LockfileFinding = typeof LockfileFinding.Type
export declare namespace LockfileFinding {
  /**
   * Narrows `LockfileFinding` to records whose `_tag` is `"Current"`. Read the decoded payload from `manifests`.
   *
   * @category models
   */
  export type Current = Extract<LockfileFinding, { readonly _tag: "Current" }>
  /**
   * The wire representation of the `Current` case of `LockfileFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Current {
    /**
     * The `Current` case of `LockfileFinding` in its serialized form, with `manifests`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Current"
      readonly manifests: number
    }
  }
  /**
   * Narrows `LockfileFinding` to records whose `_tag` is `"Behind"`. Read the decoded payload from `changes`.
   *
   * @category models
   */
  export type Behind = Extract<LockfileFinding, { readonly _tag: "Behind" }>
  /**
   * The wire representation of the `Behind` case of `LockfileFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Behind {
    /**
     * The `Behind` case of `LockfileFinding` in its serialized form, with `changes`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Behind"
      readonly changes: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `LockfileFinding` to records whose `_tag` is `"Unresolved"`. Read the decoded payload from `output`.
   *
   * @category models
   */
  export type Unresolved = Extract<LockfileFinding, { readonly _tag: "Unresolved" }>
  /**
   * The wire representation of the `Unresolved` case of `LockfileFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unresolved {
    /**
     * The `Unresolved` case of `LockfileFinding` in its serialized form, with `output`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unresolved"
      readonly output: string
    }
  }
  /**
   * The encoded form accepted by the `LockfileFinding` schema.
   *
   * @see {@link LockfileFinding} for the schema that distinguishes the cases including `Current.Encoded` and `Behind.Encoded`
   * @category models
   */
  export type Encoded = Current.Encoded | Behind.Encoded | Unresolved.Encoded
}

/**
 * Every file a set of dependencies names with `file:`, from the root, given the folder of the package.json that
 * holds them.
 *
 * @category getters
 */
export const fileTargets: {
  /**
   * Data-last. Ignoring workspace and registry dependencies.
   *
   * **Example** (Ignoring workspace and registry dependencies)
   *
   * ```ts
   * import { fileTargets } from "./DepsLockfile.task.ts"
   * import * as A from "effect/Array"
   *
   * const join = (...parts: string[]) => A.join(parts, "/")
   *
   * const local = fileTargets("app", join)
   * local({ core: "workspace:*", tool: "latest" }) // => []
   * ```
   */
  (
    dir: string,
    join: (...segments: ReadonlyArray<string>) => string
  ): (dependencies: R.ReadonlyRecord<string, unknown>) => ReadonlyArray<string>
  /**
   * Data-first. Resolving a local tarball beside the manifest.
   *
   * **Example** (Resolving a local tarball beside the manifest)
   *
   * ```ts
   * import { fileTargets } from "./DepsLockfile.task.ts"
   * import * as A from "effect/Array"
   *
   * const join = (...parts: string[]) => A.join(parts, "/")
   *
   * fileTargets({ local: "file:lib.tgz", other: "2.0.0" }, "app", join) // => ["app/lib.tgz"]
   * ```
   */
  (
    dependencies: R.ReadonlyRecord<string, unknown>,
    dir: string,
    join: (...segments: ReadonlyArray<string>) => string
  ): ReadonlyArray<string>
} = dual(
  3,
  (
    dependencies: R.ReadonlyRecord<string, unknown>,
    dir: string,
    join: (...segments: ReadonlyArray<string>) => string
  ): ReadonlyArray<string> =>
    A.filterMap(
      R.values(dependencies),
      Filter.fromPredicateOption((spec) => O.map(FileSpec.decodeUnknownOption(spec), (path) => join(dir, path)))
    )
)

/**
 * The lines of a `git diff` that say what changed: its file headers left out.
 *
 * @category getters
 */
export const changedLines = (diff: string): ReadonlyArray<string> =>
  A.filter(
    Str.split(diff, "\n"),
    (line) =>
      (Str.startsWith("+")(line) || Str.startsWith("-")(line) || Str.startsWith("@@")(line)) &&
      !Str.startsWith("+++")(line) &&
      !Str.startsWith("---")(line)
  )

/**
 * Resolves a copy of the manifests and compares the lockfile bun writes with bun.lock.
 *
 * @category programs
 */
export const depsLockfile = Effect.fn("DepsLockfile.depsLockfile")(function* (): Effect.fn.Return<
  ReadonlyArray<LockfileFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const fromRoot = (file: string) => repo.join(repo.root, file)
  const workspaces = yield* repo.workspaces
  const inputs = yield* repo.json(LockInputs)(fromRoot("package.json"))
  const manifests = A.map(workspaces, (workspace) => repo.relative(repo.join(workspace.dir, "package.json"), repo.root))
  const pointed = A.flatten([
    R.values(inputs.patchedDependencies),
    fileTargets(inputs.overrides, ".", repo.join),
    fileTargets(inputs.dependencies, ".", repo.join),
    fileTargets(inputs.devDependencies, ".", repo.join),
    A.flatMap(workspaces, (workspace) => {
      const dir = repo.relative(workspace.dir, repo.root)
      return A.appendAll(
        fileTargets(workspace.manifest.dependencies ?? R.empty<string, string>(), dir, repo.join),
        fileTargets(workspace.manifest.devDependencies ?? R.empty<string, string>(), dir, repo.join)
      )
    })
  ])
  const bunfig = (yield* repo.exists(fromRoot("bunfig.toml"))) ? ["bunfig.toml"] : A.empty<string>()
  const files = A.dedupe(A.map(A.flatten([["package.json", "bun.lock"], bunfig, manifests, pointed]), repo.normalize))
  const copy = fromRoot(lockfileScratch)

  const resolve = Effect.gen(function* () {
    yield* repo.remove(copy)
    yield* Effect.forEach(
      files,
      (file) => Effect.flatMap(repo.bytes(fromRoot(file)), (data) => repo.writeBytes(repo.join(copy, file), data)),
      { concurrency: 8, discard: true }
    )
    const answer = yield* repo.run("bun", ["install", "--lockfile-only", "--offline"], { cwd: copy })
    if (answer.code !== 0) {
      const said = A.takeRight(Str.split(Str.trim(`${answer.stdout}\n${answer.stderr}`), "\n"), 12)
      return [LockfileFinding.cases.Unresolved.make({ output: A.join(said, "\n") })]
    }
    const committed = yield* repo.text(fromRoot("bun.lock"))
    const resolved = yield* repo.text(repo.join(copy, "bun.lock"))
    if (committed === resolved) return [LockfileFinding.cases.Current.make({ manifests: A.length(manifests) + 1 })]
    const diff = yield* repo.run("git", [
      "diff",
      "--no-index",
      "--no-color",
      "-U0",
      "--",
      fromRoot("bun.lock"),
      repo.join(copy, "bun.lock")
    ])
    return [LockfileFinding.cases.Behind.make({ changes: changedLines(diff.stdout) })]
  })

  return yield* resolve.pipe(
    Effect.ensuring(
      Effect.ignore(repo.remove(copy), {
        log: "Debug",
        message: `deps lockfile: the copy in ${lockfileScratch} was not removed; the next run removes it first`
      })
    )
  )
})
