/**
 * The two registries of the root stay in name order, the scripts of the root `package.json` and the tasks of
 * `turbo.json`, and so do the tooling package's two, where the laws are written since they left the root. Two lanes
 * that each add a law then add their lines at two places of the file, each where its name sorts, instead of both at its
 * end, so git merges them without a conflict; and `check run --tier` reads the laws from the `turbo.json` they are in,
 * so no list names them a second time.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { decodeJsonc } from "../../Text.schema.ts"
import { lawPackageDir } from "../../Turbo.schema.ts"
import { $I } from "../../internal/identity.ts"
import { TurboFile } from "../ConfigSync/ConfigSync.task.ts"

/**
 * Both root registries in name order, or a refusal and each name out of its place
 *
 * **Details**
 *
 * What `laws registry-order` finds: the scripts and turbo tasks of the root and of the tooling package in name
 * order, or a refusal and each name out of its place, with the name before it that sorts after it.
 *
 * @see {@link RegistryOrderFinding.Encoded} for the input alternatives including `Clean.Encoded` and `Refused.Encoded`
 * @category models
 */
export const RegistryOrderFinding = S.TaggedUnion({
  Clean: {},
  Refused: {},
  At: {
    file: S.String.pipe(
      S.annotateKey({
        description: "The registry: a package.json or a turbo.json, the root's or the tooling package's"
      })
    ),
    name: S.String.pipe(S.annotateKey({ description: "The script or task out of its place" })),
    after: S.String.pipe(S.annotateKey({ description: "The name before it, which sorts after it" }))
  }
}).pipe(
  $I.annotate("RegistryOrderFinding", {
    description: "Both root registries in name order, or a refusal and each name out of its place"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    registryOrderSentence: schema.match({
      Clean: () =>
        out(
          "registry-order:check OK  the scripts and turbo tasks of the root and of the tooling package are in name order"
        ),
      Refused: () =>
        err(
          "registry-order:check FAIL  the scripts and turbo tasks of the root and of the tooling package are kept in name order, so two lanes' new lines meet nowhere:"
        ),
      At: ({ file, name, after }) => err(`  ${file}: ${name} comes after ${after}: move it up to where its name sorts`)
    })
  }))
)

export type RegistryOrderFinding = typeof RegistryOrderFinding.Type

export declare namespace RegistryOrderFinding {
  /**
   * Narrows `RegistryOrderFinding` to records whose `_tag` is `"Clean"`.
   *
   * @category models
   */
  export type Clean = Extract<RegistryOrderFinding, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `RegistryOrderFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `RegistryOrderFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
    }
  }
  /**
   * Narrows `RegistryOrderFinding` to records whose `_tag` is `"Refused"`.
   *
   * @category models
   */
  export type Refused = Extract<RegistryOrderFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `RegistryOrderFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `RegistryOrderFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  /**
   * Narrows `RegistryOrderFinding` to records whose `_tag` is `"At"`.
   *
   * @category models
   */
  export type At = Extract<RegistryOrderFinding, { readonly _tag: "At" }>
  /**
   * The wire representation of the `At` case of `RegistryOrderFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace At {
    /**
     * The `At` case of `RegistryOrderFinding` in its serialized form, with `file`, `name`, `after`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "At"
      readonly file: string
      readonly name: string
      readonly after: string
    }
  }
  /**
   * The encoded form accepted by the `RegistryOrderFinding` schema.
   *
   * @see {@link RegistryOrderFinding} for the schema that distinguishes the cases including `Clean.Encoded` and `Refused.Encoded`
   * @category models
   */
  export type Encoded = Clean.Encoded | Refused.Encoded | At.Encoded
}

/**
 * Each name of `names` that sorts before the name above it, in the order of the file.
 *
 * **Example** (Reporting which entry breaks alphabetical order)
 *
 * ```ts
 * import { RegistryOrderFinding, outOfOrder } from "./RegistryOrder.check.ts"
 *
 * const findings = outOfOrder({ file: "turbo.json", names: ["a", "c", "b"] })
 * findings // => [RegistryOrderFinding.cases.At.make({ file: "turbo.json", name: "b", after: "c" })]
 * ```
 *
 * @category getters
 */
export const outOfOrder = (input: {
  readonly file: string
  readonly names: ReadonlyArray<string>
}): ReadonlyArray<RegistryOrderFinding> =>
  A.flatMap(A.zip(input.names, A.drop(input.names, 1)), ([after, name]) =>
    name < after ? [RegistryOrderFinding.cases.At.make({ file: input.file, name, after })] : []
  )

/**
 * Reads the root's two registries, and the tooling package's two where it has them.
 *
 * @category programs
 */
export const registryOrder = Effect.fn("RegistryOrder.registryOrder")(function* (): Effect.fn.Return<
  ReadonlyArray<RegistryOrderFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const root = yield* repo.json(Manifest)(repo.join(repo.root, "package.json"))
  const text = yield* repo.text(repo.join(repo.root, "turbo.json"))
  const turbo = yield* decodeJsonc(TurboFile)("turbo.json", text)
  // A repository built by a test may have no tooling package: it then has the root's two alone.
  const ofTooling = Effect.fnUntraced(function* (): Effect.fn.Return<ReadonlyArray<RegistryOrderFinding>, RepoError> {
    const manifestFile = `${lawPackageDir}/package.json`
    const turboFile = `${lawPackageDir}/turbo.json`
    const manifestThere = yield* repo.exists(repo.join(repo.root, manifestFile))
    const turboThere = yield* repo.exists(repo.join(repo.root, turboFile))
    if (!manifestThere || !turboThere) return A.empty<RegistryOrderFinding>()
    const manifest = yield* repo.json(Manifest)(repo.join(repo.root, manifestFile))
    const ownText = yield* repo.text(repo.join(repo.root, turboFile))
    const ownTurbo = yield* decodeJsonc(TurboFile)(turboFile, ownText)
    return A.appendAll(
      outOfOrder({ file: manifestFile, names: R.keys(manifest.scripts) }),
      outOfOrder({ file: turboFile, names: R.keys(ownTurbo.tasks) })
    )
  })
  const tooling = yield* ofTooling()
  const found = A.flatten([
    outOfOrder({ file: "package.json", names: R.keys(root.scripts) }),
    outOfOrder({ file: "turbo.json", names: R.keys(turbo.tasks) }),
    tooling
  ])
  return O.match(A.head(found), {
    onNone: () => A.of<RegistryOrderFinding>(RegistryOrderFinding.cases.Clean.make({})),
    onSome: () =>
      A.prepend<RegistryOrderFinding, RegistryOrderFinding>(found, RegistryOrderFinding.cases.Refused.make({}))
  })
})
