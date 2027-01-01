/**
 * A staged file read from its stored pieces, a range of them at a time. The one thing not to break: the text of one
 * range alone is in memory at a time, and a piece that was listed and is not there any more is said, never passed over.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, between, eq, sql } from "drizzle-orm"

import type { D1Error } from "@beep/d1/D1Error"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { cutPieces } from "@inventory/catalog-domain/Staging/Pieces.rules"
import { maxChunkChars } from "@inventory/catalog-domain/Staging/Upload.rules"
import { OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { importChunk } from "../ImportChunk.table.ts"
import { importUpload } from "../ImportUpload.table.ts"
import { importUploadChunk } from "../ImportUploadChunk.table.ts"
import { $I } from "./identity.ts"

/**
 * An import scoped to its organization
 *
 * @see {@link ImportScope.Encoded} for the `organizationId` and `importId` a statement binds
 * @category models
 */
export class ImportScope extends S.Opaque<ImportScope, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: OrganizationId, importId: S.String }).pipe(
    $I.annotate("ImportScope", { description: "An import scoped to its organization" })
  )
) {}
export declare namespace ImportScope {
  /**
   * `ImportScope` as a statement binds it.
   *
   * @see {@link ImportScope} for the schema that checks the `organizationId` field
   * @category models
   */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly importId: string
  }
}

/**
 * An unfinished upload of an import, by the member sending it
 *
 * @see {@link UploadAsked.Encoded} for the fields a statement binds
 * @category models
 */
export class UploadAsked extends S.Opaque<UploadAsked, { readonly brand: unique symbol }>()(
  S.Struct({ ...ImportScope.fields, by: S.String }).pipe(
    $I.annotate("UploadAsked", { description: "An unfinished upload of an import, by the member sending it" })
  )
) {}
export declare namespace UploadAsked {
  /**
   * `UploadAsked` as a statement binds it.
   *
   * @see {@link UploadAsked} for the schema that checks the `organizationId` field
   * @category models
   */
  export interface Encoded extends ImportScope.Encoded {
    readonly by: string
  }
}

/** Whose pieces are read, and from which number to which. */
type Ranged<Asked> = { readonly asked: Asked; readonly from: number; readonly to: number }
const inRange = { from: S.Int, to: S.Int }

/**
 * One stored piece of a file, by its number and how long its text is
 *
 * @see {@link StagedPiece.Encoded} for the `seq` and `chars` fields
 * @category models
 */
export class StagedPiece extends S.Opaque<StagedPiece, { readonly brand: unique symbol }>()(
  S.Struct({ seq: S.Int, chars: S.Int }).pipe(
    $I.annotate("StagedPiece", { description: "One stored piece of a file, by its number and how long its text is" })
  )
) {}
export declare namespace StagedPiece {
  /**
   * `StagedPiece` as a statement answers it.
   *
   * @see {@link StagedPiece} for the schema that checks the `seq` and `chars` fields
   * @category models
   */
  export interface Encoded {
    readonly seq: number
    readonly chars: number
  }
}

/** The rows of one stored piece, beside its number. */
class PieceRows extends S.Opaque<PieceRows, { readonly brand: unique symbol }>()(
  S.Struct({ seq: S.Int, rowsJson: StagedRow.Collection.FromJson }).pipe(
    $I.annotate("PieceRows", { description: "The rows of one stored piece, beside its number" })
  )
) {}
declare namespace PieceRows {
  /** `PieceRows` as a statement answers it. */
  export interface Encoded {
    readonly seq: number
    readonly rowsJson: string
  }
}

/**
 * The pieces of a file are not those that were listed: the file was staged, or removed, since
 *
 * @see {@link PiecesMoved.Encoded} for the `listed` numbers a second look must find again
 * @category errors
 */
export class PiecesMoved extends S.TaggedError<PiecesMoved, { readonly brand: unique symbol }>($I.id("PiecesMoved"))(
  "PiecesMoved",
  {
    listed: S.Array(S.Int).pipe(S.annotateKey({ description: "The numbers of the pieces the read began with" }))
  },
  { description: "The pieces of a file are not those that were listed: the file was staged, or removed, since" }
) {}
export declare namespace PiecesMoved {
  /**
   * `PiecesMoved` encoded: its tag and the numbers listed.
   *
   * @see {@link PiecesMoved} for the error a reader looks once more on
   * @category models
   */
  export interface Encoded {
    readonly _tag: "PiecesMoved"
    readonly listed: ReadonlyArray<number>
  }
}

/**
 * The piece numbers the look before this one listed; none in the first look.
 *
 * @category models
 */
export type EarlierList = O.Option<ReadonlyArray<number>>

/** The listed pieces in runs of neighbours, each run no longer than one piece may be: what one statement answers. */
const rangesOf = (pieces: ReadonlyArray<StagedPiece>) =>
  cutPieces({
    values: pieces,
    sizes: A.map(pieces, ({ chars }) => ({ chars, bytes: chars })),
    most: Infinity,
    fits: ({ chars }) => chars <= maxChunkChars
  })

/**
 * Reads the listed pieces a range at a time and gives each range's rows to `of`, whose answers alone are kept: it
 * ends before the next range is asked for. A list that is not the one an earlier look began with is refused before a row
 * is read.
 */
const readerOf =
  <Asked, E>(find: (range: Ranged<Asked>) => Effect.Effect<ReadonlyArray<PieceRows>, E>) =>
  <Kept>(input: {
    readonly asked: Asked
    readonly pieces: ReadonlyArray<StagedPiece>
    readonly earlier: EarlierList
    readonly of: (rows: ReadonlyArray<StagedRow>) => Effect.Effect<Kept, S.SchemaError>
  }): Effect.Effect<ReadonlyArray<Kept>, E | S.SchemaError | PiecesMoved> => {
    const all = A.map(input.pieces, ({ seq }) => seq)
    const moved = PiecesMoved.make({ listed: all })
    if (O.exists(input.earlier, (earlier) => !Eq.equals(earlier, all))) return Effect.fail(moved)
    return Effect.forEach(
      rangesOf(input.pieces),
      Effect.fnUntraced(function* (range): Effect.fn.Return<Kept, E | S.SchemaError | PiecesMoved> {
        const listed = A.map(range, ({ seq }) => seq)
        const found = yield* find({ asked: input.asked, from: A.headNonEmpty(listed), to: A.lastNonEmpty(listed) })
        const there = A.map(found, ({ seq }) => seq)
        if (!Eq.equals(there, listed)) return yield* moved
        return yield* input.of(A.flatMap(found, ({ rowsJson }) => rowsJson))
      }),
      // One after another: the text of two ranges is never held together.
      { concurrency: 1 }
    )
  }

/**
 * The statements that list a file's pieces and the readers of what they listed: for a staged file, and for an upload
 * that is not staged yet.
 *
 * **When to use**
 *
 * List in the same batch as what the file is read beside, then read what was listed, inside `lookedAgain`.
 *
 * @category constructors
 */
export const stagedPieces = Effect.gen(function* () {
  const query = yield* drizzleReads

  const listStored = yield* Drizzle.statement({
    Request: ImportScope,
    Result: S.Array(StagedPiece),
    build: ({ request: r, db }) =>
      db
        .select({ seq: importChunk.seq, chars: sql`length(${importChunk.rowsJson})`.as("chars") })
        .from(importChunk)
        .where(and(eq(importChunk.organizationId, r.organizationId), eq(importChunk.importId, r.importId)))
        .orderBy(importChunk.seq)
  })
  const findStored = SqlSchema.findAll({
    Request: S.Struct({ ...ImportScope.fields, ...inRange }),
    Result: PieceRows,
    execute: (r) =>
      query((db) =>
        db
          .select({ seq: importChunk.seq, rowsJson: importChunk.rowsJson })
          .from(importChunk)
          .where(
            and(
              eq(importChunk.organizationId, r.organizationId),
              eq(importChunk.importId, r.importId),
              between(importChunk.seq, r.from, r.to)
            )
          )
          .orderBy(importChunk.seq)
      )
  })

  const pendingOf = (r: UploadAsked.Encoded) =>
    and(
      eq(importUploadChunk.organizationId, r.organizationId),
      eq(importUploadChunk.uploadId, r.importId),
      eq(importUpload.actorId, r.by)
    )
  const ofUpload = and(
    eq(importUpload.organizationId, importUploadChunk.organizationId),
    eq(importUpload.id, importUploadChunk.uploadId)
  )
  const listPending = yield* Drizzle.statement({
    Request: UploadAsked,
    Result: S.Array(StagedPiece),
    build: ({ request: r, db }) =>
      db
        .select({ seq: importUploadChunk.seq, chars: sql`length(${importUploadChunk.rowsJson})`.as("chars") })
        .from(importUploadChunk)
        .innerJoin(importUpload, ofUpload)
        .where(pendingOf(r))
        .orderBy(importUploadChunk.seq)
  })
  const findPending = SqlSchema.findAll({
    Request: S.Struct({ ...UploadAsked.fields, ...inRange }),
    Result: PieceRows,
    execute: (r) =>
      query((db) =>
        db
          .select({ seq: importUploadChunk.seq, rowsJson: importUploadChunk.rowsJson })
          .from(importUploadChunk)
          .innerJoin(importUpload, ofUpload)
          .where(and(pendingOf(r), between(importUploadChunk.seq, r.from, r.to)))
          .orderBy(importUploadChunk.seq)
      )
  })

  return {
    stored: {
      list: listStored,
      read: readerOf(({ asked, ...range }: Ranged<ImportScope>) => findStored(Struct.assign(asked, range)))
    },
    pending: {
      list: listPending,
      read: readerOf(({ asked, ...range }: Ranged<UploadAsked>) => findPending(Struct.assign(asked, range)))
    }
  }
})

/**
 * Looks at the whole file once more when a listed piece was gone, and refuses the read unless the second look lists the
 * same pieces and finds them all.
 *
 * **When to use**
 *
 * Use around the list and the reads together: a staging that ends between them moves the pieces of the upload to the
 * import, where the second look finds them under the numbers they had.
 *
 * @category combinators
 */
export const lookedAgain = <A>(
  look: (earlier: EarlierList) => Effect.Effect<A, S.SchemaError | D1Error | StorageUnavailable | PiecesMoved>
): Effect.Effect<A, S.SchemaError | D1Error | StorageUnavailable> =>
  look(O.none()).pipe(
    Effect.catchTag("PiecesMoved", ({ listed }) => look(O.some(listed))),
    Effect.catchTag("PiecesMoved", () => Effect.fail(StorageUnavailable.make({ during: "Read" })))
  )
