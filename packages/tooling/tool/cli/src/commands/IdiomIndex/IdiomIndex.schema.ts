/**
 * Schemas for a generated Markdown index folder: where it is, one generated file, and one difference between the
 * committed folder and what its generator produces. The rule not to break: only `.md` files take part, so a folder's
 * other files are never reported or removed.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * A generated idiom index folder: the repository root and the folder under it.
 *
 * **Details**
 *
 * Where a generated index lives: the repository root and the folder under it.
 *
 * @see {@link IdiomIndexDirectory.Encoded} for the `repoRoot` and `directory` fields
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

export declare namespace IdiomIndexDirectory {
  /**
   * The encoded form accepted by the `IdiomIndexDirectory` schema, with `repoRoot`, `directory`.
   *
   * @see {@link IdiomIndexDirectory} for the schema that checks the `repoRoot` and `directory` fields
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
 * @see {@link IdiomIndexFile.Encoded} for fields such as `file` and `entries`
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

export declare namespace IdiomIndexFile {
  /**
   * The encoded form accepted by the `IdiomIndexFile` schema, with `file`, `entries`, `content`.
   *
   * @see {@link IdiomIndexFile} for the schema that checks fields such as `file` and `entries`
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
 * The `idiomIndexDriftWords` static gives the word a drift line prints for each change: "missing", "changed", or "extra".
 *
 * @see {@link IdiomIndexDriftChange.Encoded} for the input alternatives including `"Missing"` and `"Changed"`
 * @category models
 */
export const IdiomIndexDriftChange = LiteralKit(["Missing", "Changed", "Extra"]).pipe(
  $I.annotate("IdiomIndexDriftChange", {
    description:
      "How a committed idiom index file differs from the generated one: missing, changed, or extra (committed but no longer generated)."
  }),
  withStatics((schema) => ({
    /** What a drift line says of a change. */
    idiomIndexDriftWords: schema.match({
      Missing: () => "missing",
      Changed: () => "changed",
      Extra: () => "extra"
    })
  }))
)
export type IdiomIndexDriftChange = typeof IdiomIndexDriftChange.Type
export declare namespace IdiomIndexDriftChange {
  /**
   * `IdiomIndexDriftChange` encodes as `"Missing"`, `"Changed"`, or `"Extra"`.
   *
   * @see {@link IdiomIndexDriftChange} for the schema that distinguishes the cases including `"Missing"` and `"Changed"`
   * @category models
   */
  export type Encoded = "Missing" | "Changed" | "Extra"
}

/**
 * One difference between a committed idiom index folder and what its generator produces.
 *
 * **Details**
 *
 * One difference between a committed index folder and what its generator produces.
 *
 * @see {@link IdiomIndexDrift.Encoded} for the `file` and `change` fields
 * @see {@link IdiomIndexDriftChange} for the ways an index can differ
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

export declare namespace IdiomIndexDrift {
  /**
   * The encoded form accepted by the `IdiomIndexDrift` schema, with `file`, `change`.
   *
   * @see {@link IdiomIndexDrift} for the schema that checks the `file` and `change` fields
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly change: IdiomIndexDriftChange.Encoded
  }
}
