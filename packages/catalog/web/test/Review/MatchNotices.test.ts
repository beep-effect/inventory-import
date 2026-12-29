/**
 * The line that names the rows a match took decisions from, as the model's rows give it: in the file's order,
 * whatever order the rows were decided in, and every row counted.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { ColumnAt, ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { importReviewOf } from "@inventory/catalog-web/Import/Imports.atoms"
import { modelMatchNoticesOf } from "@inventory/catalog-web/Review/MatchNotices.atoms"

import { textFile } from "../support/files.ts"
import { modelWorld } from "../support/modelWorld.ts"
import { memberOf, memberStart } from "../support/session.ts"
import { stage } from "../support/stage.ts"
import { installTabStorage } from "../support/tabStorage.ts"

const importId = ImportId.make("00000000-0000-4000-8000-000000000157")

it.effect(
  "names the rows a match took back in the file's order, not in the order they were decided",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError | S.SchemaError, Scope.Scope> {
    yield* installTabStorage()
    const owner = yield* Effect.fromOption(memberOf({ ...memberStart, id: "mem_dana", account: "Dana" }))
    // Rows 2 to 10: as text, "row-10" sorts before "row-2".
    const lines = A.makeBy(9, (index) => `A-${index},B-${index}`)
    const table = yield* stage(textFile(A.join(["First,Second", ...lines], "\n")))
    const world = yield* modelWorld({ importId, table, owner, members: [owner] })
    const client = yield* world.memberAs(owner)
    const skuFrom = Effect.fnUntraced(function* (match: {
      readonly index: number
      readonly saw: number
    }): Effect.fn.Return<void, S.SchemaError> {
      const columns = yield* ColumnsText.encodeEffect({
        ...fieldColumnsOf([]),
        sku: ColumnAt.make({ index: match.index })
      })
      yield* client.MatchColumn({ importId, columns, saw: match.saw, opening: 0, step: O.none() }).pipe(Effect.orDie)
      yield* world.drain
    })

    yield* skuFrom({ index: 0, saw: 0 })
    yield* Effect.forEach(
      ["row-10", "row-2", "row-9"],
      (row) =>
        client.DecideRow({
          importId,
          row: RowId.make(row),
          step: `accept-${row}`,
          sawGroup: 0,
          covered: false,
          asItReads: false,
          opening: 0,
          saw: 0,
          sawUndone: 0,
          flags: '{"accepted":["sku"]}',
          madeOn: 1,
          label: "Accept SKU",
          redoes: O.none(),
          notice: ""
        }),
      { concurrency: 1, discard: true }
    ).pipe(Effect.orDie)
    yield* world.drain
    yield* skuFrom({ index: 1, saw: 1 })

    const registry = yield* world.registryAs(owner)
    const review = importReviewOf(importId)
    registry.mount(review)
    yield* AtomRegistry.getResult(registry, review, { suspendOnWaiting: true }).pipe(Effect.orDie)
    expect(registry.get(modelMatchNoticesOf(importId))).toEqual([
      {
        key: "matching:2:sku:accept",
        text: "Dana matched SKU again: 3 accepted proposals were taken back, on rows 2, 9 and 10. Each row shows what it reads now, to decide again."
      }
    ])
  })
)
