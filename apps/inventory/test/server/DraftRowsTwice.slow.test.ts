/**
 * `DraftRows` handed an import's acts again by the host, on D1: a file staged, two rows decided and the file confirmed
 * through the app, as a person does it, once as the host delivers it and once with the answer of the first act's batch
 * lost after D1 wrote it (`heldStores`' `failDraftAfter`), so the memory host runs the import's log again from the
 * batch it thinks failed when the next act comes and hands that act to the projection a second time, as a host that
 * delivers at least once may. The one thing not to break: what D1 holds of the import (its place, decisions, history,
 * facts, what its matches took back, its Activity lines and the projection's markers) counts the same with the events
 * handed twice as with each handed once. A batch run twice writes once.
 *
 * A match is held the same way: a row's accepted unit cost, then a `MatchColumn` that gives unit cost another column,
 * its `ColumnMatched` batch's answer lost, so the next act hands it again. The columns the review reads, what the match
 * took back and its one "MatchedAColumn" line are what one delivery writes.
 *
 * What it does not hold: `ItemRows` and the confirm's and take-back's batches handed twice, which
 * `ItemRowStore.slow.test.ts` and `ImportBatchStore.slow.test.ts` hold on D1, and the handler's own reading of a
 * batch in every order, which `DraftRows.test.ts` holds on the twin.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"
import type * as Statement from "effect/sql/Statement"
import * as TestClock from "effect/testing/TestClock"

import * as English from "@beep/locale/English"
import type { RequestRejected } from "@beep/locale/RequestValidation"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type {
  AcceptsTakenBack,
  AlreadyImported,
  DecisionsInConfirm,
  DraftBusy,
  DraftMoved,
  ImportNotFound,
  RevisionAhead,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { TakenBack } from "@inventory/catalog-domain/Import/values/TakenBack.value"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import { ActivityFact, activityActionCode, sayActivity } from "@inventory/kernel/ActivityCatalog"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { as, heldStores, testAppOn } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { itemsWritten } from "./support/model.ts"
import { pressed } from "./support/press.ts"
import { upload } from "./support/upload.ts"

const host = heldStores()

/** What D1 holds of one import in one of the tables `DraftRows` writes: how many rows. */
class Held extends S.Opaque<Held, { readonly brand: unique symbol }>()(
  S.Struct({ what: S.String, n: S.Int }).annotate({ description: "How many rows of an import one table holds" })
) {}

class Asked extends S.Opaque<Asked, { readonly brand: unique symbol }>()(
  S.Struct({ importId: S.String, organizationId: S.String }).annotate({ description: "The import a read names" })
) {}
declare namespace Asked {
  /** The import a statement names, as the statement is given it. */
  export type Encoded = { readonly importId: string; readonly organizationId: string }
}

/** How many rows each table `DraftRows` writes holds of the import, and the organization's Activity lines. */
const heldOf = Effect.fn("test.heldOf")(function* (
  asked: Asked
): Effect.fn.Return<ReadonlyArray<Held>, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  const read = (statement: (named: Asked.Encoded) => Statement.Statement<unknown>) =>
    SqlSchema.findAll({ Request: Asked, Result: Held, execute: statement })(asked)
  // One statement a table: D1 takes few terms in one compound SELECT.
  const tables = yield* Effect.forEach(
    [
      ({ importId, organizationId }: Asked.Encoded) => sql`SELECT 'draft' AS what, COUNT(*) AS n
        FROM importDraft WHERE organizationId = ${organizationId} AND id = ${importId}`,
      ({ importId, organizationId }: Asked.Encoded) => sql`SELECT 'decision' AS what, COUNT(*) AS n
        FROM importDecision WHERE organizationId = ${organizationId} AND importId = ${importId}`,
      ({ importId, organizationId }: Asked.Encoded) => sql`SELECT 'history' AS what, COUNT(*) AS n
        FROM importDecisionHistory WHERE organizationId = ${organizationId} AND importId = ${importId}`,
      ({ importId, organizationId }: Asked.Encoded) => sql`SELECT 'fact' AS what, COUNT(*) AS n
        FROM importDraftFact WHERE organizationId = ${organizationId} AND importId = ${importId}`,
      ({ importId, organizationId }: Asked.Encoded) => sql`SELECT 'takenBack' AS what, COUNT(*) AS n
        FROM importDraftTakenBack WHERE organizationId = ${organizationId} AND importId = ${importId}`,
      ({ importId, organizationId }: Asked.Encoded) => sql`SELECT 'marker' AS what, COUNT(*) AS n
        FROM projectionMarker
        WHERE organizationId = ${organizationId} AND projection = 'DraftRows' AND importId = ${importId}`,
      ({ organizationId }: Asked.Encoded) => sql`SELECT 'activity' AS what, COUNT(*) AS n
        FROM activity WHERE organizationId = ${organizationId}`
    ],
    read,
    { concurrency: 1 }
  )
  return A.flatten(tables)
})

/** A read of the database, which lets the host's deliveries run between a test's steps. */
const tick = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  yield* sql`SELECT 1`.pipe(Effect.orDie)
})

/** Runs `effect` while the clock moves on by 25 ms at a time, with a read of the database between. */
const delivering = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.raceFirst(effect, TestClock.adjust("25 millis").pipe(Effect.andThen(tick), Effect.forever))

type Errors =
  | S.SchemaError
  | SqlError.SqlError
  | FileProblem
  | Forbidden
  | NotSignedIn
  | StorageUnavailable
  | UploadNotFound
  | ImportNotFound
  | AlreadyImported
  | DraftBusy
  | RevisionAhead
  | DecisionsInConfirm
  | DraftMoved
  | AcceptsTakenBack
  | BadRequestProblem
  | RequestRejected
  | InternalServerErrorProblem
  | CrossSiteRequest
  | HttpClientError

/**
 * A file staged, rows 2 and 3 left out as the screen sends acts and the file confirmed, as Marcus does it; with `lost`,
 * the answer of row 2's batch is lost once D1 has written it. What D1 holds of the import
 * then, with the Activity lines it added in place of the organization's.
 */
const importedWith = Effect.fn("test.importedWith")(function* (input: {
  readonly name: string
  readonly lost: boolean
}): Effect.fn.Return<
  ReadonlyArray<Held>,
  Errors,
  TestApiNeeds<"imports"> | Models | SqlClient.SqlClient | Scope.Scope
> {
  const client = yield* HttpApiTest.groups(Api, ["imports"])
  const marcus = as("mem_marcus")
  const before = yield* heldOf(Asked.make({ importId: "", organizationId: "org_prairie" }))
  const table = yield* stage(new File([clean], input.name))
  const staged = yield* delivering(upload({ client, table }).pipe(marcus))
  const models = yield* Models
  const member = yield* models.catalogMember
  const headers = R.singleton(actingAsHeader, "mem_marcus")
  const flags = yield* FlagsText.encodeEffect(RowDecision.fromFlags({ out: true }))
  const leaveOut = (row: number) =>
    member
      .DecideRow(
        {
          importId: staged.id,
          row: RowId.make(`row-${row}`),
          step: `leave-out-${row}`,
          sawGroup: 0,
          covered: false,
          asItReads: false,
          opening: 0,
          saw: 0,
          sawUndone: 0,
          flags,
          madeOn: 0,
          label: `Leave out row ${row}`,
          redoes: O.none(),
          notice: ""
        },
        { headers }
      )
      .pipe(Effect.orDie)
  // Row 2's batch is written either way; with its answer lost the host holds it as failed until the import's next
  // event, row 3, and then hands it again with row 3's.
  yield* host.failDraftAfter(input.lost ? 1 : 0)
  yield* leaveOut(2)
  const decided = yield* leaveOut(3)
  yield* delivering(
    member.ImportReview({ importId: staged.id }, { atLeast: decided.commits, headers }).pipe(Effect.orDie)
  )
  const view = yield* delivering(client.imports.get({ query: { row: [] }, params: { id: staged.id } }).pipe(marcus))
  yield* delivering(
    client.imports
      .commit({
        params: { id: staged.id },
        payload: ConfirmRequest.make({ ...pressed(view), revision: view.revision, madeOn: {}, set: {}, clear: [] })
      })
      .pipe(marcus)
  )
  yield* delivering(itemsWritten({ importId: staged.id, memberId: "mem_marcus" }))
  const after = yield* heldOf(Asked.make({ importId: staged.id, organizationId: "org_prairie" }))
  const activityBefore = A.reduce(before, 0, (n, one) => (one.what === "activity" ? one.n : n))
  return A.map(after, (one) =>
    one.what === "activity" ? Held.make({ what: one.what, n: one.n - activityBefore }) : one
  )
})

/** A "MatchedAColumn" line of the Activity trail, as D1 holds it. */
class MatchLine extends S.Opaque<MatchLine, { readonly brand: unique symbol }>()(
  S.Struct({ action: S.String, detail: S.String }).annotate({ description: "One Activity line of a match" })
) {}

class LineAsked extends S.Opaque<LineAsked, { readonly brand: unique symbol }>()(
  S.Struct({ fileName: S.String, organizationId: S.String }).annotate({
    description: "The file whose match lines a read names"
  })
) {}

/** What D1 holds of one match, read back after it. */
interface Matched {
  readonly held: ReadonlyArray<Held>
  readonly takenBack: ReadonlyArray<TakenBack>
  readonly choices: ReadonlyArray<MappingChoice>
  readonly lines: ReadonlyArray<MatchLine>
}

/**
 * A file staged, row 2's unit cost accepted, unit cost matched by hand to column 7 ("reorder_point") as the Match step
 * sends it, and row 3 left out after; with `lost`, the answer of the match's batch is lost once D1 has written it, so
 * the host hands it again with row 3's. What D1 holds of the import then, as the review reads it.
 */
const matchedWith = Effect.fn("test.matchedWith")(function* (input: {
  readonly name: string
  readonly lost: boolean
}): Effect.fn.Return<Matched, Errors, TestApiNeeds<"imports"> | Models | SqlClient.SqlClient | Scope.Scope> {
  const client = yield* HttpApiTest.groups(Api, ["imports"])
  const sql = yield* SqlClient.SqlClient
  const marcus = as("mem_marcus")
  const before = yield* heldOf(Asked.make({ importId: "", organizationId: "org_prairie" }))
  const table = yield* stage(new File([clean], input.name))
  const staged = yield* delivering(upload({ client, table }).pipe(marcus))
  const models = yield* Models
  const member = yield* models.catalogMember
  const headers = R.singleton(actingAsHeader, "mem_marcus")
  const decide = ({
    row,
    flags,
    madeOn
  }: {
    readonly row: number
    readonly flags: FlagsText.Encoded
    readonly madeOn: number
  }) =>
    member
      .DecideRow(
        {
          importId: staged.id,
          row: RowId.make(`row-${row}`),
          step: `decide-${row}`,
          sawGroup: 0,
          covered: false,
          asItReads: false,
          opening: 0,
          saw: 0,
          sawUndone: 0,
          flags,
          madeOn,
          label: `Decide row ${row}`,
          redoes: O.none(),
          notice: ""
        },
        { headers }
      )
      .pipe(Effect.orDie)
  yield* decide({
    row: 2,
    flags: yield* FlagsText.encodeEffect(RowDecision.fromFlags({ accepted: ["unitCost"] })),
    madeOn: 0
  })
  const columns = yield* ColumnsText.encodeEffect(
    fieldColumnsOf(
      matchColumns({
        table,
        choices: [MappingChoice.make({ field: "unitCost", column: O.some(7), by: "Person", at: 1 })]
      })
    )
  )
  // The match's batch is written either way; with its answer lost the host hands it again with row 3's.
  yield* host.failDraftAfter(input.lost ? 1 : 0)
  yield* member.MatchColumn({ importId: staged.id, columns, saw: 0, opening: 0 }, { headers }).pipe(Effect.orDie)
  const decided = yield* decide({
    row: 3,
    flags: yield* FlagsText.encodeEffect(RowDecision.fromFlags({ out: true })),
    madeOn: 1
  })
  const review = yield* delivering(
    member.ImportReview({ importId: staged.id }, { atLeast: decided.commits, headers }).pipe(Effect.orDie)
  )
  const after = yield* heldOf(Asked.make({ importId: staged.id, organizationId: "org_prairie" }))
  const activityBefore = A.reduce(before, 0, (n, one) => (one.what === "activity" ? one.n : n))
  // Read every persisted match for the file so duplicate rows under different keys are counted.
  const facts = yield* SqlSchema.findAll({
    Request: LineAsked,
    Result: S.Struct({ fact: S.fromJsonString(ActivityFact) }),
    execute: ({ fileName, organizationId }) => sql`SELECT fact FROM activity
      WHERE organizationId = ${organizationId} AND action IN ('Matched', 'MatchedWithTakeBacks')
        AND EXISTS (SELECT 1 FROM json_each(fact, '$.parts') AS part
          WHERE json_extract(part.value, '$.fileName') = ${fileName})`
  })(LineAsked.make({ fileName: input.name, organizationId: "org_prairie" }))
  const lines = A.map(facts, ({ fact }) =>
    MatchLine.make({ action: activityActionCode(fact), detail: sayActivity(English.words)(fact).detail })
  )
  return {
    held: A.map(after, (one) =>
      one.what === "activity" ? Held.make({ what: one.what, n: one.n - activityBefore }) : one
    ),
    takenBack: review.takenBack,
    choices: review.choices,
    lines
  }
})

layer(testAppOn(host.models))("DraftRows handed an import's acts again by the host, on D1", (it) => {
  it.effect(
    "a file staged, a row decided and the file confirmed, its staging and act handed twice, writes what once writes",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Errors,
      TestApiNeeds<"imports"> | Models | SqlClient.SqlClient | Scope.Scope
    > {
      const once = yield* importedWith({ name: "items_clean.csv", lost: false })
      const handedOnce = yield* host.draftWrites
      // The staging, two acts and the confirm, each written once: one draft, a decision and its history an act, a marker each.
      expect(A.filter(once, (one) => one.what !== "fact" && one.what !== "activity")).toEqual([
        Held.make({ what: "draft", n: 1 }),
        Held.make({ what: "decision", n: 2 }),
        Held.make({ what: "history", n: 2 }),
        Held.make({ what: "takenBack", n: 0 }),
        Held.make({ what: "marker", n: 4 })
      ])

      const twice = yield* importedWith({ name: "items_clean_2.csv", lost: true })
      const handedTwice = (yield* host.draftWrites) - handedOnce
      // The host handed the projection more than once writes: the batches whose answers were lost came again.
      expect(handedTwice).toBeGreaterThan(handedOnce)
      expect(twice).toEqual(once)
    })
  )

  it.effect(
    "a row's accept then a match that moves its field, the match handed twice, writes the columns, what it took back and one line once",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Errors,
      TestApiNeeds<"imports"> | Models | SqlClient.SqlClient | Scope.Scope
    > {
      const handedBefore = yield* host.draftWrites
      const once = yield* matchedWith({ name: "items_matched.csv", lost: false })
      const handedOnce = (yield* host.draftWrites) - handedBefore
      // The match took back row 2's accept of unit cost, and the review reads unit cost from column 7 by a person.
      expect(once.takenBack).toEqual([
        TakenBack.make({ rowId: "row-2", field: "unitCost", kind: "Accept", matching: 1, group: O.none() })
      ])
      expect(once.choices).toEqual([MappingChoice.make({ field: "unitCost", column: O.some(7), by: "Person", at: 1 })])
      expect(once.lines).toEqual([
        MatchLine.make({
          action: "MatchedAColumn",
          detail: 'Unit cost reads column H "reorder_point" in items_matched.csv; took back 1 accepted proposal'
        })
      ])
      // The staging, the accept, the match and the act after it: a marker each, and the one part taken back.
      expect(A.filter(once.held, (one) => one.what === "takenBack" || one.what === "marker")).toEqual([
        Held.make({ what: "takenBack", n: 1 }),
        Held.make({ what: "marker", n: 4 })
      ])

      const handedAgain = yield* host.draftWrites
      const twice = yield* matchedWith({ name: "items_matched_2.csv", lost: true })
      // The match's batch came again with the act after it.
      expect((yield* host.draftWrites) - handedAgain).toBeGreaterThan(handedOnce)
      expect(twice.held).toEqual(once.held)
      expect(twice.takenBack).toEqual(once.takenBack)
      expect(twice.choices).toEqual(once.choices)
      expect(twice.lines).toEqual([
        MatchLine.make({
          action: "MatchedAColumn",
          detail: 'Unit cost reads column H "reorder_point" in items_matched_2.csv; took back 1 accepted proposal'
        })
      ])
    })
  )
})
