/**
 * `patches installed`: what is in `node_modules` holds what every registered patch writes (Patching a dependency).
 *
 * **Details**
 *
 * This is the one question a run of code has to have answered first. turbo takes the patch files into every task's
 * hash, and reads nothing of `node_modules`: a test run after a patch changed and before `bun install` would run on
 * the package as it was, pass, and be stored under the new patch's hash, then replayed after the install as if it
 * had run with it. So every task that runs or type-checks code waits for this (`turbo.json`), and it is never
 * replayed itself. It reads only the root's `patchedDependencies`, not the headers: a patch whose header is not
 * finished stops `patches check`, and stops no test.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { PatchKey, PatchedManifest } from "./Patches.schema.ts"
import { holdsPatches } from "./PatchesRead.task.ts"

const built = S.String.pipe(S.annotateKey({ description: "The file bun applies, from the root" }))

/**
 * A patched package, as it is installed
 *
 * **Details**
 *
 * What `patches installed` finds: every patched package installed patched, or each that is not.
 *
 * @see {@link PatchesInstalledFinding.Encoded} for the input alternatives including `Held.Encoded` and `NoFile.Encoded`
 * @category models
 */
export const PatchesInstalledFinding = S.TaggedUnion({
  Held: { packages: S.Int.pipe(S.annotateKey({ description: "How many patched packages were read" })) },
  NoFile: {
    key: S.String.pipe(S.annotateKey({ description: "A key of patchedDependencies" })),
    built
  },
  NotInPlace: { name: S.String.pipe(S.annotateKey({ description: "The package" })), built },
  Failed: { problems: S.Int.pipe(S.annotateKey({ description: "How many packages are not installed patched" })) }
}).pipe(
  $I.annotate("PatchesInstalledFinding", { description: "A patched package, as it is installed" }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    patchesInstalledSentence: schema.match({
      Held: ({ packages }) =>
        out(
          packages === 0
            ? "patches:installed OK  no dependency is patched"
            : `patches:installed OK  ${packages} patched package${packages === 1 ? " is" : "s are"} installed with what the patches write`
        ),
      NoFile: ({ key, built: file }) =>
        err(`package.json: patchedDependencies gives "${key}" the file "${file}", which is not there`),
      NotInPlace: ({ name, built: file }) =>
        err(
          `node_modules/${name}: does not hold what ${file} writes, so nothing was run: a test or a proof would run on the package as it was before and be replayed later as if it had run with the patch. Run \`bun install\``
        ),
      Failed: ({ problems }) =>
        err(`patches:installed failed: ${problems} package${problems === 1 ? "" : "s"} not installed as patched`)
    })
  }))
)

export type PatchesInstalledFinding = typeof PatchesInstalledFinding.Type

export declare namespace PatchesInstalledFinding {
  /**
   * Narrows `PatchesInstalledFinding` to records whose `_tag` is `"Held"`. Read the decoded payload from `packages`.
   *
   * @category models
   */
  export type Held = Extract<PatchesInstalledFinding, { readonly _tag: "Held" }>
  /**
   * The wire representation of the `Held` case of `PatchesInstalledFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Held {
    /**
     * The `Held` case of `PatchesInstalledFinding` in its serialized form, with `packages`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Held"
      readonly packages: number
    }
  }
  /**
   * Narrows `PatchesInstalledFinding` to records whose `_tag` is `"NoFile"`.
   *
   * @category models
   */
  export type NoFile = Extract<PatchesInstalledFinding, { readonly _tag: "NoFile" }>
  /**
   * The wire representation of the `NoFile` case of `PatchesInstalledFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoFile {
    /**
     * The `NoFile` case of `PatchesInstalledFinding` in its serialized form, with `key`, `built`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoFile"
      readonly key: string
      readonly built: string
    }
  }
  /**
   * Narrows `PatchesInstalledFinding` to records whose `_tag` is `"NotInPlace"`.
   *
   * @category models
   */
  export type NotInPlace = Extract<PatchesInstalledFinding, { readonly _tag: "NotInPlace" }>
  /**
   * The wire representation of the `NotInPlace` case of `PatchesInstalledFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotInPlace {
    /**
     * The `NotInPlace` case of `PatchesInstalledFinding` in its serialized form, with `name`, `built`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotInPlace"
      readonly name: string
      readonly built: string
    }
  }
  /**
   * Narrows `PatchesInstalledFinding` to records whose `_tag` is `"Failed"`. Read the decoded payload from `problems`.
   *
   * @category models
   */
  export type Failed = Extract<PatchesInstalledFinding, { readonly _tag: "Failed" }>
  /**
   * The wire representation of the `Failed` case of `PatchesInstalledFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Failed {
    /**
     * The `Failed` case of `PatchesInstalledFinding` in its serialized form, with `problems`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Failed"
      readonly problems: number
    }
  }
  /**
   * The encoded form accepted by the `PatchesInstalledFinding` schema.
   *
   * @see {@link PatchesInstalledFinding} for the schema that distinguishes the cases including `Held.Encoded` and `NoFile.Encoded`
   * @category models
   */
  export type Encoded = Held.Encoded | NoFile.Encoded | NotInPlace.Encoded | Failed.Encoded
}

/**
 * The package a key of `patchedDependencies` names: what is before the `@` that starts its resolution.
 *
 * **Example** (Extracting a package name from its vendored archive)
 *
 * ```ts
 * import { packageOf } from "./PatchesInstalled.check.ts"
 *
 * packageOf("@alchemy.run/domain@vendor/alchemy/alchemy.run-domain-734c27a.tgz") // => "@alchemy.run/domain"
 * ```
 *
 * @category getters
 */
export const packageOf = (key: string): string =>
  O.match(PatchKey.decodeOption(key), { onNone: () => key, onSome: (target) => target.package })

/**
 * Reads every package the root's `patchedDependencies` names as it is installed.
 *
 * @category programs
 */
export const patchesInstalled = Effect.fn("PatchesInstalled.patchesInstalled")(function* (): Effect.fn.Return<
  A.NonEmptyReadonlyArray<PatchesInstalledFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const manifest = yield* repo.json(PatchedManifest)(repo.join(repo.root, "package.json"))
  const registered = R.toEntries(manifest.patchedDependencies)
  const { cases } = PatchesInstalledFinding
  const problems = yield* Effect.filterMapEffect(
    registered,
    Effect.fnUntraced(function* ([key, file]): Effect.fn.Return<
      Result.Result<PatchesInstalledFinding, void>,
      RepoError,
      Repo
    > {
      if (!(yield* repo.exists(repo.join(repo.root, file)))) {
        return Result.succeed(cases.NoFile.make({ key, built: file }))
      }
      const name = packageOf(key)
      const holds = yield* holdsPatches(name, file)
      return holds ? Result.failVoid : Result.succeed(cases.NotInPlace.make({ name, built: file }))
    }),
    { concurrency: 1 }
  )
  return A.append<PatchesInstalledFinding, PatchesInstalledFinding>(
    problems,
    A.isReadonlyArrayNonEmpty(problems)
      ? cases.Failed.make({ problems: problems.length })
      : cases.Held.make({ packages: registered.length })
  )
})
