/**
 * What the catalog's model recorded of one import, read as a member through the app's own models (`Models`): the
 * events of its history, by tag, with who sent each and under which command id. The one thing not to break: it reads
 * as the member named, through the same session lookup the handlers' sends go through, never around it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ImportNotFound } from "@inventory/catalog-domain/Import/Import.rejection"
import type * as ImportState from "@inventory/catalog-domain/Import/Import.state"

import { Models } from "../../../src/server/Models.service.ts"

/** One event of an import's history: its tag, who sent it (none for an event that names nobody), and its command. */
export interface Recorded {
  readonly tag: string
  readonly by: O.Option<string>
  readonly commandId: string
}

/** The import's history in the catalog's model, oldest first, read as `memberId`. */
export const recorded = Effect.fn("test.recorded")(function* (input: {
  readonly importId: ImportId
  readonly memberId: string
}): Effect.fn.Return<ReadonlyArray<Recorded>, never, Models | Scope.Scope> {
  const models = yield* Models
  const member = yield* models.catalogMember
  const history = yield* member.ImportStatus.list(input.importId, {
    headers: { [actingAsHeader]: input.memberId }
  }).pipe(Effect.orDie)
  return A.map(history.entries, ({ event, envelope }) => ({
    tag: event._tag,
    by: P.hasProperty(event, "by") && P.isString(event.by) ? O.some(event.by) : O.none(),
    commandId: envelope.commandId
  }))
}, Effect.scoped)

/** Where the import is in the catalog's model now, read as `memberId`: none for an import it never staged. */
export const statusOf = Effect.fn("test.statusOf")(function* (input: {
  readonly importId: ImportId
  readonly memberId: string
}): Effect.fn.Return<O.Option<ImportState.State>, never, Models | Scope.Scope> {
  const models = yield* Models
  const member = yield* models.catalogMember
  // An import the model never staged is answered `ImportNotFound`: none here.
  return yield* member.ImportStatus.get(input.importId, {
    headers: { [actingAsHeader]: input.memberId },
    atLeast: []
  }).pipe(
    Effect.map(O.fromNullOr),
    Effect.catchIf(S.is(ImportNotFound), () => Effect.succeedNone),
    Effect.orDie
  )
}, Effect.scoped)
