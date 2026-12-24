/**
 * YAML stream document framing for pnpm (up to two documents: env preamble and main lockfile) and yarn Berry (exactly
 * one document).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { Yaml } from "@beep/yaml/Yaml"

import { $I } from "./identity.ts"
import type { ParseFailure } from "./shared.ts"
import { framingFailure, syntaxFailure } from "./shared.ts"

/**
 * A selected YAML document together with its stream's document count.
 *
 * **Example** (Describe a selected document)
 *
 * ```ts
 * import { SelectedDocument } from "./documents.ts"
 *
 * SelectedDocument.is({ document: { lockfileVersion: "9.0" }, documents: 1 }) // => true
 * ```
 *
 * @see {@link SelectedDocument.Encoded} for the `document` and `documents` fields
 * @category models
 */
export class SelectedDocument extends S.Opaque<SelectedDocument, { readonly brand: unique symbol }>()(
  S.Struct({
    document: S.Unknown.pipe(
      S.annotateKey({
        description: "Selected YAML value, preserved for the format-specific validator."
      })
    ),
    documents: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "Number of documents composed from the YAML stream." })
    )
  }).pipe(
    $I.annotate("SelectedDocument", {
      description: "A selected YAML document together with its stream's document count."
    })
  )
) {
  /**
   * Decodes an encoded {@link SelectedDocument} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(SelectedDocument)

  /**
   * Encodes a {@link SelectedDocument} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(SelectedDocument)

  /**
   * Structural equivalence over two {@link SelectedDocument} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(SelectedDocument)

  /**
   * Guards whether an unknown value is a {@link SelectedDocument}.
   *
   * @category predicates
   */
  static readonly is = S.is(SelectedDocument)
}

export declare namespace SelectedDocument {
  /**
   * `SelectedDocument` as it is encoded.
   *
   * @see {@link SelectedDocument} for the schema that checks the `document` and `documents` fields
   * @category models
   */
  export interface Encoded {
    readonly document: unknown
    readonly documents: number
  }
}

const isEmptyDocument = (document: unknown): boolean => P.isNullish(document)

const MAX_PNPM_DOCUMENTS = 2

/**
 * Positional pnpm YAML stream payload preserving the preamble, main document and document count.
 *
 * **Example** (Describe a stream without a preamble)
 *
 * ```ts
 * import { PnpmStream } from "./documents.ts"
 *
 * PnpmStream.is({ preamble: undefined, main: { lockfileVersion: "9.0" }, documents: 1 }) // => true
 * ```
 *
 * @see {@link PnpmStream.Encoded} for fields such as `preamble` and `main`
 * @category models
 */
export class PnpmStream extends S.Opaque<PnpmStream, { readonly brand: unique symbol }>()(
  S.Struct({
    preamble: S.Unknown.pipe(
      S.annotateKey({
        description: "Env preamble value, or undefined when its stream position is empty or absent."
      })
    ),
    main: S.Unknown.pipe(
      S.annotateKey({
        description: "Main lockfile value, or undefined when its stream position is empty or absent."
      })
    ),
    documents: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "Number of documents composed from the YAML stream." })
    )
  }).pipe(
    $I.annotate("PnpmStream", {
      description: "Positional pnpm YAML stream payload preserving the preamble, main document and document count."
    })
  )
) {
  /**
   * Decodes an encoded {@link PnpmStream} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(PnpmStream)

  /**
   * Encodes a {@link PnpmStream} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(PnpmStream)

  /**
   * Structural equivalence over two {@link PnpmStream} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(PnpmStream)

  /**
   * Guards whether an unknown value is a {@link PnpmStream}.
   *
   * @category predicates
   */
  static readonly is = S.is(PnpmStream)
}

export declare namespace PnpmStream {
  /**
   * `PnpmStream` as it is encoded.
   *
   * @see {@link PnpmStream} for the schema that checks fields such as `preamble` and `main`
   * @category models
   */
  export interface Encoded {
    readonly preamble: unknown
    readonly main: unknown
    readonly documents: number
  }
}

const presentDocument = (document: unknown): unknown => (isEmptyDocument(document) ? undefined : document)

/**
 * Split a `pnpm-lock.yaml` YAML stream into its env preamble and its main lockfile document.
 *
 * **Details**
 *
 * pnpm 11 and 12 write `pnpm-lock.yaml` as up to two YAML documents when the workspace declares `configDependencies` or
 * `devEngines.packageManager`: the first is the env preamble, the second is the main lockfile. One document holds no
 * preamble. More than two documents fail with `UnexpectedDocuments`.
 *
 * **Example** (Split a lockfile without an env preamble)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as P from "effect/Predicate"
 * import { splitPnpmStream } from "./documents.ts"
 *
 * P.isUndefined(Effect.runSync(splitPnpmStream("lockfileVersion: '9.0'")).preamble) // => true
 * ```
 *
 * @category converting
 */
export const splitPnpmStream = Effect.fn("LockfileDocuments.splitPnpmStream")(function* (
  content: string
): Effect.fn.Return<PnpmStream, ParseFailure> {
  const documents = yield* Yaml.parseAll(content).pipe(Effect.mapError(syntaxFailure))
  const count = A.length(documents)
  if (count > MAX_PNPM_DOCUMENTS) {
    return yield* Effect.fail(framingFailure("UnexpectedDocuments", count))
  }
  return PnpmStream.make(
    count === MAX_PNPM_DOCUMENTS
      ? { preamble: presentDocument(documents[0]), main: presentDocument(documents[1]), documents: count }
      : { preamble: undefined, main: presentDocument(documents[0]), documents: count }
  )
})

/**
 * Select the sole document of a YAML lockfile format that defines no document framing — yarn Berry's `yarn.lock`.
 *
 * **Details**
 *
 * A stream carrying more than one document fails with `UnexpectedDocuments`; an empty stream or empty document fails
 * with `NoLockfileDocument`.
 *
 * **Example** (Select a single yarn document)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { selectSoleDocument } from "./documents.ts"
 *
 * Effect.runSync(selectSoleDocument("__metadata:\n  version: 8")).documents // => 1
 * ```
 *
 * @category converting
 */
export const selectSoleDocument = Effect.fn("LockfileDocuments.selectSoleDocument")(function* (
  content: string
): Effect.fn.Return<SelectedDocument, ParseFailure> {
  const documents = yield* Yaml.parseAll(content).pipe(Effect.mapError(syntaxFailure))
  const count = A.length(documents)
  if (count > 1) {
    return yield* Effect.fail(framingFailure("UnexpectedDocuments", count))
  }
  const first = A.get(documents, 0)
  if (O.isNone(first) || isEmptyDocument(first.value)) {
    return yield* Effect.fail(framingFailure("NoLockfileDocument", count))
  }
  return SelectedDocument.make({ document: first.value, documents: count })
})
