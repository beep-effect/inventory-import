/**
 * Schemas for a generated Markdown index folder: where it is, one generated file, and one difference between the
 * committed folder and what its generator produces. The rule not to break: only `.md` files take part, so a folder's
 * other files are never reported or removed.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

const $I = $RepoCliId.create("commands/IdiomIndex/IdiomIndex.schema")

/**
 * Where a generated index lives: the repository root and the folder under it.
 *
 * @category schemas
 */
export class IdiomIndexDirectory extends S.Opaque<IdiomIndexDirectory, { readonly brand: unique symbol }>()(
  S.Struct({
    repoRoot: S.String.pipe(S.annotateKey({ description: "The repository root, absolute" })),
    directory: S.String.pipe(
      S.annotateKey({ description: "The index folder, relative to the root, as reports and errors name it" })
    )
  }).pipe(
    $I.annoteSchema("IdiomIndexDirectory", {
      description: "A generated idiom index folder: the repository root and the folder under it."
    })
  )
) {}

/**
 * `IdiomIndexDirectory` as it is written.
 *
 * @category models
 */
export declare namespace IdiomIndexDirectory {
  export interface Encoded {
    readonly repoRoot: string
    readonly directory: string
  }
}

/**
 * One generated Markdown file.
 *
 * @category schemas
 */
export class IdiomIndexFile extends S.Opaque<IdiomIndexFile, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.String.pipe(S.annotateKey({ description: "The file name inside the index folder" })),
    entries: S.Natural.pipe(S.annotateKey({ description: "How many index rows the file holds" })),
    content: S.String.pipe(S.annotateKey({ description: "The file's full text" }))
  }).pipe(
    $I.annoteSchema("IdiomIndexFile", {
      description:
        "One generated file of an idiom index folder: its name, how many index rows it holds and its full text."
    })
  )
) {}

/**
 * `IdiomIndexFile` as it is written.
 *
 * @category models
 */
export declare namespace IdiomIndexFile {
  export interface Encoded {
    readonly file: string
    readonly entries: number
    readonly content: string
  }
}

/**
 * How a committed file differs from the generated one.
 *
 * @category schemas
 */
export const IdiomIndexDriftChange = LiteralKit(["Missing", "Changed", "Extra"]).pipe(
  $I.annoteSchema("IdiomIndexDriftChange", {
    description:
      "How a committed idiom index file differs from the generated one: missing, changed, or extra (committed but no longer generated)."
  })
)
export type IdiomIndexDriftChange = typeof IdiomIndexDriftChange.Type
export declare namespace IdiomIndexDriftChange {
  export type Encoded = "Missing" | "Changed" | "Extra"
}

/** What a drift line says of a change. */
export const idiomIndexDriftWords: (change: IdiomIndexDriftChange) => string = IdiomIndexDriftChange.match({
  Missing: () => "missing",
  Changed: () => "changed",
  Extra: () => "extra"
})

/**
 * One difference between a committed index folder and what its generator produces.
 *
 * @category schemas
 */
export class IdiomIndexDrift extends S.Opaque<IdiomIndexDrift, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.String.pipe(S.annotateKey({ description: "The file name inside the index folder" })),
    change: IdiomIndexDriftChange.pipe(
      S.annotateKey({ description: "How the file differs from the generated version" })
    )
  }).pipe(
    $I.annoteSchema("IdiomIndexDrift", {
      description: "One difference between a committed idiom index folder and what its generator produces."
    })
  )
) {}

/**
 * `IdiomIndexDrift` as it is written.
 *
 * @category models
 */
export declare namespace IdiomIndexDrift {
  export interface Encoded {
    readonly file: string
    readonly change: IdiomIndexDriftChange.Encoded
  }
}
