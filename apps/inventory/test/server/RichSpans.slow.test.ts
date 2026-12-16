/**
 * What a trace says of an import on the real store: an upload's sizes, a confirm's rows by the five outcome words
 * adding up to the rows reviewed, what the write stored, a take-back, and a search of Items in counts alone. Read
 * from the spans a test tracer records, on a fresh database, from the messy sample.
 * The one thing not to break: no attribute holds a word a person typed or a value of the file.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as HttpApiTest from "effect/http-api/HttpApiTest"

import * as Meter from "@beep/observability/Meter"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import { ItemFilter } from "@inventory/catalog-contract/Item/values/ItemFilter.value"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { importRows } from "@inventory/catalog-domain/Import/Import.metrics"
import { uploadPieceChars, uploadPieceDuration } from "@inventory/catalog-host/UploadMetrics"

import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import { Models } from "../../src/server/Models.service.ts"
import { RedactedParams } from "../../src/server/Observability.layer.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { TypedApp, as } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { itemsWritten } from "./support/model.ts"
import { pressed, takeBackOf } from "./support/press.ts"
import { recordingTracer } from "./support/spans.ts"
import { upload } from "./support/upload.ts"

const recording = recordingTracer()

/** The attributes of every span named `name`, oldest first. */
const attributesOf = (name: string): ReadonlyArray<Record<string, unknown>> =>
  A.map(
    A.filter(recording.spans(), (span) => span.name === name),
    (span) => R.fromEntries(span.attributes)
  )

/** The attributes of the last span named `name`: the one the step just made. */
const lastOf = (name: string): Record<string, unknown> => {
  const last = A.last(attributesOf(name))
  assertTrue(O.isSome(last), `expected a span named ${name}`)
  return last.value
}

/** The lines logged inside the last span named `name`: each line's words and what it was annotated with. */
const linesOf = (name: string): ReadonlyArray<readonly [string, Record<string, unknown>]> =>
  O.match(
    A.findLast(recording.spans(), (span) => span.name === name),
    { onNone: () => [], onSome: (span) => A.map(span.events, ([words, , attributes]) => [words, attributes]) }
  )

/** What the row counter holds for each of the five outcome words, in the order the screens say them. */
const rowsCounted = Effect.forEach(
  ["ready", "needs_a_decision", "cannot_import", "left_out", "already_there"],
  (outcome) =>
    importRows.pipe(
      Meter.read({ "import.row.outcome": outcome }),
      Effect.map((state) => state.count)
    ),
  { concurrency: 1 }
)

/** A count as an attribute holds it, and 0 for one that is missing: a sum then shows the gap. */
const count = (value: unknown): number => (P.isNumber(value) ? value : 0)

const outcomeWords = [
  "import.rows.ready",
  "import.rows.needs_a_decision",
  "import.rows.cannot_import",
  "import.rows.left_out",
  "import.rows.already_there"
]

layer(TypedApp.pipe(Layer.provideMerge(recording.layer), Layer.provideMerge(RedactedParams)))(
  "the spans of an import",
  (it) => {
    it.effect(
      "say the upload's sizes, the confirm's rows by outcome, what was stored, and the take-back",
      // literal-case: HttpApi group names.
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestApiNeeds<"imports" | "items"> | Models> {
        const client = yield* HttpApiTest.groups(Api, ["imports", "items"])
        const marcus = as("mem_marcus")
        const table = yield* stage(new File([messy], "items_messy.csv"))
        const rowsBefore = yield* rowsCounted
        const piecesBefore = yield* Meter.read(uploadPieceChars, {})
        const staged = yield* upload({ client, table }).pipe(marcus)
        // Each piece's size and the time to store it are on the two histograms, with no label.
        const piecesAfter = yield* Meter.read(uploadPieceChars, {})
        const timed = yield* Meter.read(uploadPieceDuration, {})
        expect(piecesAfter.count - piecesBefore.count).toBeGreaterThan(0)
        expect(piecesAfter.sum - piecesBefore.sum).toBeGreaterThan(0)
        expect(timed.count).toBeGreaterThanOrEqual(piecesAfter.count - piecesBefore.count)

        expect(lastOf("Imports.beginUpload")).toMatchObject({
          "upload.rows": table.rows.length,
          "import.id": staged.id,
          "app.outcome": "Ok"
        })
        const piece = lastOf("Imports.putChunk")
        expect(piece).toMatchObject({ "import.id": staged.id, "app.outcome": "Ok" })
        expect(count(piece["upload.rows"])).toBeGreaterThan(0)
        expect(count(piece["upload.chars"])).toBeGreaterThan(0)
        // The finish is the host's since uploads are staged through the catalog's model: its span says the same.
        expect(lastOf("StageUpload.stage")).toMatchObject({
          "import.id": staged.id,
          "import.result": "finished",
          "app.outcome": "Ok"
        })

        const params = { id: staged.id }
        const payload = ConfirmRequest.make({
          ...pressed(staged),
          revision: staged.revision,
          madeOn: {},
          set: {},
          clear: []
        })
        yield* client.imports.commit({ params, payload }).pipe(marcus)

        // The confirm as the handler judged it: whose it is by ids, and its rows by the five words the screens count by.
        const confirm = lastOf("imports.confirmChecked")
        expect(confirm).toMatchObject({
          "organization.id": "org_prairie",
          "actor.id": "mem_marcus",
          "import.id": staged.id,
          "import.revision": staged.revision,
          "app.outcome": "Ok"
        })
        expect(count(confirm["import.rows"])).toBe(200)
        expect(A.reduce(outcomeWords, 0, (total, word) => total + count(confirm[word]))).toBe(200)
        expect(count(confirm["import.rows.ready"])).toBe(155)

        // The write, by what it stored for each row: these add up to the same rows.
        const write = lastOf("Imports.commit")
        expect(write).toMatchObject({
          "import.id": staged.id,
          "import.rows": 200,
          "import.rows.created": 155,
          "import.rows.updated": 0,
          "import.rows.already_there": 0,
          "import.rows.not_imported": 45,
          "import.result": "Confirmed",
          "app.outcome": "Ok"
        })
        // The metric counts the same rows by the five words, once the store has written: they add up to 200.
        const rowsAfter = yield* rowsCounted
        const counted = A.zipWith(rowsAfter, rowsBefore, (now, then) => now - then)
        expect(counted).toEqual([
          155,
          count(confirm["import.rows.needs_a_decision"]),
          count(confirm["import.rows.cannot_import"]),
          count(confirm["import.rows.left_out"]),
          0
        ])
        expect(Num.sumAll(counted)).toBe(200)
        // The same outcome is one log line, by ids and counts: what a person asking "did my import go in?" is found by.
        expect(linesOf("Imports.commit")).toMatchObject([
          [
            "Confirm wrote the import",
            {
              "import.id": staged.id,
              "import.rows": 200,
              "import.rows.created": 155,
              "import.rows.not_imported": 45,
              "import.result": "Confirmed"
            }
          ]
        ])
        // The driver's batch says how many statements it sent, in OpenTelemetry's name.
        expect(A.some(attributesOf("D1.batch"), (batch) => count(batch["db.operation.batch.size"]) > 1)).toBe(true)

        // A second confirm of an import already confirmed (a new press: the same press sent again is answered as the
        // first) is refused, and its span names the refusal.
        yield* client.imports
          .commit({ params, payload: ConfirmRequest.make(Struct.assign(payload, pressed(staged))) })
          .pipe(marcus, Effect.flip)
        // A confirm that was refused counts no row.
        const rowsRefused = yield* rowsCounted
        expect(rowsRefused).toEqual(rowsAfter)
        expect(lastOf("imports.confirmChecked")).toMatchObject({
          "import.id": staged.id,
          "app.outcome": "Refused",
          "error.type": "AlreadyImported"
        })

        yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
        const view = yield* client.imports.get({ query: { row: [] }, params }).pipe(marcus)
        yield* client.imports.takeBack({ params, payload: takeBackOf(view) }).pipe(marcus)
        expect(lastOf("Imports.takeBack")).toMatchObject({
          "import.id": staged.id,
          "import.take_back.confirms": 1,
          "import.result": "TookBack",
          "app.outcome": "Ok"
        })
        expect(linesOf("Imports.takeBack")).toMatchObject([
          [
            "Took back the import",
            { "import.id": staged.id, "import.take_back.confirms": 1, "import.result": "TookBack" }
          ]
        ])
        // No line of either holds the file's name.
        const lines = Formatter.format([...linesOf("Imports.commit"), ...linesOf("Imports.takeBack")])
        expect(Str.includes("items_messy")(lines)).toBe(false)
      })
    )

    it.effect(
      "say a search of Items in counts, with no word of it on any span",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Models | Scope.Scope> {
        const models = yield* Models
        const member = yield* models.catalogMember
        const before = recording.spans().length
        // The Items page's search is the catalog's model's query `ItemsPage`, asked as Marcus.
        const page = yield* member.ItemsPage(
          ItemQuery.make({
            page: 1,
            perPage: 20,
            sorting: [],
            filters: [ItemFilter.make({ id: "name", value: "flangewort", variant: "text", operator: "iLike" })],
            joinOperator: "and",
            search: "steel bracket"
          }),
          { headers: R.singleton(actingAsHeader, "mem_marcus"), atLeast: [] }
        )
        expect(lastOf("Items.page")).toMatchObject({
          "items.filters": 1,
          "items.sorts": 0,
          "items.page": 1,
          "items.per_page": 20,
          "items.total": page.total,
          "db.response.returned_rows": page.data.length,
          "app.outcome": "Ok"
        })
        expect(lastOf("Items.searchPlan")).toMatchObject({ "items.search.words": 2 })
        // Every attribute of every span the search made, as text: the model's query and its read of the item rows,
        // and the driver's SQL, which holds placeholders and never a value.
        // A log line is an event on its span, so the lines the search logged are read here too.
        const said = A.flatMap(A.drop(recording.spans(), before), (span) => [
          ...A.map(A.fromIterable(span.attributes), ([key, value]) => `${span.name} ${key}=${String(value)}`),
          ...A.map(span.events, ([name, , attributes]) => `${span.name} ${name} ${Formatter.format(attributes)}`)
        ])
        const typed = ["steel", "bracket", "flangewort"]
        expect(A.filter(said, (line) => A.some(typed, (word) => Str.includes(word)(line)))).toEqual([])
      })
    )
  }
)
