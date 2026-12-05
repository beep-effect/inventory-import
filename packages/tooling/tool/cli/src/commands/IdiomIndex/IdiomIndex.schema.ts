/**
 * Schemas for a generated Markdown index folder: where it is, one generated file, and one difference between the
 * committed folder and what its generator produces. The rule not to break: only `.md` files take part, so a folder's
 * other files are never reported or removed.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * A generated idiom index folder: the repository root and the folder under it.
 *
 * **Details**
 *
 * Where a generated index lives: the repository root and the folder under it.
 *
 * @category models
 */
export class IdiomIndexDirectory extends S.Opaque<IdiomIndexDirectory, { readonly brand: unique symbol }>()(
  S.Struct({
    repoRoot: S.String.pipe(S.annotateKey({ description: "The repository root, absolute" })),
    directory: S.String.pipe(
      S.annotateKey({ description: "The index folder, relative to the root, as reports and errors name it" })
    )
  }).pipe(
    $I.annotate("IdiomIndexDirectory", {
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
  /**
   * The encoded form accepted by the `IdiomIndexDirectory` schema, with `repoRoot`, `directory`.
   *
   * @category models
   */
  export interface Encoded {
    readonly repoRoot: string
    readonly directory: string
  }
}

/**
 * One generated file of an idiom index folder: its name, how many index rows it holds and its full text.
 *
 * **Details**
 *
 * One generated Markdown file.
 *
 * @category models
 */
export class IdiomIndexFile extends S.Opaque<IdiomIndexFile, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.String.pipe(S.annotateKey({ description: "The file name inside the index folder" })),
    entries: S.Natural.pipe(S.annotateKey({ description: "How many index rows the file holds" })),
    content: S.String.pipe(S.annotateKey({ description: "The file's full text" }))
  }).pipe(
    $I.annotate("IdiomIndexFile", {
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
  /**
   * The encoded form accepted by the `IdiomIndexFile` schema, with `file`, `entries`, `content`.
   *
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly entries: number
    readonly content: string
  }
}

/**
 * How a committed idiom index file differs from the generated one: missing, changed, or extra (committed but no longer generated).
 *
 * **Details**
 *
 * How a committed file differs from the generated one.
 *
 * @category models
 */
export const IdiomIndexDriftChange = LiteralKit(["Missing", "Changed", "Extra"]).pipe(
  $I.annotate("IdiomIndexDriftChange", {
    description:
      "How a committed idiom index file differs from the generated one: missing, changed, or extra (committed but no longer generated)."
  })
)
export type IdiomIndexDriftChange = typeof IdiomIndexDriftChange.Type
export declare namespace IdiomIndexDriftChange {
  /**
   * The encoded form accepted by the `IdiomIndexDriftChange` schema, with `brand`.
   *
   * @category models
   */
  export type Encoded = "Missing" | "Changed" | "Extra"
}

/** What a drift line says of a change. */
export const idiomIndexDriftWords: (change: IdiomIndexDriftChange) => string = IdiomIndexDriftChange.match({
  Missing: () => "missing",
  Changed: () => "changed",
  Extra: () => "extra"
})

/**
 * One difference between a committed idiom index folder and what its generator produces.
 *
 * **Details**
 *
 * One difference between a committed index folder and what its generator produces.
 *
 * @category models
 */
export class IdiomIndexDrift extends S.Opaque<IdiomIndexDrift, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.String.pipe(S.annotateKey({ description: "The file name inside the index folder" })),
    change: IdiomIndexDriftChange.pipe(
      S.annotateKey({ description: "How the file differs from the generated version" })
    )
  }).pipe(
    $I.annotate("IdiomIndexDrift", {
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
  /**
   * The encoded form accepted by the `IdiomIndexDrift` schema, with `file`, `change`.
   *
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly change: IdiomIndexDriftChange.Encoded
  }
}
