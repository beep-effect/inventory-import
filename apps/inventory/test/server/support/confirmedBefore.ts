/**
 * An import confirmed before the catalog's model ran, as the database holds one today: its draft stands imported, and
 * its line in `activity` is all that is left of the confirm. Put there by SQL with nothing sent to the model, because
 * nothing in the app stores an import this way. A test that such an import is gone from the app, with what is stored of
 * it left as it is, starts here.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { Member } from "@inventory/kernel/Member"

/** Stores the staged import `id` as confirmed by `member`, with every row of its file created and no word to the model. */
export const confirmedBeforeTheModel = Effect.fn("test.confirmedBeforeTheModel")(function* (input: {
  readonly id: ImportId
  readonly member: Member
}): Effect.fn.Return<void, SqlError.SqlError, SqlClient.SqlClient> {
  const { id, member } = input
  const sql = yield* SqlClient.SqlClient
  const now = yield* DateTime.now
  const at = DateTime.formatIso(now)
  const org = member.organizationId
  yield* sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt, pressId, fact)
    SELECT ${SecureRandom.uuidV4Unsafe()}, organizationId, ${member.id}, ${member.name}, 'Imported', '', ${at},
      ${SecureRandom.uuidV4Unsafe()},
      json_object('_tag', 'Imported', 'created', rowCount, 'updated', 0, 'fileName', fileName)
    FROM importDraft WHERE organizationId = ${org} AND id = ${id}`
  yield* sql`UPDATE importDraft SET draftStanding = 'Imported' WHERE organizationId = ${org} AND id = ${id}`
})
