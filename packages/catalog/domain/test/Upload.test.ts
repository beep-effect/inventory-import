/**
 * The pieces a file travels in: each row in exactly one piece, in order, and a set of pieces that cannot carry the
 * rows refused before anything is stored.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { chunkRows, piecesCarry } from "@inventory/catalog-contract/Staging/Upload.payload"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { chunkProblem, uploadChunks } from "@inventory/catalog-domain/Staging/Upload.rules"
describe("pieces", () => {
  const rows = A.makeBy(1_201, (i) =>
    StagedRow.make({
      rowNumber: i + 2,
      cells: [StagedCell.make({ text: `SKU-${i}`, shown: O.none() })]
    })
  )

  it.prop(
    "splits any file into pieces of at most 500, in order, losing none, that the server accepts as a whole",
    { count: S.Int.check(S.isBetween({ minimum: 1, maximum: 3_000 })) },
    ({ count }) => {
      const file = A.makeBy(count, (i) =>
        StagedRow.make({
          rowNumber: i + 2,
          cells: [StagedCell.make({ text: `SKU-${i}`, shown: O.none() })]
        })
      )
      const pieces = uploadChunks({ rows: file })
      expect(A.every(pieces, (piece) => A.isReadonlyArrayNonEmpty(piece) && piece.length <= chunkRows)).toBe(true)
      expect(A.flatten(pieces)).toEqual(file)
      expect(piecesCarry({ rowCount: count, chunkCount: pieces.length })).toBe(true)
      const chunks = A.map(pieces, (piece, seq) => ({ seq, rows: piece }))
      const check = (sent: typeof chunks) =>
        chunkProblem({ fileName: "items.csv", rowCount: count, chunkCount: pieces.length, chunks: sent })
      expect(check(chunks)).toEqual(O.none())
      // Any one piece missing: the server says so instead of importing part of the file.
      if (chunks.length > 1) expect(check(A.drop(chunks, 1))).not.toEqual(O.none())
    }
  )

  it("splits 1,201 rows into 500, 500 and 201, and refuses a count of pieces that cannot carry them", () => {
    const pieces = uploadChunks({ rows })
    expect(A.map(pieces, (piece) => piece.length)).toEqual([chunkRows, chunkRows, 201])
    expect(piecesCarry({ rowCount: rows.length, chunkCount: 2 })).toBe(false)
    expect(piecesCarry({ rowCount: rows.length, chunkCount: 0 })).toBe(false)
  })

  it("accepts every piece once and in order, and refuses a missing, repeated or overlapping piece", () => {
    const pieces = A.map(uploadChunks({ rows }), (piece, seq) => ({ seq, rows: piece }))
    const check = (chunks: typeof pieces) =>
      chunkProblem({ fileName: "items.csv", rowCount: rows.length, chunkCount: 3, chunks })
    expect(check(pieces)).toEqual(O.none())
    expect(check(A.take(pieces, 2))).toEqual(
      O.some(
        expect.objectContaining({
          kind: "incomplete",
          problem: 'Part of "items.csv" did not reach the server.',
          todo: "Choose the file again."
        })
      )
    )
    const [first, second, third] = O.getOrThrow(O.all([A.get(pieces, 0), A.get(pieces, 1), A.get(pieces, 2)]))
    expect(check([first, first, third])).not.toEqual(O.none())
    // The second piece carries rows of the first again: the count adds up, the order does not.
    const overlapping = { seq: 1, rows: A.appendAll(A.takeRight(first.rows, 1), A.dropRight(second.rows, 1)) }
    expect(check([first, overlapping, third])).toEqual(
      O.some(expect.objectContaining({ kind: "incomplete", problem: 'The rows of "items.csv" arrived out of order.' }))
    )
  })
})
