/**
 * `DraftRows` handed an import's history again, on D1: a file staged, a row decided and the file confirmed through the
 * app, as a person does it, so the catalog's model records each act and its projection writes the rows. Then every
 * event the projection had written is handed to its handler again over the same D1 store, once as one batch and once
 * each alone, as a host that delivers at least once may. The one thing not to break: what D1 holds of the import (its
 * place, decisions, history, facts, what its matches took back, its Activity lines and the projection's markers) is
 * the same, row for row, after the second and third delivery as after the first. A batch run twice writes once.
 *
 * What it does not hold: `ItemRows` and the confirm's and take-back's batches handed twice, which
 * `ItemRowStore.slow.test.ts` and `ImportBatchStore.slow.test.ts` hold on D1, and the handler's own reading of a
 * batch in every order, which `DraftRows.test.ts` holds on the twin.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"
import type * as Statement from "effect/sql/Statement"

import { RuntimeContext } from "alchemy/RuntimeContext"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type {
  AcceptsTakenBack,
  AlreadyImported,
  DraftBusy,
  DraftMoved,
  ImportNotFound,
  RevisionAhead,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import type { DraftRowsInput } from "@inventory/catalog-domain/Draft/DraftRows.projection"
import { DraftRows, DraftRowsLive } from "@inventory/catalog-domain/Draft/DraftRows.projection"
import { ImportActs } from "@inventory/catalog-domain/Draft/ImportActs.stream"
import * as GroupDecided from "@inventory/catalog-domain/Group/events/GroupDecided.event"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ActCounted from "@inventory/catalog-domain/Import/events/ActCounted.event"
import * as ColumnMatched from "@inventory/catalog-domain/Import/events/ColumnMatched.event"
import * as GroupCounted from "@inventory/catalog-domain/Import/events/GroupCounted.event"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportRemoved from "@inventory/catalog-domain/Import/events/ImportRemoved.event"
import * as ImportReopened from "@inventory/catalog-domain/Import/events/ImportReopened.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import { DraftStoreD1 } from "@inventory/catalog-host/DraftStoreD1"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import { SessionLookup } from "@inventory/kernel/SessionLookup"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { TypedApp, as } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { itemsWritten } from "./support/model.ts"
import { pressed } from "./support/press.ts"
import { upload } from "./support/upload.ts"

/** What D1 holds of one import in one of the tables `DraftRows` writes: how many rows, and each row as text. */
class Held extends S.Opaque<Held, { readonly brand: unique symbol }>()(
  S.Struct({ what: S.String, n: S.Int, body: S.String }).annotate({
    description: "One table's rows of an import, counted and joined as text"
  })
) {}

/** The import a statement names, as the statement is given it. */
type Named = { readonly importId: string; readonly organizationId: string }

class Asked extends S.Opaque<Asked, { readonly brand: unique symbol }>()(
  S.Struct({ importId: S.String, organizationId: S.String }).annotate({ description: "The import a read names" })
) {}

/** The staging as `ImportStatus` reads it, decoded to the event `DraftRows` is handed. */
const stagingOf = S.decodeUnknownOption(ImportStaged.Event)

/**
 * An act as `ImportActs` reads it, made again as the event `DraftRows` was handed: a read answers each event's
 * fields, and the projection tells its events apart by their class.
 */
const actOf = (
  act:
    | ColumnMatched.Event
    | ActCounted.Event
    | GroupCounted.Event
    | GroupDecided.Event
    | ImportConfirmed.Event
    | ImportTakenBack.Event
    | ImportReopened.Event
    | ImportRemoved.Event
): DraftRowsInput["event"] => {
  switch (act._tag) {
    case "ColumnMatched":
      return ColumnMatched.Event.make(act)
    case "ActCounted":
      return ActCounted.Event.make(act)
    case "GroupCounted":
      return GroupCounted.Event.make(act)
    case "GroupDecided":
      return GroupDecided.Event.make(act)
    case "ImportConfirmed":
      return ImportConfirmed.Event.make(act)
    case "ImportTakenBack":
      return ImportTakenBack.Event.make(act)
    case "ImportReopened":
      return ImportReopened.Event.make(act)
    case "ImportRemoved":
      return ImportRemoved.Event.make(act)
  }
}

/** Every table `DraftRows` writes, as it holds the import now, each row as text in a fixed order. */
const heldOf = Effect.fn("test.heldOf")(function* (
  asked: Asked
): Effect.fn.Return<ReadonlyArray<Held>, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  const read = (statement: (named: Named) => Statement.Statement<unknown>) =>
    SqlSchema.findAll({ Request: Asked, Result: Held, execute: statement })(asked)
  // One statement a table: D1 takes few terms in one compound SELECT.
  const tables = yield* Effect.forEach(
    [
      ({ importId, organizationId }: Named) => sql`SELECT 'draft' AS what, COUNT(*) AS n,
        COALESCE(group_concat(line, '|'), '') AS body FROM (
        SELECT status || ':' || revision || ':' || draftChange || ':' || draftStanding || ':'
          || COALESCE(draftUploadJson, '') AS line
        FROM importDraft WHERE organizationId = ${organizationId} AND id = ${importId})`,
      ({ importId, organizationId }: Named) => sql`SELECT 'decision' AS what, COUNT(*) AS n,
        COALESCE(group_concat(line, '|'), '') AS body FROM (
        SELECT rowId || ':' || decisionJson || ':' || decidedById || ':' || decidedByName || ':' || updatedAt || ':'
          || COALESCE(draftHolds, '') AS line
        FROM importDecision WHERE organizationId = ${organizationId} AND importId = ${importId} ORDER BY rowId)`,
      ({ importId, organizationId }: Named) => sql`SELECT 'history' AS what, COUNT(*) AS n,
        COALESCE(group_concat(line, '|'), '') AS body FROM (
        SELECT position || ':' || memberId || ':' || changeNumber || ':' || latestChange || ':' || payload AS line
        FROM importDecisionHistory WHERE organizationId = ${organizationId} AND importId = ${importId}
        ORDER BY position)`,
      ({ importId, organizationId }: Named) => sql`SELECT 'fact' AS what, COUNT(*) AS n,
        COALESCE(group_concat(line, '|'), '') AS body FROM (
        SELECT kind || ':' || stream || ':' || seq || ':' || position || ':' || payload AS line
        FROM importDraftFact WHERE organizationId = ${organizationId} AND importId = ${importId}
        ORDER BY kind, stream, seq, position)`,
      ({ importId, organizationId }: Named) => sql`SELECT 'takenBack' AS what, COUNT(*) AS n,
        COALESCE(group_concat(payload, '|'), '') AS body FROM (
        SELECT payload FROM importDraftTakenBack WHERE organizationId = ${organizationId} AND importId = ${importId}
        ORDER BY payload)`,
      ({ importId, organizationId }: Named) => sql`SELECT 'marker' AS what, COUNT(*) AS n,
        COALESCE(group_concat(line, '|'), '') AS body FROM (
        SELECT stream || ':' || seq AS line FROM projectionMarker
        WHERE organizationId = ${organizationId} AND projection = 'DraftRows' AND importId = ${importId}
        ORDER BY stream, seq)`,
      ({ organizationId }: Named) => sql`SELECT 'activity' AS what, COUNT(*) AS n,
        COALESCE(group_concat(line, '|'), '') AS body FROM (
        SELECT id || ':' || actorId || ':' || actorName || ':' || action || ':' || detail AS line
        FROM activity WHERE organizationId = ${organizationId} ORDER BY id)`
    ],
    read,
    { concurrency: 1 }
  )
  return A.flatten(tables)
})

/** One event `DraftRows` was handed, with the envelope its read came with. */
type Handed = { readonly event: DraftRowsInput["event"]; readonly envelope: DraftRowsInput["envelope"] }

class Place extends S.Opaque<Place, { readonly brand: unique symbol }>()(
  S.Struct({ stream: S.String, seq: S.Int }).annotate({ description: "Where an input `DraftRows` wrote came from" })
) {}

/** The places `DraftRows` marked as written for the import, in the order of its stream. */
const placesOf = Effect.fn("test.placesOf")(function* (
  asked: Asked
): Effect.fn.Return<ReadonlyArray<Place>, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  return yield* SqlSchema.findAll({
    Request: Asked,
    Result: Place,
    execute: ({ importId, organizationId }) => sql`SELECT stream, seq FROM projectionMarker
      WHERE organizationId = ${organizationId} AND projection = 'DraftRows' AND importId = ${importId}
      ORDER BY stream, seq`
  })(asked)
})

/**
 * The inputs `DraftRows` was handed for the import, read back as `memberId` reads them: its staging, from
 * `ImportStatus`, then every act in the order the projection received them, from `ImportActs`, each at the place its
 * marker names. Of one import's stream only, so the markers in the stream's order are the inputs' places in turn.
 */
const historyOf = Effect.fn("test.historyOf")(function* (input: {
  readonly importId: ImportId
  readonly organizationId: string
  readonly memberId: string
}): Effect.fn.Return<
  ReadonlyArray<DraftRowsInput>,
  SqlError.SqlError | S.SchemaError,
  Models | SqlClient.SqlClient | Scope.Scope
> {
  const models = yield* Models
  const member = yield* models.catalogMember
  const headers = { [actingAsHeader]: input.memberId }
  const { importId } = input
  const status = yield* member.ImportStatus.list(importId, { headers }).pipe(Effect.orDie)
  const acts = yield* member.ImportActs.list(importId, { headers }).pipe(Effect.orDie)
  const staging = A.getSomes(
    A.map(A.take(status.entries, 1), ({ event, envelope }) =>
      O.map(stagingOf(event), (one): Handed => ({ event: one, envelope }))
    )
  )
  const handed = [
    ...staging,
    ...A.map(acts.entries, ({ event, envelope }): Handed => ({ event: actOf(event), envelope }))
  ]
  const places = yield* placesOf(Asked.make({ importId, organizationId: input.organizationId }))
  expect(places.length).toBe(handed.length)
  return A.map(A.zip(handed, places), ([{ event, envelope }, place]) => ({
    key: Import.ref(importId),
    route: undefined,
    source: Import.ref(importId),
    event,
    envelope: { ...envelope, id: importId, stream: place.stream, seq: place.seq },
    state: undefined,
    position: place.seq
  }))
}, Effect.scoped)

/**
 * Hands each batch, in turn, to the handler `DraftRowsLive` builds over the D1 store the app writes. The stream it
 * appends to is not what is checked here and takes nothing; nobody's name is looked up, as a match is not made.
 */
const handedAgain = Effect.fn("test.handedAgain")(function* (
  batches: ReadonlyArray<ReadonlyArray<DraftRowsInput>>
): Effect.fn.Return<void, never, Layer.Success<typeof TypedApp> | Scope.Scope> {
  const built = yield* Layer.build(
    DraftRowsLive.pipe(
      Layer.provide(Layer.mock(ImportActs, { append: () => Effect.void })),
      Layer.provide(Layer.mock(SessionLookup, { memberNow: () => Effect.succeedNone })),
      Layer.provide(DraftStoreD1)
    )
  ).pipe(Effect.orDie)
  const runtime = yield* Layer.build(RuntimeContext.phantom)
  const projection = Context.get(built, DraftRows)
  yield* Effect.forEach(batches, (batch) => projection.handle(batch).pipe(Effect.provideContext(runtime)), {
    concurrency: 1,
    discard: true
  })
})

layer(TypedApp)("DraftRows handed an import's history again, on D1", (it) => {
  it.effect(
    "a file staged, a row decided and the file confirmed, handed again whole and one by one, writes nothing more",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
      | SqlError.SqlError
      | FileProblem
      | Forbidden
      | NotSignedIn
      | UploadNotFound
      | ImportNotFound
      | AlreadyImported
      | DraftBusy
      | RevisionAhead
      | DraftMoved
      | AcceptsTakenBack
      | BadRequestProblem
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      TestApiNeeds<"imports"> | Models | SqlClient.SqlClient | Layer.Success<typeof TypedApp> | Scope.Scope
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const staged = yield* upload({ client, table: yield* stage(new File([clean], "items_clean.csv")) }).pipe(marcus)
      // Row 2 left out, sent to the model as the screen sends an act, and read once `DraftRows` has written it.
      const models = yield* Models
      const member = yield* models.catalogMember
      const headers = { [actingAsHeader]: "mem_marcus" }
      const flags = yield* S.encodeEffect(FlagsText)(decisionFromFlags({ out: true }))
      const decided = yield* member
        .DecideRow(
          {
            importId: staged.id,
            row: RowId.make("row-2"),
            step: "leave-out-2",
            sawGroup: 0,
            covered: false,
            asItReads: false,
            opening: 0,
            saw: 0,
            sawUndone: 0,
            flags,
            madeOn: 0,
            label: "Leave out row 2"
          },
          { headers }
        )
        .pipe(Effect.orDie)
      yield* member.ImportReview({ importId: staged.id }, { atLeast: decided.commits, headers }).pipe(Effect.orDie)
      const view = yield* client.imports.get({ params: { id: staged.id } }).pipe(marcus)
      yield* client.imports
        .commit({
          params: { id: staged.id },
          payload: ConfirmRequest.make(
            { ...pressed(view), revision: view.revision, madeOn: {}, set: {}, clear: [] },
            { disableChecks: true }
          )
        })
        .pipe(marcus)
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })

      const asked = Asked.make({ importId: staged.id, organizationId: "org_prairie" })
      const history = yield* historyOf({ importId: staged.id, organizationId: "org_prairie", memberId: "mem_marcus" })
      // The projection was handed the staging, the act and the confirm.
      expect(A.map(history, (input) => input.event._tag)).toEqual(["ImportStaged", "ActCounted", "ImportConfirmed"])
      const first = yield* heldOf(asked)
      const count = (held: ReadonlyArray<Held>, what: string) =>
        O.map(
          A.findFirst(held, (one) => one.what === what),
          (one) => one.n
        )
      // One row of the draft, its decision and its history row, and one marker an event.
      expect([
        count(first, "draft"),
        count(first, "decision"),
        count(first, "history"),
        count(first, "marker")
      ]).toEqual([O.some(1), O.some(1), O.some(1), O.some(history.length)])
      // The markers are the places the inputs handed again carry: the import's stream, as the host handed them.
      expect(
        O.map(
          A.findFirst(first, (one) => one.what === "marker"),
          (one) => one.body
        )
      ).toEqual(
        O.some(
          A.join(
            A.map(history, (input) => `${input.envelope.stream}:${input.envelope.seq}`),
            "|"
          )
        )
      )

      yield* handedAgain([history])
      const afterWhole = yield* heldOf(asked)
      expect(afterWhole).toEqual(first)
      yield* handedAgain(A.map(history, A.of))
      const afterEach = yield* heldOf(asked)
      expect(afterEach).toEqual(first)
    })
  )
})
