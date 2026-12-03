/**
 * What the upload screen says about how far it is. The rule that would hurt most if wrong: the screen never says more
 * rows are done than there are ("Saving 51,000 of 50,000 rows"), whatever the estimate did and however often a piece
 * was sent again.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { chunkRows } from "@inventory/catalog-contract/Staging/Upload.payload"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { rowsAbout, savedRows } from "@inventory/catalog-domain/Staging/Upload.rules"
import { UploadState, progressOf, rowsOf } from "@inventory/catalog-web/Upload/Upload.state"

const reading = ({
  rowsRead,
  rowsAbout,
  exact
}: {
  readonly rowsRead: number
  readonly rowsAbout: O.Option<number>
  readonly exact: boolean
}): UploadState.Reading =>
  UploadState.cases.Reading.make({ fileName: "items.csv", rowsRead, rows: rowsOf({ rowsAbout, exact }) })

const saving = ({ rowsSaved, rows }: { readonly rowsSaved: number; readonly rows: number }) =>
  progressOf({
    state: UploadState.cases.Saving.make({
      fileName: "items.csv",
      uploadId: ImportId.make("00000000-0000-4000-8000-000000000001"),
      rowsSaved,
      rows
    })
  })

describe("progress", () => {
  const Count = S.Int.check(S.isBetween({ minimum: 0, maximum: 120_000 }))

  it.prop(
    "never reports more rows done than the total while reading, whatever the estimate",
    { read: Count, about: S.Option(Count), exact: S.Boolean },
    ({ read, about, exact }) => {
      const state = reading({ rowsRead: read, rowsAbout: about, exact })
      const { done, total } = progressOf({ state })
      expect(done).toBe(read)
      expect(total).toEqual(O.map(about, (estimate) => Math.max(read, estimate)))
      expect(state.rows.kind).toBe(
        O.match(about, { onNone: () => "Unknown", onSome: () => (exact ? "Counted" : "About") })
      )
    }
  )

  it.prop(
    "never reports less than none or more than the file while saving",
    {
      // A count from a piece sent twice or an answer out of order can be anything, below zero included.
      saved: S.Int.check(S.isBetween({ minimum: -1_000, maximum: 120_000 })),
      rows: S.Int.check(S.isBetween({ minimum: 1, maximum: 50_000 }))
    },
    ({ saved, rows }) => {
      const { done, total } = saving({ rowsSaved: saved, rows })
      expect(total).toEqual(O.some(rows))
      expect(done).toBe(Math.max(0, Math.min(saved, rows)))
    }
  )

  it("follows a CSV whose first pieces are shorter than its last, without passing the total", () => {
    // Short rows first make the estimate too low; it rises with the rows read and ends at the count.
    const total = 4_000_000
    let rows = 0
    for (let chars = 250_000; chars <= total; chars += 250_000) {
      rows += chars <= 1_000_000 ? 6_000 : 2_500
      const about = rowsAbout({ rowsRead: rows, charsRead: chars, charsTotal: total })
      const { done, total: shown } = progressOf({
        state: reading({ rowsRead: rows, rowsAbout: O.some(about), exact: false })
      })
      expect(shown).toEqual(O.some(Math.max(done, about)))
    }
    expect(rowsAbout({ rowsRead: rows, charsRead: total, charsTotal: total })).toBe(rows)
  })

  it("keeps a larger estimate, floors a smaller one at rows read, and uses the final count", () => {
    expect(progressOf({ state: reading({ rowsRead: 12, rowsAbout: O.some(20), exact: false }) }).total).toEqual(
      O.some(20)
    )
    expect(progressOf({ state: reading({ rowsRead: 12, rowsAbout: O.some(10), exact: false }) }).total).toEqual(
      O.some(12)
    )
    const counted = reading({ rowsRead: 16, rowsAbout: O.some(16), exact: true })
    expect(counted.rows).toEqual({ kind: "Counted", n: 16 })
    expect(progressOf({ state: counted })).toEqual({ done: 16, total: O.some(16) })
  })

  it("reports partial saves and clamps counts outside the file", () => {
    expect(saving({ rowsSaved: 3, rows: 8 })).toEqual({ done: 3, total: O.some(8) })
    expect(saving({ rowsSaved: -1, rows: 8 })).toEqual({ done: 0, total: O.some(8) })
    expect(saving({ rowsSaved: 9, rows: 8 })).toEqual({ done: 8, total: O.some(8) })
  })

  it.prop(
    "counts a piece sent again once, so saved rows never pass the file's rows",
    {
      sizes: S.Array(S.Int.check(S.isBetween({ minimum: 1, maximum: chunkRows }))).check(
        S.isMinLength(1),
        S.isMaxLength(12)
      ),
      acknowledged: S.Array(S.Int.check(S.isBetween({ minimum: 0, maximum: 11 }))).check(S.isMaxLength(40))
    },
    ({ sizes, acknowledged }) => {
      const rows = A.reduce(sizes, 0, (a, b) => a + b)
      const seen = A.filter(acknowledged, (seq) => seq < sizes.length)
      expect(savedRows({ chunkSizes: sizes, acknowledged: seen })).toBeLessThanOrEqual(rows)
      // Every piece acknowledged, in any order and any number of times: exactly the file's rows.
      const all = [...seen, ...A.makeBy(sizes.length, (seq) => seq)]
      expect(savedRows({ chunkSizes: sizes, acknowledged: all })).toBe(rows)
    }
  )

  it("shows a workbook that is still opening as having no total yet", () => {
    expect(progressOf({ state: reading({ rowsRead: 0, rowsAbout: O.none(), exact: false }) })).toEqual({
      done: 0,
      total: O.none()
    })
  })
})
