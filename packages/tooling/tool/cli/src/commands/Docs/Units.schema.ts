/**
 * The unit declaration and the reader's JSON result.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { RepositoryName } from "@beep/agent-record-model/Common"
import { CommitId, UnitOfWork } from "@beep/agent-record-model/Outcome"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * Repository names for graph address kinds
 *
 * **Details**
 *
 * Maps each supported document address to the unit kind chosen by the repository.
 *
 * @see {@link UnitKinds.Encoded} for fields such as `Exploration` and `Goal`
 * @category models
 */
export class UnitKinds extends S.Opaque<UnitKinds, { readonly brand: unique symbol }>()(
  S.Struct({
    Exploration: S.NonEmptyString.pipe(S.annotateKey({ description: "Kind for exploration packets" })),
    Goal: S.NonEmptyString.pipe(S.annotateKey({ description: "Kind for goal specifications" })),
    Step: S.NonEmptyString.pipe(S.annotateKey({ description: "Kind for numbered plan steps" }))
  }).pipe($I.annotate("UnitKinds", { description: "Repository names for graph address kinds" }))
) {
  static readonly FromJson = S.fromJsonString(UnitKinds).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}

export declare namespace UnitKinds {
  /**
   * The declaration as stored by the repository.
   *
   * @see {@link UnitKinds} for the schema that checks fields such as `Exploration` and `Goal`
   * @category models
   */
  export interface Encoded {
    readonly Exploration: string
    readonly Goal: string
    readonly Step: string
  }
}

/**
 * Units present at a commit and touched by its first-parent diff
 *
 * **Details**
 *
 * A first-parent commit, its units, and the identifiers for which the diff supplies evidence.
 *
 * @see {@link UnitSnapshot.Encoded} for fields such as `repository` and `merge`
 * @category models
 */
export class UnitSnapshot extends S.Opaque<UnitSnapshot, { readonly brand: unique symbol }>()(
  S.Struct({
    repository: RepositoryName.pipe(S.annotateKey({ description: "The enrolled repository" })),
    merge: CommitId.pipe(S.annotateKey({ description: "A commit on its first-parent main" })),
    units: S.Array(UnitOfWork).pipe(
      S.annotateKey({ description: "Units present in the commit tree, sorted by identifier" })
    ),
    touched: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Unit identifiers observed on either side of the diff" })
    )
  }).pipe(
    $I.annotate("UnitSnapshot", { description: "Units present at a commit and touched by its first-parent diff" })
  )
) {
  static readonly FromJson = S.fromJsonString(UnitSnapshot).pipe(
    withStatics((codec) => ({
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace UnitSnapshot {
  /**
   * The reader's JSON payload.
   *
   * @see {@link UnitSnapshot} for the schema that checks fields such as `repository` and `merge`
   * @category models
   */
  export interface Encoded {
    readonly repository: string
    readonly merge: string
    readonly units: ReadonlyArray<UnitOfWork.Encoded>
    readonly touched: ReadonlyArray<string>
  }
}
