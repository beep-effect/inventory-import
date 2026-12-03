/**
 * The unit declaration and the reader's JSON result.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { RepositoryName } from "@beep/agent-record-model/Common"
import { CommitId, UnitOfWork } from "@beep/agent-record-model/Outcome"
import { $RepoCliId } from "@beep/identity/packages"

const $I = $RepoCliId.create("commands/Docs/Units")

/** Maps each supported document address to the unit kind chosen by the repository. */
export class UnitKinds extends S.Opaque<UnitKinds, { readonly brand: unique symbol }>()(
  S.Struct({
    Exploration: S.NonEmptyString.pipe(S.annotateKey({ description: "Kind for exploration packets" })),
    Goal: S.NonEmptyString.pipe(S.annotateKey({ description: "Kind for goal specifications" })),
    Step: S.NonEmptyString.pipe(S.annotateKey({ description: "Kind for numbered plan steps" }))
  }).pipe($I.annoteSchema("UnitKinds", { description: "Repository names for graph address kinds" }))
) {}

export declare namespace UnitKinds {
  /** The declaration as stored by the repository. */
  export interface Encoded {
    readonly Exploration: string
    readonly Goal: string
    readonly Step: string
  }
}

/** A first-parent commit, its units, and the identifiers for which the diff supplies evidence. */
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
    $I.annoteSchema("UnitSnapshot", { description: "Units present at a commit and touched by its first-parent diff" })
  )
) {}

export declare namespace UnitSnapshot {
  /** The reader's JSON payload. */
  export interface Encoded {
    readonly repository: string
    readonly merge: string
    readonly units: ReadonlyArray<UnitOfWork.Encoded>
    readonly touched: ReadonlyArray<string>
  }
}
