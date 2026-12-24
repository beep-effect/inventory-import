/**
 * `patches build`: writes the file bun reads for each patched package from the package's patches, one after
 * another in the order of their names. That file is never edited by hand: `patches check` fails when it differs.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { builtText, readPatches } from "./PatchesRead.task.ts"

/**
 * A file bun reads, written from its patches
 *
 * **Details**
 *
 * What `patches build` did: each file it wrote, or that every file already was what its patches say.
 *
 * @see {@link PatchesBuildFinding.Encoded} for the input alternatives `Built.Encoded` and `Unchanged.Encoded`
 * @category models
 */
export const PatchesBuildFinding = S.TaggedUnion({
  Built: {
    built: S.String.pipe(S.annotateKey({ description: "The file bun reads, from the root" })),
    patches: S.Int.pipe(S.annotateKey({ description: "How many patches it now holds" }))
  },
  Unchanged: { files: S.Int.pipe(S.annotateKey({ description: "How many files were compared" })) }
}).pipe(
  $I.annotate("PatchesBuildFinding", { description: "A file bun reads, written from its patches" }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    patchesBuildSentence: schema.match({
      Built: ({ built, patches }) =>
        out(`patches:build  wrote ${built} from ${patches} patch${patches === 1 ? "" : "es"}: run \`bun install\``),
      Unchanged: ({ files }) =>
        out(`patches:build OK  ${files} file${files === 1 ? " is" : "s are"} already what the patches say`)
    })
  }))
)

export type PatchesBuildFinding = typeof PatchesBuildFinding.Type

export declare namespace PatchesBuildFinding {
  /**
   * Narrows `PatchesBuildFinding` to records whose `_tag` is `"Built"`.
   *
   * @category models
   */
  export type Built = Extract<PatchesBuildFinding, { readonly _tag: "Built" }>
  /**
   * The wire representation of the `Built` case of `PatchesBuildFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Built {
    /**
     * The `Built` case of `PatchesBuildFinding` in its serialized form, with `built`, `patches`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Built"
      readonly built: string
      readonly patches: number
    }
  }
  /**
   * Narrows `PatchesBuildFinding` to records whose `_tag` is `"Unchanged"`. Read the decoded payload from `files`.
   *
   * @category models
   */
  export type Unchanged = Extract<PatchesBuildFinding, { readonly _tag: "Unchanged" }>
  /**
   * The wire representation of the `Unchanged` case of `PatchesBuildFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unchanged {
    /**
     * The `Unchanged` case of `PatchesBuildFinding` in its serialized form, with `files`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unchanged"
      readonly files: number
    }
  }
  /**
   * The encoded form accepted by the `PatchesBuildFinding` schema.
   *
   * @see {@link PatchesBuildFinding} for the schema that distinguishes the cases `Built.Encoded` and `Unchanged.Encoded`
   * @category models
   */
  export type Encoded = Built.Encoded | Unchanged.Encoded
}

/**
 * Writes each package's file from its patches, and says which it wrote.
 *
 * @category programs
 */
export const patchesBuild = Effect.fn("PatchesBuild.patchesBuild")(function* (): Effect.fn.Return<
  ReadonlyArray<PatchesBuildFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const { sets } = yield* readPatches()
  const written = yield* Effect.forEach(
    sets,
    Effect.fnUntraced(function* (set): Effect.fn.Return<ReadonlyArray<PatchesBuildFinding>, RepoError> {
      const file = repo.join(repo.root, set.built)
      const expected = builtText(set)
      const now = (yield* repo.exists(file)) ? yield* repo.text(file) : ""
      if (now === expected) return A.empty<PatchesBuildFinding>()
      yield* repo.write(file, expected)
      return A.of<PatchesBuildFinding>(
        PatchesBuildFinding.cases.Built.make({ built: set.built, patches: set.patches.length })
      )
    }),
    { concurrency: 1 }
  )
  const built = A.flatten(written)
  return A.isReadonlyArrayNonEmpty(built)
    ? built
    : A.of<PatchesBuildFinding>(PatchesBuildFinding.cases.Unchanged.make({ files: sets.length }))
})
