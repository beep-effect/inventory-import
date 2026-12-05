/**
 * Where the name a save's line gives its record came from.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * The record's name as it was when its editor opened (`Saved`: a record removed since is still named), else as the rows hold it now (`Current`), else only its key (`KeyOnly`: a record the rows do not hold).
 *
 * @category models
 */
export const RecordTitle = S.TaggedUnion({
  Saved: { name: S.String.pipe(S.annotateKey({ description: "The record's name when its editor opened." })) },
  Current: { name: S.String.pipe(S.annotateKey({ description: "The record's name as the rows hold it now." })) },
  KeyOnly: { key: S.String.pipe(S.annotateKey({ description: "The record's key." })) }
}).pipe($I.annotate("RecordTitle", { description: "Where the name a save's line gives its record came from." }))

/**
 * Runtime type of {@link RecordTitle}.
 *
 * @category models
 */
export type RecordTitle = typeof RecordTitle.Type

/**
 * Companion namespace for {@link RecordTitle}: each case and its encoded form.
 *
 * @category type-level
 */
export declare namespace RecordTitle {
  /**
   * The name saved when the record's editor opened.
   *
   * @category type-level
   */
  export type Saved = Extract<RecordTitle, { readonly _tag: "Saved" }>
  /**
   * Encoded forms of {@link Saved}.
   *
   * @category type-level
   */
  export namespace Saved {
    /**
     * Encoded form of {@link Saved}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Saved"
      readonly name: string
    }
  }
  /**
   * The record's name as the rows hold it now.
   *
   * @category type-level
   */
  export type Current = Extract<RecordTitle, { readonly _tag: "Current" }>
  /**
   * Encoded forms of {@link Current}.
   *
   * @category type-level
   */
  export namespace Current {
    /**
     * Encoded form of {@link Current}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "Current"
      readonly name: string
    }
  }
  /**
   * No name is known: only the record's key.
   *
   * @category type-level
   */
  export type KeyOnly = Extract<RecordTitle, { readonly _tag: "KeyOnly" }>
  /**
   * Encoded forms of {@link KeyOnly}.
   *
   * @category type-level
   */
  export namespace KeyOnly {
    /**
     * Encoded form of {@link KeyOnly}.
     *
     * @category type-level
     */
    export interface Encoded {
      readonly _tag: "KeyOnly"
      readonly key: string
    }
  }
  /**
   * Encoded form of {@link RecordTitle}.
   *
   * @category type-level
   */
  export type Encoded = Saved.Encoded | Current.Encoded | KeyOnly.Encoded
}
