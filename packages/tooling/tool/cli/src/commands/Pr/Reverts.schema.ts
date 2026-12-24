/**
 * What the revert guard of `pr open` reads and finds: each file a branch changes, its copy at
 * the branch's head and at its merge base, and the copies the file had before each recent change on the base; and a
 * file the branch holds as it was before one of those changes, which merging it would undo. One branch did that:
 * parented on an older `main`, it carried the older copies of 13 files that two merged pull requests had changed.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * A change the base made to a file, and the file's copy before it
 *
 * **Details**
 *
 * One change the base made to a file, and the copy the file had before it.
 *
 * @see {@link EarlierCopy.Encoded} for fields such as `commit` and `subject`
 * @category models
 */
export class EarlierCopy extends S.Class<EarlierCopy, { readonly brand: unique symbol }>($I.id("EarlierCopy"))(
  {
    commit: S.String.pipe(S.annotateKey({ description: "The commit of the base that changed the file" })),
    subject: S.String.pipe(S.annotateKey({ description: "That commit's subject line" })),
    before: S.String.pipe(S.annotateKey({ description: "The file's blob before that commit, in its first parent" }))
  },
  { description: "A change the base made to a file, and the file's copy before it" }
) {}

export declare namespace EarlierCopy {
  /**
   * `EarlierCopy` as it is written.
   *
   * @see {@link EarlierCopy} for the schema that checks fields such as `commit` and `subject`
   * @category models
   */
  export interface Encoded {
    readonly commit: string
    readonly subject: string
    readonly before: string
  }
}

/**
 * A file a branch changes, with the copies the base had of it
 *
 * **Details**
 *
 * A file the branch changes: its blob at the head and at the merge base, and its recent changes on the base, the
 * newest first.
 *
 * @see {@link FileHistory.Encoded} for fields such as `file` and `head`
 * @category models
 */
export class FileHistory extends S.Class<FileHistory, { readonly brand: unique symbol }>($I.id("FileHistory"))(
  {
    file: S.String.pipe(S.annotateKey({ description: "The file, from the repository's root" })),
    head: S.Option(S.String).pipe(
      S.annotateKey({ description: "Its blob at the branch's head; none where it is not there" })
    ),
    base: S.Option(S.String).pipe(
      S.annotateKey({ description: "Its blob at the merge base; none where it is not there" })
    ),
    earlier: S.Array(EarlierCopy).pipe(S.annotateKey({ description: "The base's recent changes to it, newest first" }))
  },
  { description: "A file a branch changes, with the copies the base had of it" }
) {}

export declare namespace FileHistory {
  /**
   * `FileHistory` as it is written.
   *
   * @see {@link FileHistory} for the schema that checks fields such as `file` and `head`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly head: O.Option<string>
    readonly base: O.Option<string>
    readonly earlier: ReadonlyArray<EarlierCopy.Encoded>
  }
}

/**
 * A file a branch puts back to its copy before a change of its base
 *
 * **Details**
 *
 * A file the branch holds as it was before a change its base already has: merging the branch undoes that change.
 *
 * @see {@link RevertedFile.Encoded} for fields such as `file` and `commit`
 * @category models
 */
export class RevertedFile extends S.Class<RevertedFile, { readonly brand: unique symbol }>($I.id("RevertedFile"))(
  {
    file: S.String.pipe(S.annotateKey({ description: "The file, from the repository's root" })),
    commit: S.String.pipe(S.annotateKey({ description: "The base's commit whose change the branch undoes" })),
    subject: S.String.pipe(S.annotateKey({ description: "That commit's subject line" }))
  },
  { description: "A file a branch puts back to its copy before a change of its base" }
) {}

export declare namespace RevertedFile {
  /**
   * `RevertedFile` as it is written.
   *
   * @see {@link RevertedFile} for the schema that checks fields such as `file` and `commit`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly commit: string
    readonly subject: string
  }
}
